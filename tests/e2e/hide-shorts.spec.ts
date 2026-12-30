import { expect, test } from "@playwright/test";
import { channelItem, mockYouTubeIframeApi, seedLibrary } from "./fixtures";

const VALID_CHANNEL_ID = "UC1234567890123456789012";

function makeFeedXml(title: string, entries: Array<{ id: string; title: string }>): string {
  const entryXml = entries
    .map(
      (entry) => `
    <entry>
      <id>yt:video:${entry.id}</id>
      <title>${entry.title}</title>
      <published>2026-05-01T12:00:00+00:00</published>
    </entry>`
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom"><title>${title}</title>${entryXml}</feed>`;
}

const FULL_FEED_XML = makeFeedXml("Creator Channel", [
  { id: "shortVid001", title: "Quick Clip #shorts" },
  { id: "longVid0001", title: "Deep Dive Episode" },
  { id: "longVid0002", title: "Another Long Video" },
]);

const FILTERED_FEED_XML = makeFeedXml("Creator Channel", [
  { id: "longVid0001", title: "Deep Dive Episode" },
  { id: "longVid0002", title: "Another Long Video" },
]);

test("desktop: Hide Shorts toggle supports keyboard, persists across reload, and keeps playback intact", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "desktop-only test");

  await mockYouTubeIframeApi(page);
  await page.route("**/api/channel-feed?**", async (route) => {
    const url = new URL(route.request().url());
    const excludeShorts = url.searchParams.get("excludeShorts") === "1";
    await route.fulfill({
      status: 200,
      contentType: "application/xml; charset=utf-8",
      body: excludeShorts ? FILTERED_FEED_XML : FULL_FEED_XML,
    });
  });

  await seedLibrary(page, {
    items: [channelItem({ channelId: VALID_CHANNEL_ID, title: "Creator Channel" })],
  });

  // Open channel modal
  await page.getByText("Creator Channel").click();
  const dialog = page.getByRole("dialog", { name: "Creator Channel" });
  await expect(dialog).toBeVisible();

  const toggle = dialog.getByRole("switch", { name: "Hide Shorts" });
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await expect(dialog.getByText("Quick Clip #shorts")).toBeVisible();
  await expect(dialog.getByText("Deep Dive Episode")).toBeVisible();

  // Desktop compact control invariant (< 40px tall)
  const toggleBox = await toggle.boundingBox();
  expect(toggleBox).not.toBeNull();
  expect(toggleBox!.height).toBeLessThan(40);

  // Start playback of a long-form video from the modal
  await dialog.getByText("Deep Dive Episode").click();
  await expect(dialog).not.toBeVisible();
  await expect.poll(async () => page.evaluate(() => (window as unknown as { __ytPlayerCreateCount?: number }).__ytPlayerCreateCount ?? 0)).toBe(1);

  // Reopen channel modal while video is playing
  await page.getByText("Creator Channel").first().click();
  await expect(dialog).toBeVisible();

  // Toggle ON with Space key — should not close modal or remount player
  await toggle.focus();
  await page.keyboard.press("Space");
  await expect(dialog).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await expect(dialog.getByText("Quick Clip #shorts")).not.toBeVisible();
  await expect(dialog.getByText("Deep Dive Episode")).toBeVisible();

  // Player was never remounted
  const playerCount = await page.evaluate(
    () => (window as unknown as { __ytPlayerCreateCount?: number }).__ytPlayerCreateCount ?? 0
  );
  expect(playerCount).toBe(1);

  // Reload and verify preference persists across sessions
  await page.reload();
  await page.locator("header").waitFor({ state: "visible" });
  await page.getByText("Creator Channel").click();
  await expect(dialog).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await expect(dialog.getByText("Quick Clip #shorts")).not.toBeVisible();
  await expect(dialog.getByText("Deep Dive Episode")).toBeVisible();

  // Toggle OFF with Enter key — should not close modal
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await expect(dialog.getByText("Quick Clip #shorts")).toBeVisible();
});

test("desktop: fallback response shows unavailable notice live and when served from cache", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "desktop-only test");

  let shouldFail = false;
  await page.route("**/api/channel-feed?**", async (route) => {
    if (shouldFail) {
      await route.fulfill({
        status: 502,
        contentType: "application/json",
        body: JSON.stringify({ error: "Upstream error", code: "YOUTUBE_RSS_UPSTREAM_ERROR" }),
      });
      return;
    }
    const url = new URL(route.request().url());
    const excludeShorts = url.searchParams.get("excludeShorts") === "1";
    await route.fulfill({
      status: 200,
      contentType: "application/xml; charset=utf-8",
      headers: excludeShorts ? { "x-shorts-filter": "unavailable" } : {},
      body: FULL_FEED_XML,
    });
  });

  await seedLibrary(page, {
    items: [channelItem({ channelId: VALID_CHANNEL_ID, title: "Creator Channel" })],
  });

  await page.getByText("Creator Channel").click();
  const dialog = page.getByRole("dialog", { name: "Creator Channel" });
  const toggle = dialog.getByRole("switch", { name: "Hide Shorts" });

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await expect(dialog.getByText("Shorts filter unavailable for this channel")).toBeVisible();
  await expect(dialog.getByText("Quick Clip #shorts")).toBeVisible();

  // Now simulate upstream failure — cached fallback must still show the unavailable notice
  shouldFail = true;
  await dialog.getByRole("button", { name: "Close" }).click();
  await page.getByText("Creator Channel").click();

  await expect(dialog.getByText("Shorts filter unavailable for this channel")).toBeVisible();
  await expect(dialog.getByText(/Showing cached videos from/)).toBeVisible();
});

test("mobile 390px: Hide Shorts toggle meets 44px target size with long channel name and no overflow", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "mobile-only test");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/channel-feed?**", async (route) => {
    const url = new URL(route.request().url());
    const excludeShorts = url.searchParams.get("excludeShorts") === "1";
    await route.fulfill({
      status: 200,
      contentType: "application/xml; charset=utf-8",
      body: excludeShorts ? FILTERED_FEED_XML : FULL_FEED_XML,
    });
  });

  const longChannelName =
    "Very Long Channel Name That Should Truncate Cleanly Without Causing Horizontal Overflow On Mobile";

  await seedLibrary(page, {
    items: [channelItem({ channelId: VALID_CHANNEL_ID, title: longChannelName })],
  });

  await page.getByTestId("phone-open-library").click();
  await page.getByText(longChannelName).click();

  const dialog = page.getByRole("dialog", { name: longChannelName });
  await expect(dialog).toBeVisible();

  const toggle = dialog.getByRole("switch", { name: "Hide Shorts" });
  const toggleBox = await toggle.boundingBox();
  const dialogBox = await dialog.boundingBox();

  expect(toggleBox).not.toBeNull();
  expect(dialogBox).not.toBeNull();
  expect(toggleBox!.height).toBeGreaterThanOrEqual(44);
  expect(toggleBox!.x).toBeGreaterThanOrEqual(dialogBox!.x);
  expect(toggleBox!.x + toggleBox!.width).toBeLessThanOrEqual(dialogBox!.x + dialogBox!.width + 1);

  const hasOverflow = await dialog.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
  expect(hasOverflow).toBe(false);

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await expect(dialog.getByText("Quick Clip #shorts")).not.toBeVisible();
  await expect(dialog.getByText("Deep Dive Episode")).toBeVisible();
});
