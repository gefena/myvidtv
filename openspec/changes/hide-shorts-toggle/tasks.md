## 1. API route

- [x] 1.1 Accept optional `excludeShorts=1` in `src/app/api/channel-feed/route.ts`
- [x] 1.2 Validate `channelId` matches `^UC[A-Za-z0-9_-]{22}$` in filtered mode and return 400 on invalid IDs
- [x] 1.3 Fetch `playlist_id=UULF<suffix>` and fall back to regular feed with `x-shorts-filter: unavailable` on error, non-OK, invalid XML, or empty entries

## 2. Cache & client fetcher

- [x] 2.1 Add `HIDE_SHORTS_KEY` to `src/lib/constants.ts`
- [x] 2.2 Separate cache keys in `src/lib/channelFeedCache.ts` (`<channelId>` vs `<channelId>:no-shorts`) and store `shortsFilterUnavailable`
- [x] 2.3 Update `fetchChannelFeed` in `src/lib/channelRss.ts` to support `{ excludeShorts, signal }` and surface `shortsFilterUnavailable`

## 3. Channel browse modal UI

- [x] 3.1 Add accessible `<button type="button" role="switch">` "Hide Shorts" toggle in `ChannelBrowseModal` header with localStorage persistence (off by default)
- [x] 3.2 Add focus-visible and responsive sizing styles (`>= 44px` mobile, `< 40px` desktop, no overflow at 390px)
- [x] 3.3 Show `"Shorts filter unavailable for this channel"` on live and cached fallback responses; guard rapid toggles against stale responses

## 4. Tests & verification

- [x] 4.1 Add unit tests in `tests/unit/channel-hide-shorts.test.ts`
- [x] 4.2 Add Playwright e2e tests in `tests/e2e/hide-shorts.spec.ts`
- [x] 4.3 Run `npm run lint && npm run typecheck && npm run test:unit`
