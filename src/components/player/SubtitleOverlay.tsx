import React, { useMemo } from "react";
import { useApp } from "../../context/AppContext";
import { findActiveSubtitleCues } from "../../services/subtitleParser";

export const SubtitleOverlay: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { subtitleTrack, currentTime, settings } = useApp();
  const subCfg = settings.subtitles;

  const activeCues = useMemo(() => {
    if (!subtitleTrack || !subCfg.enabled) return [];
    return findActiveSubtitleCues(
      subtitleTrack.cues,
      currentTime,
      subCfg.timingOffsetMs
    );
  }, [currentTime, subCfg.enabled, subCfg.timingOffsetMs, subtitleTrack]);

  if (!subtitleTrack || !subCfg.enabled || activeCues.length === 0) {
    return null;
  }

  const fontSize = compact ? Math.max(12, Math.round(subCfg.fontSizePx * 0.6)) : subCfg.fontSizePx;
  const bgAlpha = Math.max(0, Math.min(1, subCfg.backgroundOpacity / 100));

  return (
    <div
      style={{
        position: "absolute",
        left: "6%",
        right: "6%",
        ...(subCfg.position === "top"
          ? { top: `${subCfg.verticalMarginPct}%` }
          : { bottom: `${subCfg.verticalMarginPct + (compact ? 4 : 8)}%` }),
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 4,
        pointerEvents: "none",
        zIndex: 18,
      }}
    >
      {activeCues.map((cue) => (
        <div
          key={cue.id}
          style={{
            padding: compact ? "3px 8px" : "5px 14px",
            borderRadius: 8,
            background: `rgba(6, 9, 18, ${bgAlpha})`,
            color: subCfg.textColor || "#FFFFFF",
            fontSize: `${fontSize}px`,
            lineHeight: 1.38,
            fontWeight: 500,
            textAlign: "center",
            whiteSpace: "pre-line",
            textShadow:
              bgAlpha < 0.25 ? "0 2px 6px rgba(0,0,0,0.92), 0 0 2px rgba(0,0,0,0.95)" : "none",
            maxWidth: "92%",
          }}
        >
          {cue.text}
        </div>
      ))}
    </div>
  );
};
