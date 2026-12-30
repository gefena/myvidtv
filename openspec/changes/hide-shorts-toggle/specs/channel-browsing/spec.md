## ADDED Requirements

### Requirement: Hide Shorts toggle in channel browse modal
The channel browse modal SHALL provide a persistent, accessible "Hide Shorts" toggle in the modal header next to the channel name and badge. The control SHALL be a native `<button type="button">` with `role="switch"` and `aria-checked`, visible keyboard focus, and Space/Enter activation that does not close the modal or trigger global player shortcuts. The toggle SHALL default to off and persist in `localStorage` across sessions while degrading gracefully when storage is unavailable. On mobile viewports (including 390px wide with long channel names), the toggle SHALL be at least 44px tall with no horizontal overflow; on desktop, it SHALL remain under 40px tall.

When enabled, the client SHALL request `/api/channel-feed` with `excludeShorts=1`. The API SHALL validate that `channelId` matches `UC` followed by 22 `[A-Za-z0-9_-]` characters (returning 400 otherwise), fetch YouTube's `playlist_id=UULF<channelId without leading "UC">` feed, and preserve existing diagnostics and `Cache-Control` headers. If the `UULF` feed fails, returns a non-OK status, returns invalid XML, or contains no entries, the API SHALL fall back to the regular channel feed and include the `x-shorts-filter: unavailable` response header.

Feed caches SHALL use separate keys per filter mode so a cached full list is never shown as filtered, while keeping existing regular cache entries working. When a fallback (`x-shorts-filter: unavailable`) response is shown — live or from cache — the modal SHALL display "Shorts filter unavailable for this channel". Toggling SHALL only update the video list, SHALL NOT stop, remount, or hide the currently playing video (keeping it visible in the list if present), and SHALL discard stale responses from rapid toggles.

#### Scenario: Toggle defaults to off and loads filtered feed when enabled
- **WHEN** the user opens a channel browse modal with no saved preference and activates "Hide Shorts"
- **THEN** the toggle starts off (`aria-checked="false"`), switches to on (`aria-checked="true"`), fetches `/api/channel-feed?channelId=...&excludeShorts=1`, and displays only the filtered feed videos

#### Scenario: Preference persists across sessions
- **WHEN** the user enables "Hide Shorts" and reloads the page
- **THEN** reopening a channel browse modal restores the toggle as on and requests the filtered feed

#### Scenario: Keyboard activation does not close modal or trigger shortcuts
- **WHEN** the user focuses the "Hide Shorts" switch and presses Space or Enter
- **THEN** the toggle state flips, the modal remains open, and currently playing media is unaffected

#### Scenario: Invalid channelId rejected in filtered mode
- **WHEN** `/api/channel-feed` receives `excludeShorts=1` with a `channelId` that does not match `^UC[A-Za-z0-9_-]{22}$`
- **THEN** the API responds with HTTP 400 and does not call YouTube upstream

#### Scenario: UULF fallback shows unavailable notice live and from cache
- **WHEN** the `UULF` feed fails, 404s, returns invalid XML, or has no entries
- **THEN** the API falls back to the regular feed with `x-shorts-filter: unavailable`
- **AND** the modal displays "Shorts filter unavailable for this channel" both on the live response and if served later from cache

#### Scenario: Separate cache keys prevent showing full list as filtered
- **WHEN** a regular feed is cached and the user enables "Hide Shorts" while offline with no filtered cache entry
- **THEN** the modal does not serve the regular cache entry as a filtered list

#### Scenario: Mobile 390px layout with long channel name
- **WHEN** the modal opens on a 390px mobile viewport for a channel with a long name
- **THEN** the "Hide Shorts" button is at least 44px tall and the modal has no horizontal overflow
