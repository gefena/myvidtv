## Context

MyVidTV browses YouTube channels via `/api/channel-feed` using YouTube's public Atom RSS feeds with zero API keys and `localStorage`-only persistence. YouTube maintains a derived playlist `UULF<channelId-without-UC>` containing long-form uploads (excluding Shorts), though some channels lack this playlist or return empty/404 responses.

## Goals / Non-Goals

**Goals:**
- Filter out Shorts via YouTube's `UULF` feed when toggled on, without guessing from duration
- Persist the toggle across sessions (`localStorage` key `myvidtv_hide_shorts`, off by default)
- Gracefully fall back to the regular feed with a clear notice when `UULF` is unavailable
- Keep regular and filtered feed caches strictly separate
- Preserve playback state, accessibility, keyboard interaction, and 390px mobile / desktop sizing invariants

**Non-Goals:**
- Heuristic Shorts filtering by title or duration
- Changing `AddFlow` channel resolution or prefill behavior
- Pagination / "Load more"

## Decisions

1. **Channel ID validation in filtered mode**: Validate `^UC[A-Za-z0-9_-]{22}$` before deriving `UULF<suffix>`, returning 400 (`INVALID_CHANNEL_ID`) on invalid IDs. Regular mode stays unchanged.
2. **Server-side fallback with header**: If `UULF` fails, returns non-2xx, invalid XML, or zero `<entry>` elements, `/api/channel-feed` fetches the regular `channel_id` feed and sets `x-shorts-filter: unavailable`, preserving `Cache-Control` and diagnostics.
3. **Mode-scoped cache keys**: Regular mode keeps key `<channelId>` for backwards compatibility; filtered mode uses `<channelId>:no-shorts` and records `shortsFilterUnavailable: true` when caching a fallback response.
4. **Accessible switch & rapid toggle safety**: Native `<button type="button" role="switch" aria-checked={...}>` with `:focus-visible` outline and `stopPropagation` on Space/Enter. In-flight requests are aborted and guarded by a sequence counter so stale responses never overwrite newer toggle state.
5. **Responsive header**: Desktop keeps all header controls on one compact row (`< 40px` toggle height). On phone layouts (`<= 600px`), the toggle wraps cleanly to a second header row at `>= 44px` height while the channel title truncates with ellipsis so 390px viewports never overflow.
