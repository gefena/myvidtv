import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/channel-feed/route";
import { getCacheEntry, getFeedCacheKey, writeCache } from "@/lib/channelFeedCache";
import { fetchChannelFeed, type ChannelFeed } from "@/lib/channelRss";
import { FEED_CACHE_KEY } from "@/lib/constants";

const VALID_CHANNEL_ID = "UC1234567890123456789012";
const EXPECTED_UULF_ID = "UULF1234567890123456789012";

function makeFeedXml(title: string, entries: Array<{ id: string; title: string; published?: string }>): string {
  const entryXml = entries
    .map(
      (entry) => `
    <entry>
      <id>yt:video:${entry.id}</id>
      <title>${entry.title}</title>
      <published>${entry.published ?? "2026-05-01T12:00:00+00:00"}</published>
    </entry>`
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom"><title>${title}</title>${entryXml}</feed>`;
}

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

class MockDOMParser {
  parseFromString(xml: string) {
    const feedTitleMatch = xml.match(/<feed[^>]*>[\s\S]*?<title>([\s\S]*?)<\/title>/i);
    const entryMatches = Array.from(xml.matchAll(/<entry>([\s\S]*?)<\/entry>/gi));
    const entryNodes = entryMatches.map((match) => {
      const block = match[1];
      return {
        querySelector(selector: string) {
          if (selector === "id") {
            const m = block.match(/<id>([\s\S]*?)<\/id>/i);
            return m ? { textContent: m[1] } : null;
          }
          if (selector === "title") {
            const m = block.match(/<title>([\s\S]*?)<\/title>/i);
            return m ? { textContent: m[1] } : null;
          }
          if (selector === "published") {
            const m = block.match(/<published>([\s\S]*?)<\/published>/i);
            return m ? { textContent: m[1] } : null;
          }
          return null;
        },
      };
    });

    return {
      querySelector(selector: string) {
        if (selector === "feed > title") {
          return feedTitleMatch ? { textContent: feedTitleMatch[1] } : null;
        }
        return null;
      },
      querySelectorAll(selector: string) {
        if (selector === "entry") return entryNodes;
        return [];
      },
    };
  }
}

describe("channel-feed route excludeShorts", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("fetches the UULF playlist feed when excludeShorts=1 and channelId is valid", async () => {
    const filteredXml = makeFeedXml("Creator Channel", [{ id: "longVid1", title: "Long Form Video" }]);
    const fetchMock = vi.fn().mockResolvedValue(new Response(filteredXml, { status: 200 }));
    globalThis.fetch = fetchMock;

    const req = new NextRequest(
      `http://localhost/api/channel-feed?channelId=${VALID_CHANNEL_ID}&excludeShorts=1`
    );
    const res = await GET(req);

    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      `https://www.youtube.com/feeds/videos.xml?playlist_id=${EXPECTED_UULF_ID}`
    );
    expect(res.headers.get("cache-control")).toBe("private, max-age=300, stale-while-revalidate=3600");
    expect(res.headers.get("x-request-id")).toBeTruthy();
    expect(res.headers.get("x-shorts-filter")).toBeNull();
    expect(await res.text()).toBe(filteredXml);
  });

  it("keeps regular mode unchanged when excludeShorts is omitted", async () => {
    const regularXml = makeFeedXml("Creator Channel", [
      { id: "short1", title: "Short Video" },
      { id: "long1", title: "Long Video" },
    ]);
    const fetchMock = vi.fn().mockResolvedValue(new Response(regularXml, { status: 200 }));
    globalThis.fetch = fetchMock;

    const req = new NextRequest("http://localhost/api/channel-feed?channelId=UC_custom_short_id");
    const res = await GET(req);

    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://www.youtube.com/feeds/videos.xml?channel_id=UC_custom_short_id"
    );
    expect(res.headers.get("cache-control")).toBe("private, max-age=300, stale-while-revalidate=3600");
    expect(res.headers.get("x-shorts-filter")).toBeNull();
  });

  it.each([
    "PL1234567890123456789012",
    "UCshort",
    "UC12345678901234567890123",
    "UC123456789012345678901!",
  ])("rejects invalid channelId %s with 400 in filtered mode without calling upstream", async (badId) => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock;

    const req = new NextRequest(
      `http://localhost/api/channel-feed?channelId=${encodeURIComponent(badId)}&excludeShorts=1`
    );
    const res = await GET(req);

    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
    const body = (await res.json()) as { code: string; requestId: string };
    expect(body.code).toBe("INVALID_CHANNEL_ID");
    expect(body.requestId).toBeTruthy();
  });

  it.each([
    ["404 response", () => Promise.resolve(new Response("Not Found", { status: 404 }))],
    ["network failure", () => Promise.reject(new Error("ECONNRESET"))],
    ["invalid XML", () => Promise.resolve(new Response("<html>not xml</html>", { status: 200 }))],
    ["empty feed (no entries)", () => Promise.resolve(new Response(makeFeedXml("Empty", []), { status: 200 }))],
  ])("falls back to regular feed with x-shorts-filter: unavailable when UULF has %s", async (_label, uulfResponse) => {
    const regularXml = makeFeedXml("Creator Channel", [{ id: "regularVid1", title: "Regular Video" }]);
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(uulfResponse)
      .mockResolvedValueOnce(new Response(regularXml, { status: 200 }));
    globalThis.fetch = fetchMock;

    const req = new NextRequest(
      `http://localhost/api/channel-feed?channelId=${VALID_CHANNEL_ID}&excludeShorts=1`
    );
    const res = await GET(req);

    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe(
      `https://www.youtube.com/feeds/videos.xml?playlist_id=${EXPECTED_UULF_ID}`
    );
    expect(fetchMock.mock.calls[1][0]).toBe(
      `https://www.youtube.com/feeds/videos.xml?channel_id=${VALID_CHANNEL_ID}`
    );
    expect(res.headers.get("x-shorts-filter")).toBe("unavailable");
    expect(res.headers.get("cache-control")).toBe("private, max-age=300, stale-while-revalidate=3600");
    expect(res.headers.get("x-request-id")).toBeTruthy();
    expect(await res.text()).toBe(regularXml);
  });
});

describe("channel feed cache separation and fetchChannelFeed", () => {
  const originalFetch = globalThis.fetch;
  const originalLocalStorage = globalThis.localStorage;
  const originalDOMParser = globalThis.DOMParser;

  beforeEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(globalThis, "localStorage", {
      value: createMemoryStorage(),
      configurable: true,
    });
    Object.defineProperty(globalThis, "DOMParser", {
      value: MockDOMParser,
      configurable: true,
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    Object.defineProperty(globalThis, "localStorage", {
      value: originalLocalStorage,
      configurable: true,
    });
    Object.defineProperty(globalThis, "DOMParser", {
      value: originalDOMParser,
      configurable: true,
    });
  });

  it("keeps regular and filtered cache keys separate and preserves existing regular entries", () => {
    const fullFeed: ChannelFeed = {
      channelName: "Creator",
      channelThumbnail: "",
      videos: [
        { ytId: "short1", title: "Short", thumbnail: "", publishedAt: "" },
        { ytId: "long1", title: "Long", thumbnail: "", publishedAt: "" },
      ],
    };
    const filteredFeed: ChannelFeed = {
      channelName: "Creator",
      channelThumbnail: "",
      videos: [{ ytId: "long1", title: "Long", thumbnail: "", publishedAt: "" }],
    };

    expect(getFeedCacheKey(VALID_CHANNEL_ID, false)).toBe(VALID_CHANNEL_ID);
    expect(getFeedCacheKey(VALID_CHANNEL_ID, true)).toBe(`${VALID_CHANNEL_ID}:no-shorts`);

    // Seed an existing regular cache entry under plain channelId
    writeCache(VALID_CHANNEL_ID, fullFeed);

    expect(getCacheEntry(VALID_CHANNEL_ID)?.feed.videos).toHaveLength(2);
    expect(getCacheEntry(VALID_CHANNEL_ID, true)).toBeNull();

    // Write filtered entry
    writeCache(VALID_CHANNEL_ID, filteredFeed, { excludeShorts: true });

    expect(getCacheEntry(VALID_CHANNEL_ID, false)?.feed.videos).toHaveLength(2);
    expect(getCacheEntry(VALID_CHANNEL_ID, true)?.feed.videos).toHaveLength(1);

    const rawStore = JSON.parse(localStorage.getItem(FEED_CACHE_KEY) ?? "{}") as Record<string, unknown>;
    expect(Object.keys(rawStore).sort()).toEqual([VALID_CHANNEL_ID, `${VALID_CHANNEL_ID}:no-shorts`].sort());
  });

  it("never serves a regular cached feed as filtered when offline", async () => {
    const fullFeed: ChannelFeed = {
      channelName: "Creator",
      channelThumbnail: "",
      videos: [{ ytId: "short1", title: "Short", thumbnail: "", publishedAt: "" }],
    };
    writeCache(VALID_CHANNEL_ID, fullFeed);

    globalThis.fetch = vi.fn().mockRejectedValue(new Error("Offline"));

    await expect(fetchChannelFeed(VALID_CHANNEL_ID, { excludeShorts: true })).rejects.toThrow("Offline");

    const regularResult = await fetchChannelFeed(VALID_CHANNEL_ID);
    expect(regularResult.fromCache).toBe(true);
    expect(regularResult.feed.videos[0].ytId).toBe("short1");
  });

  it("preserves shortsFilterUnavailable on fallback responses and after caching them", async () => {
    const fullXml = makeFeedXml("Creator", [
      { id: "short1", title: "Short" },
      { id: "long1", title: "Long" },
    ]);

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(fullXml, {
        status: 200,
        headers: { "x-shorts-filter": "unavailable" },
      })
    );

    const liveResult = await fetchChannelFeed(VALID_CHANNEL_ID, { excludeShorts: true });
    expect(liveResult.fromCache).toBe(false);
    expect(liveResult.shortsFilterUnavailable).toBe(true);
    expect(liveResult.feed.videos.map((v) => v.ytId)).toEqual(["short1", "long1"]);

    // Subsequent offline fetch in filtered mode must still indicate filter unavailable
    globalThis.fetch = vi.fn().mockRejectedValue(new Error("Offline"));

    const cachedResult = await fetchChannelFeed(VALID_CHANNEL_ID, { excludeShorts: true });
    expect(cachedResult.fromCache).toBe(true);
    expect(cachedResult.shortsFilterUnavailable).toBe(true);
    expect(cachedResult.feed.videos.map((v) => v.ytId)).toEqual(["short1", "long1"]);
  });
});
