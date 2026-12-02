import React, { useCallback, useMemo, useRef, useState } from "react";
import { MARKER_CATEGORY_META } from "../../constants/defaults";
import { GameplayMarker } from "../../types/app";
import { formatDuration, formatPreciseTimestamp } from "../../utils/format";

interface TimelineBarProps {
  currentTime: number;
  duration: number;
  markers: GameplayMarker[];
  loopA: number | null;
  loopB: number | null;
  zoom: number;
  onSeek: (timeSec: number) => void;
  onZoomChange?: (nextZoom: number) => void;
}

export const TimelineBar: React.FC<TimelineBarProps> = ({
  currentTime,
  duration,
  markers,
  loopA,
  loopB,
  zoom,
  onSeek,
  onZoomChange,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [hoverRatio, setHoverRatio] = useState<number | null>(null);
  const [hoveredMarker, setHoveredMarker] = useState<GameplayMarker | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Visible time window when Timeline Zoom > 1x
  const { windowStart, windowEnd, windowSpan } = useMemo(() => {
    const safeDur = Math.max(0.01, duration);
    if (zoom <= 1) {
      return { windowStart: 0, windowEnd: safeDur, windowSpan: safeDur };
    }
    const span = safeDur / zoom;
    let start = currentTime - span / 2;
    if (start < 0) start = 0;
    if (start + span > safeDur) start = Math.max(0, safeDur - span);
    return { windowStart: start, windowEnd: start + span, windowSpan: span };
  }, [currentTime, duration, zoom]);

  const timeToPct = useCallback(
    (t: number) => {
      if (windowSpan <= 0) return 0;
      return Math.max(0, Math.min(100, ((t - windowStart) / windowSpan) * 100));
    },
    [windowSpan, windowStart]
  );

  const clientXToTime = useCallback(
    (clientX: number) => {
      const el = trackRef.current;
      if (!el || duration <= 0) return 0;
      const rect = el.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      return windowStart + ratio * windowSpan;
    },
    [duration, windowSpan, windowStart]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (duration <= 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    onSeek(clientXToTime(e.clientX));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = trackRef.current;
    if (!el || duration <= 0) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setHoverRatio(ratio);
    if (isDragging) {
      onSeek(windowStart + ratio * windowSpan);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDragging) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      setIsDragging(false);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!onZoomChange || duration <= 0) return;
    if (e.ctrlKey || e.shiftKey || zoom > 1) {
      e.preventDefault();
      const step = e.deltaY < 0 ? 1 : -1;
      const levels = [1, 2, 4, 8];
      const idx = levels.indexOf(zoom);
      const nextIdx = Math.max(0, Math.min(levels.length - 1, (idx === -1 ? 0 : idx) + step));
      onZoomChange(levels[nextIdx]);
    }
  };

  const progressPct = duration > 0 ? timeToPct(currentTime) : 0;
  const hoverTimeSec =
    hoverRatio !== null && duration > 0 ? windowStart + hoverRatio * windowSpan : null;

  // Visible markers inside current zoom window
  const visibleMarkers = useMemo(
    () =>
      markers.filter(
        (m) => m.timestampSec >= windowStart && m.timestampSec <= windowEnd
      ),
    [markers, windowEnd, windowStart]
  );

  const loopLeftPct = loopA !== null ? timeToPct(loopA) : null;
  const loopRightPct = loopB !== null ? timeToPct(loopB) : null;

  return (
    <div style={{ position: "relative", width: "100%", padding: "8px 0 4px" }}>
      {/* Hover Tooltip (Marker or Timestamp) */}
      {(hoveredMarker || hoverTimeSec !== null) && duration > 0 && (
        <div
          style={{
            position: "absolute",
            bottom: 24,
            left: hoveredMarker
              ? `${timeToPct(hoveredMarker.timestampSec)}%`
              : `${(hoverRatio ?? 0) * 100}%`,
            transform: "translateX(-50%)",
            padding: "4px 9px",
            borderRadius: 7,
            background: "rgba(9, 13, 26, 0.94)",
            border: "1px solid rgba(255,255,255,0.14)",
            color: "#f8fafc",
            fontSize: 11.5,
            fontWeight: 600,
            whiteSpace: "nowrap",
            pointerEvents: "none",
            zIndex: 30,
            boxShadow: "0 6px 18px rgba(0,0,0,0.45)",
          }}
        >
          {hoveredMarker ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  background: MARKER_CATEGORY_META[hoveredMarker.category].color,
                }}
              />
              <span>
                {hoveredMarker.category === "Custom" && hoveredMarker.customLabel
                  ? hoveredMarker.customLabel
                  : hoveredMarker.category}
              </span>
              <span style={{ opacity: 0.72, fontFamily: "var(--font-mono)" }}>
                {formatDuration(hoveredMarker.timestampSec)}
              </span>
              {hoveredMarker.note && (
                <span style={{ opacity: 0.85, fontWeight: 400 }}>
                  — {hoveredMarker.note.slice(0, 32)}
                </span>
              )}
            </span>
          ) : (
            <span style={{ fontFamily: "var(--font-mono)" }}>
              { zoom > 1 ? formatPreciseTimestamp(hoverTimeSec) : formatDuration(hoverTimeSec) }
            </span>
          )}
        </div>
      )}

      {/* Interactive Scrubber Track */}
      <div
        ref={trackRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          setHoverRatio(null);
          setHoveredMarker(null);
        }}
        onWheel={handleWheel}
        style={{
          position: "relative",
          height: 16,
          display: "flex",
          alignItems: "center",
          cursor: duration > 0 ? "pointer" : "default",
          touchAction: "none",
        }}
      >
        {/* Track Background */}
        <div
          style={{
            position: "relative",
            width: "100%",
            height: 6,
            borderRadius: 999,
            background: "rgba(255, 255, 255, 0.18)",
            overflow: "visible",
          }}
        >
          {/* A–B Loop Highlight Segment */}
          {loopLeftPct !== null && loopRightPct !== null && loopRightPct > loopLeftPct && (
            <div
              style={{
                position: "absolute",
                left: `${loopLeftPct}%`,
                width: `${loopRightPct - loopLeftPct}%`,
                top: -2,
                bottom: -2,
                borderRadius: 4,
                background: "rgba(20, 184, 166, 0.34)",
                borderLeft: "2px solid #14b8a6",
                borderRight: "2px solid #14b8a6",
                pointerEvents: "none",
              }}
            />
          )}

          {/* Single Point A Indicator before Point B is chosen */}
          {loopLeftPct !== null && loopRightPct === null && (
            <div
              title={`Loop A: ${formatDuration(loopA)}`}
              style={{
                position: "absolute",
                left: `${loopLeftPct}%`,
                top: -4,
                bottom: -4,
                width: 2.5,
                background: "#14b8a6",
                pointerEvents: "none",
              }}
            />
          )}

          {/* Played Progress Fill */}
          <div
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              bottom: 0,
              width: `${progressPct}%`,
              borderRadius: 999,
              background: "var(--accent)",
              pointerEvents: "none",
            }}
          />

          {/* Gameplay Marker Dots */}
          {duration > 0 &&
            visibleMarkers.map((mk) => {
              const leftPct = timeToPct(mk.timestampSec);
              const meta = MARKER_CATEGORY_META[mk.category];
              return (
                <button
                  key={mk.id}
                  type="button"
                  aria-label={`Jump to ${mk.category} marker at ${formatDuration(
                    mk.timestampSec
                  )}`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSeek(mk.timestampSec);
                  }}
                  onMouseEnter={() => setHoveredMarker(mk)}
                  onMouseLeave={() => setHoveredMarker(null)}
                  style={{
                    position: "absolute",
                    left: `${leftPct}%`,
                    top: "50%",
                    transform: "translate(-50%, -50%)",
                    width: 10,
                    height: 10,
                    padding: 0,
                    borderRadius: "50%",
                    background: meta.color,
                    border: "1.5px solid #ffffff",
                    boxShadow: `0 0 8px ${meta.color}`,
                    cursor: "pointer",
                    zIndex: 12,
                  }}
                />
              );
            })}

          {/* Scrubber Playhead Thumb */}
          {duration > 0 && (
            <div
              style={{
                position: "absolute",
                left: `${progressPct}%`,
                top: "50%",
                transform: "translate(-50%, -50%)",
                width: 13,
                height: 13,
                borderRadius: "50%",
                background: "#ffffff",
                border: "2.5px solid var(--accent)",
                boxShadow: "0 2px 8px rgba(0,0,0,0.5)",
                pointerEvents: "none",
                zIndex: 14,
              }}
            />
          )}
        </div>
      </div>

      {/* Zoom Window Range Indicator when zoomed in */}
      {zoom > 1 && duration > 0 && (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: 10.5,
            color: "rgba(255,255,255,0.62)",
            fontFamily: "var(--font-mono)",
            marginTop: -2,
          }}
        >
          <span>Zoom {zoom}x • {formatDuration(windowStart)}</span>
          <span>{formatDuration(windowEnd)}</span>
        </div>
      )}
    </div>
  );
};
