import type { ChannelFeed } from "@/lib/channelRss";
import { FEED_CACHE_KEY } from "@/lib/constants";

const CACHE_MAX_ENTRIES = 30;
const CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export type FeedCacheEntry = {
  feed: ChannelFeed;
  cachedAt: number;
  lastAccessedAt: number;
  shortsFilterUnavailable?: boolean;
};

export type FeedCacheWriteOptions = {
  excludeShorts?: boolean;
  shortsFilterUnavailable?: boolean;
};

type FeedCacheStore = Record<string, FeedCacheEntry>;

export function getFeedCacheKey(channelId: string, excludeShorts = false): string {
  return excludeShorts ? `${channelId}:no-shorts` : channelId;
}

function readStore(): FeedCacheStore {
  try {
    const raw = localStorage.getItem(FEED_CACHE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as FeedCacheStore;
  } catch {
    return {};
  }
}

function saveStore(store: FeedCacheStore): void {
  try {
    localStorage.setItem(FEED_CACHE_KEY, JSON.stringify(store));
  } catch {
    // quota exceeded or unavailable — silently ignore
  }
}

export function writeCache(
  channelId: string,
  feed: ChannelFeed,
  options: FeedCacheWriteOptions = {}
): void {
  try {
    const store = readStore();
    const now = Date.now();
    const key = getFeedCacheKey(channelId, options.excludeShorts);
    const isUpdate = key in store;

    if (!isUpdate && Object.keys(store).length >= CACHE_MAX_ENTRIES) {
      const lruKey = Object.entries(store).sort(
        ([, a], [, b]) => a.lastAccessedAt - b.lastAccessedAt
      )[0][0];
      delete store[lruKey];
    }

    const entry: FeedCacheEntry = { feed, cachedAt: now, lastAccessedAt: now };
    if (options.shortsFilterUnavailable) {
      entry.shortsFilterUnavailable = true;
    }

    store[key] = entry;
    saveStore(store);
  } catch {
    // silently ignore
  }
}

export function getCacheEntry(channelId: string, excludeShorts = false): FeedCacheEntry | null {
  try {
    const store = readStore();
    const key = getFeedCacheKey(channelId, excludeShorts);
    const entry = store[key];
    if (!entry) return null;
    if (Date.now() - entry.cachedAt > CACHE_MAX_AGE_MS) return null;

    const updated = { ...entry, lastAccessedAt: Date.now() };
    store[key] = updated;
    saveStore(store);

    return updated;
  } catch {
    return null;
  }
}
