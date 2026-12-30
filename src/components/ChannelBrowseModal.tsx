"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { useLayout } from "@/hooks/useLayout";
import { useIsMounted } from "@/hooks/useIsMounted";
import { fetchChannelFeed, getChannelErrorRequestId, ChannelApiError } from "@/lib/channelRss";
import type { ChannelFeedVideo } from "@/lib/channelRss";
import { HIDE_SHORTS_KEY } from "@/lib/constants";
import type { WatchHistoryItem } from "@/types/library";

type Props = {
  channelId: string;
  channelName: string;
  watchHistory?: WatchHistoryItem[];
  onPlay: (video: ChannelFeedVideo) => void;
  onClose: () => void;
};

function getFeedErrorMessage(code: string | undefined): string {
  switch (code) {
    case "YOUTUBE_RSS_UPSTREAM_ERROR": return "YouTube's feed server is currently unavailable.";
    case "YOUTUBE_RSS_FETCH_ERROR": return "Could not reach YouTube. Check your connection.";
    case "YOUTUBE_RSS_PARSE_ERROR": return "Unexpected response from YouTube's feed server.";
    default: return "Could not load videos. Check your connection and try again.";
  }
}

function readHideShortsPreference(): boolean {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(HIDE_SHORTS_KEY) === "1";
  } catch {
    return false;
  }
}

function writeHideShortsPreference(value: boolean): void {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(HIDE_SHORTS_KEY, value ? "1" : "0");
    }
  } catch {
    // storage unavailable or quota exceeded — silently ignore
  }
}

export function ChannelBrowseModal({ channelId, channelName, watchHistory = [], onPlay, onClose }: Props) {
  const [hideShorts, setHideShorts] = useState<boolean>(() => readHideShortsPreference());
  const [videos, setVideos] = useState<ChannelFeedVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [fromCache, setFromCache] = useState(false);
  const [cachedAt, setCachedAt] = useState<number | null>(null);
  const [shortsFilterUnavailable, setShortsFilterUnavailable] = useState(false);
  const [error, setError] = useState<{ message: string; requestId?: string; code?: string } | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const requestSeqRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const isMobile = useLayout() === "phone";
  const isMounted = useIsMounted();

  useEffect(() => {
    if (isMounted) dialogRef.current?.focus();
  }, [isMounted]);

  const load = useCallback(async () => {
    const requestId = ++requestSeqRef.current;
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLoading(true);
    setError(null);
    setFromCache(false);
    setCachedAt(null);
    setShortsFilterUnavailable(false);
    try {
      const {
        feed,
        fromCache: cached,
        cachedAt: cAt,
        shortsFilterUnavailable: filterUnavailable,
      } = await fetchChannelFeed(channelId, {
        excludeShorts: hideShorts,
        signal: controller.signal,
      });
      if (requestId !== requestSeqRef.current || controller.signal.aborted) return;
      setVideos(feed.videos);
      setFromCache(cached);
      setCachedAt(cAt ?? null);
      setShortsFilterUnavailable(Boolean(hideShorts && filterUnavailable));
    } catch (err) {
      if (requestId !== requestSeqRef.current || controller.signal.aborted) return;
      const code = err instanceof ChannelApiError ? err.code : undefined;
      setError({
        message: getFeedErrorMessage(code),
        requestId: getChannelErrorRequestId(err),
        code,
      });
    } finally {
      if (requestId === requestSeqRef.current && !controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, [channelId, hideShorts]);

  useEffect(() => {
    void load();
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [load]);

  const handleToggleHideShorts = () => {
    const next = !hideShorts;
    writeHideShortsPreference(next);
    setHideShorts(next);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.repeat) onClose(); };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const handleOverlayClick = (e: React.MouseEvent) => {
    if (e.target === overlayRef.current) onClose();
  };

  const modalContent = (
    <div
      ref={overlayRef}
      onClick={handleOverlayClick}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.7)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
        padding: "20px",
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={channelName}
        style={{
          background: "var(--surface)",
          border: "1px solid var(--border)",
          borderRadius: "12px",
          maxWidth: "520px",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          maxHeight: "calc(100dvh - 40px)",
          overflow: "hidden",
          outline: "none",
        }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            flexWrap: isMobile ? "wrap" : "nowrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "8px",
            padding: "16px 20px",
            borderBottom: "1px solid var(--border)",
            flexShrink: 0,
          }}
        >
          <div style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
            <span style={{ fontWeight: 600, fontSize: "15px", color: "var(--text)" }}>
              {channelName}
            </span>
            <span style={{
              marginLeft: "8px",
              background: "var(--violet-glow)",
              color: "var(--violet-soft)",
              fontSize: "10px",
              fontWeight: 600,
              padding: "2px 6px",
              borderRadius: "4px",
              letterSpacing: "0.04em",
              whiteSpace: "nowrap",
            }}>
              CHANNEL
            </span>
          </div>
          <div
            style={
              isMobile
                ? { order: 3, flexBasis: "100%", display: "flex", alignItems: "center" }
                : { display: "flex", alignItems: "center", flexShrink: 0 }
            }
          >
            <button
              type="button"
              role="switch"
              aria-checked={hideShorts}
              className="hide-shorts-toggle"
              onClick={handleToggleHideShorts}
              onKeyDown={(e) => {
                if (e.key === " " || e.key === "Enter") {
                  e.stopPropagation();
                }
              }}
            >
              <span>Hide Shorts</span>
              <span
                aria-hidden="true"
                style={{
                  position: "relative",
                  display: "inline-block",
                  width: "28px",
                  height: "16px",
                  borderRadius: "9999px",
                  background: hideShorts ? "var(--violet)" : "var(--border)",
                  transition: "background-color 0.15s",
                  flexShrink: 0,
                }}
              >
                <span
                  style={{
                    position: "absolute",
                    top: "2px",
                    left: hideShorts ? "14px" : "2px",
                    width: "12px",
                    height: "12px",
                    borderRadius: "9999px",
                    background: "var(--text)",
                    transition: "left 0.15s",
                  }}
                />
              </span>
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            title="Close"
            style={{
              background: "none",
              border: "none",
              color: isMobile ? "var(--text-dim)" : "var(--text-muted)",
              cursor: "pointer",
              fontSize: "18px",
              lineHeight: 1,
              flexShrink: 0,
              ...(isMobile && {
                order: 2,
                minWidth: "44px",
                minHeight: "44px",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
              }),
            }}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>

        {/* Body */}
        <div style={{ overflowY: "auto", overscrollBehavior: "contain", padding: "12px" }}>
          {loading && (
            <div style={{ textAlign: "center", color: "var(--text-muted)", padding: "40px 0", fontSize: "14px" }}>
              Loading videos...
            </div>
          )}

          {error && (
            <div style={{ textAlign: "center", padding: "40px 20px" }}>
              <p style={{ color: "#f87171", marginBottom: error.requestId ? "8px" : "16px", fontSize: "14px" }}>{error.message}</p>
              {error.requestId && (
                <p style={{ color: "var(--text-muted)", margin: "0 0 16px", fontSize: "12px", fontFamily: "monospace" }}>
                  Reference: {error.requestId}
                </p>
              )}
              <button
                onClick={load}
                style={{
                  background: "var(--surface-2)",
                  border: "1px solid var(--border)",
                  borderRadius: "6px",
                  color: "var(--text)",
                  cursor: "pointer",
                  padding: "8px 16px",
                  fontSize: "13px",
                }}
              >
                Retry
              </button>
            </div>
          )}

          {!loading && !error && hideShorts && shortsFilterUnavailable && (
            <div
              role="status"
              style={{
                margin: "0 0 8px",
                padding: "8px 12px",
                borderRadius: "6px",
                background: "var(--surface-2)",
                border: "1px solid var(--border-hi)",
                fontSize: "12px",
                color: "var(--text-dim)",
              }}
            >
              Shorts filter unavailable for this channel
            </div>
          )}

          {!loading && !error && fromCache && cachedAt !== null && (
            <div style={{
              margin: "0 0 8px",
              padding: "8px 12px",
              borderRadius: "6px",
              background: "var(--surface-2)",
              border: "1px solid var(--border)",
              fontSize: "12px",
              color: "var(--text-muted)",
            }}>
              Showing cached videos from {new Date(cachedAt).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })} — YouTube could not be reached.
            </div>
          )}

          {!loading && !error && videos.length === 0 && (
            <div style={{ textAlign: "center", color: "var(--text-muted)", padding: "40px 0", fontSize: "14px" }}>
              No videos found.
            </div>
          )}

          {!loading && !error && videos.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
              {videos.map((video) => (
                <button
                  key={video.ytId}
                  onClick={() => { onPlay(video); onClose(); }}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    padding: "8px",
                    borderRadius: "8px",
                    border: "none",
                    background: "none",
                    cursor: "pointer",
                    textAlign: "left",
                    width: "100%",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = "var(--surface-2)")}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "none")}
                >
                  <div style={{ display: "flex", alignItems: isMobile ? "flex-start" : "center", gap: "12px", width: "100%" }}>
                    <div style={{ position: "relative", width: 96, height: 54, borderRadius: "4px", overflow: "hidden", flexShrink: 0, background: "var(--surface-2)" }}>
                      {video.thumbnail && (
                        <Image src={video.thumbnail} alt={video.title} fill style={{ objectFit: "cover" }} unoptimized />
                      )}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{
                        fontSize: "13px",
                        fontWeight: 500,
                        color: "var(--text)",
                        lineHeight: 1.3,
                        marginBottom: "4px",
                        overflow: "hidden",
                        textOverflow: isMobile ? undefined : "ellipsis",
                        whiteSpace: isMobile ? "normal" : "nowrap",
                        display: isMobile ? "-webkit-box" : "block",
                        WebkitBoxOrient: isMobile ? "vertical" : undefined,
                        WebkitLineClamp: isMobile ? 2 : undefined,
                        overflowWrap: isMobile ? "anywhere" : undefined,
                      }}>
                        {video.title}
                      </div>
                      {video.publishedAt && (
                        <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                          {new Date(video.publishedAt).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })}
                        </div>
                      )}
                    </div>
                  </div>
                  {(() => {
                    const ratio = watchHistory.find((entry) => (entry.mediaType ?? "youtube") === "youtube" && entry.ytId === video.ytId)?.lastWatchedRatio ?? 0;
                    return ratio > 0 ? (
                      <div style={{ marginTop: "6px", height: "2px", background: "var(--border)", borderRadius: "1px", width: "100%" }}>
                        <div
                          style={{
                            height: "100%",
                            width: `${Math.min(1, ratio) * 100}%`,
                            background: "var(--violet)",
                            borderRadius: "1px",
                          }}
                        />
                      </div>
                    ) : null;
                  })()}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  if (!isMounted) return null;
  return createPortal(modalContent, document.body);
}
