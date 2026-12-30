# channel-browsing Specification

## Purpose
Defines the capability to save YouTube channels to the library and browse their recent videos via a modal overlay.
## Requirements
### Requirement: Save a YouTube channel to the library
The system SHALL accept YouTube channel URLs in the AddFlow input and save them as `channel` library items. Supported URL formats are `youtube.com/channel/{channelId}`, `youtube.com/@{handle}`, `youtube.com/c/{name}`, and `youtube.com/user/{name}`. For `@handle`, `/c/`, and `/user/` URLs, the system SHALL resolve the identifier to a stable channel ID by fetching the YouTube page server-side and parsing the channel ID from the RSS `<link>` tag in `<head>`.

The system SHALL pre-fill the channel name from the RSS feed's `<title>` and present a confirmation step where the user may edit the name before saving. The system SHALL capture the first video thumbnail from the RSS feed and store it as the channel's thumbnail.

When channel resolution or RSS prefill fails, the AddFlow SHALL preserve the existing friendly user-facing error messages. If the API provides a diagnostic request ID, the AddFlow SHALL display it as a reference for troubleshooting without exposing raw upstream response details.

#### Scenario: Channel URL with direct ID detected
- **WHEN** the user pastes a `youtube.com/channel/UCxxx` URL
- **THEN** the system identifies it as a channel URL and proceeds to the channel-name confirmation step with the name pre-filled from the RSS feed

#### Scenario: @handle URL resolved to channel ID
- **WHEN** the user pastes a `youtube.com/@handle` URL
- **THEN** the system fetches the YouTube page server-side, parses the channel ID from the RSS link tag in `<head>`, and proceeds to the channel-name confirmation step

#### Scenario: Legacy /c/ URL resolved to channel ID
- **WHEN** the user pastes a `youtube.com/c/<name>` URL
- **THEN** the system routes it through the server-side resolver, obtains the channel ID, and proceeds to the channel-name confirmation step

#### Scenario: Legacy /user/ URL resolved to channel ID
- **WHEN** the user pastes a `youtube.com/user/<name>` URL
- **THEN** the system routes it through the server-side resolver, obtains the channel ID, and proceeds to the channel-name confirmation step

#### Scenario: Channel not found
- **WHEN** the server fetches the YouTube page and receives a 404
- **THEN** the system displays: "Channel not found. Check the URL and try again."
- **AND** the system displays the diagnostic request ID when the API provides one

#### Scenario: Channel ID could not be parsed from page
- **WHEN** the server fetches the YouTube page successfully but cannot find the RSS channel ID in the HTML
- **THEN** the system displays: "Could not read channel ID from this URL. Try using youtube.com/channel/UCxxx directly."
- **AND** the system displays the diagnostic request ID when the API provides one

#### Scenario: Network failure during resolution
- **WHEN** the server cannot reach YouTube
- **THEN** the system displays: "Could not reach YouTube. Check your connection and try again."
- **AND** the system displays the diagnostic request ID when the API provides one

#### Scenario: Channel RSS prefill fails
- **WHEN** the server resolves a channel ID but cannot fetch or parse the channel RSS feed for prefill
- **THEN** the system displays the existing channel feed error
- **AND** the system displays the diagnostic request ID when the API provides one
- **AND** the system does not display raw upstream response details

#### Scenario: User confirms and saves the channel
- **WHEN** the user confirms the channel name (edited or as pre-filled)
- **THEN** the system saves a `channel` item with the resolved channel ID, name, thumbnail, and selected tags

#### Scenario: Channel already in library
- **WHEN** the user tries to add a channel that already exists in the library or archive
- **THEN** the system displays an appropriate duplicate error and does not save

### Requirement: Channel cards in the library
Channel items saved to the library SHALL be displayed as cards visually consistent with other library items. Each channel card SHALL carry a visible "Channel" badge to distinguish it from video and playlist-channel cards. The card SHALL display the channel thumbnail captured at save-time.

#### Scenario: Channel card rendered with thumbnail
- **WHEN** the library contains a `channel` item with a non-empty thumbnail
- **THEN** a card is rendered showing the thumbnail image, channel name, tags, and a "Channel" badge

#### Scenario: Channel card rendered without thumbnail
- **WHEN** the library contains a `channel` item with an empty thumbnail
- **THEN** a card is rendered with a placeholder background, channel name, tags, and a "Channel" badge

### Requirement: Channel browse modal
Clicking a channel card SHALL open a modal overlay that fetches and displays the channel's most recent videos via YouTube's public RSS feed (`https://www.youtube.com/feeds/videos.xml?channel_id={channelId}`). The modal SHALL show video title, thumbnail, and published date for each entry. The RSS feed provides approximately 15 most recent videos. The modal SHALL always open from the top of the list (no scroll state is preserved between openings). The modal MAY be triggered from sources other than a channel card click (e.g. a back-to-channel affordance in the player) — it SHALL behave identically regardless of trigger.

When a fetched channel video has a matching watch history entry with `lastWatchedRatio` greater than 0, the modal row SHALL display a thin progress indicator for that video. Selecting a channel video SHALL use watch history to resume playback when a matching entry exists, and playback SHALL create or update watch history without adding the video to the library.

When the RSS fetch fails and a valid cache entry exists, the modal SHALL display the cached videos with a staleness banner indicating the cache date. When the RSS fetch fails and no valid cache entry exists, the modal SHALL display a context-specific error message based on the failure type and offer a retry option. If the channel feed API provides a diagnostic request ID, the modal SHALL display it as a reference for troubleshooting without exposing raw upstream response details.

On small screens, the scrolling video list in the channel browse modal SHALL render each video title across up to two readable lines before truncating instead of forcing a single-line ellipsis. The published date SHALL remain visible as separate metadata beneath the title, and the row SHALL remain a single tap target for playback.

#### Scenario: Browse modal opens and loads videos
- **WHEN** the user clicks a channel card
- **THEN** the channel browse modal opens and fetches the RSS feed, displaying the list of recent videos from the top

#### Scenario: Browse modal reopened from player back-to-channel affordance
- **WHEN** the user activates the back-to-channel control while a channel video is playing
- **THEN** the channel browse modal opens for the source channel, fetching fresh data from the top of the list

#### Scenario: Video selected for playback
- **WHEN** the user clicks a video in the channel browse modal
- **THEN** the video begins playing in the player and the modal closes; the video is NOT added to the library

#### Scenario: Channel row shows history progress
- **WHEN** a channel browse video has a matching watch history entry with `lastWatchedRatio` greater than 0
- **THEN** the modal row displays a thin progress indicator proportional to `lastWatchedRatio`

#### Scenario: Channel video resumes from history
- **WHEN** the user selects a channel browse video with a matching watch history entry that has `lastPosition` greater than 0
- **THEN** playback starts from the saved history position

#### Scenario: Channel video updates history
- **WHEN** the user starts playback of a video selected from the channel browse modal
- **THEN** the system creates or updates the matching watch history entry without adding the video to the library

#### Scenario: Channel video records source context
- **WHEN** the user starts playback of a video selected from the channel browse modal
- **THEN** the matching watch history entry records the source channel context

#### Scenario: RSS fetch fails — stale cache available
- **WHEN** the RSS feed fetch fails AND a valid cache entry exists for the channel (within 7 days)
- **THEN** the modal displays the cached video list with a banner reading "Showing cached videos from [date] — YouTube could not be reached."
- **AND** the modal does not display an error state or retry button

#### Scenario: RSS fetch fails — YouTube server error, no cache
- **WHEN** the RSS feed fetch fails with a YouTube server error (`YOUTUBE_RSS_UPSTREAM_ERROR`) AND no valid cache entry exists
- **THEN** the modal displays the message "YouTube's feed server is currently unavailable." and offers a retry option
- **AND** the modal displays the diagnostic request ID when the API provides one

#### Scenario: RSS fetch fails — network error, no cache
- **WHEN** the RSS feed fetch fails with a network or timeout error (`YOUTUBE_RSS_FETCH_ERROR`) AND no valid cache entry exists
- **THEN** the modal displays the message "Could not reach YouTube. Check your connection." and offers a retry option
- **AND** the modal displays the diagnostic request ID when the API provides one

#### Scenario: RSS fetch fails — parse error, no cache
- **WHEN** the RSS feed fetch fails with a parse error (`YOUTUBE_RSS_PARSE_ERROR`) AND no valid cache entry exists
- **THEN** the modal displays the message "Unexpected response from YouTube's feed server." and offers a retry option
- **AND** the modal displays the diagnostic request ID when the API provides one

#### Scenario: Mobile channel list shows more readable titles
- **WHEN** the user browses a channel on a small screen and a video has a long title
- **THEN** the title visibly renders across up to two lines before truncating instead of being forced to a single line
- **AND** the published date remains visible beneath the title

#### Scenario: Mobile channel row remains a single tap target
- **WHEN** the user taps anywhere on a video row in the mobile channel browse list
- **THEN** the system selects that video for playback using the same row-level interaction as before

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

