## Why

YouTube channel RSS feeds (`channel_id=UC...`) include Shorts alongside regular videos. For channels that publish frequent Shorts, the 15-item browse list fills up with short clips and crowds out long-form videos. YouTube exposes a built-in long-form-only playlist feed (`playlist_id=UULF...`) without requiring an API key, but users currently have no way to switch to it.

## What Changes

- **API (`/api/channel-feed`)**: Accept optional `excludeShorts=1`. Validate `channelId` matches `^UC[A-Za-z0-9_-]{22}$` in filtered mode (400 otherwise), fetch `playlist_id=UULF<id-without-UC>`, and fall back to the regular feed with `x-shorts-filter: unavailable` if the UULF feed fails, 404s, returns invalid XML, or has no entries.
- **Cache (`channelFeedCache` / `channelRss`)**: Separate cache keys per filter mode (`<channelId>` vs `<channelId>:no-shorts`) and store `shortsFilterUnavailable` on fallback cache entries so a full list is never disguised as filtered.
- **UI (`ChannelBrowseModal`)**: Add a persistent, accessible `<button type="button" role="switch">` "Hide Shorts" toggle (off by default, stored in `localStorage` under `myvidtv_hide_shorts`), a fallback notice when unavailable, race-condition protection on rapid toggles, and responsive mobile/desktop sizing.

## Capabilities

### Modified Capabilities

- `channel-browsing`: adds the persistent "Hide Shorts" toggle requirement and scenarios for filtered feeds, fallback behavior, cache separation, keyboard accessibility, and playback preservation.

## Impact

- `src/app/api/channel-feed/route.ts`
- `src/lib/channelFeedCache.ts`, `src/lib/channelRss.ts`, `src/lib/constants.ts`
- `src/components/ChannelBrowseModal.tsx`, `src/app/globals.css`
- No new dependencies, no API keys, regular mode and `AddFlow` unchanged.
