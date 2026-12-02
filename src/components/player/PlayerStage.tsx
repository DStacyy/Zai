import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  Captions,
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  Gamepad2,
  Maximize2,
  MessageSquarePlus,
  Minimize2,
  PanelRight,
  Pause,
  PictureInPicture2,
  Play,
  Plus,
  Repeat,
  Repeat1,
  RotateCcw,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  StepBack,
  StepForward,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
} from "lucide-react";
import { MARKER_CATEGORY_META, PLAYBACK_SPEEDS } from "../../constants/defaults";
import { useApp } from "../../context/AppContext";
import {
  extractErrorMessage,
  pickFolder,
  saveScreenshotFile,
  toAssetUrl,
  toggleAppFullscreen,
} from "../../services/tauriBridge";
import { MarkerCategory } from "../../types/app";
import { formatDuration } from "../../utils/format";
import { ZaiLogo } from "../common/ZaiLogo";
import { NowPlayingSidePanel, SidePanelTab } from "./NowPlayingSidePanel";
import { SubtitleOverlay } from "./SubtitleOverlay";
import { TimelineBar } from "./TimelineBar";

const MARKER_CATEGORIES: MarkerCategory[] = [
  "Highlight",
  "Clutch",
  "Funny",
  "Achievement",
  "Strategy",
  "Custom",
];

interface PlayerStageProps {
  externalAddMarkerTrigger?: number;
  externalScreenshotTrigger?: number;
  externalAddNoteTrigger?: number;
}

export const PlayerStage: React.FC<PlayerStageProps> = ({
  externalAddMarkerTrigger = 0,
  externalScreenshotTrigger = 0,
  externalAddNoteTrigger = 0,
}) => {
  const {
    activePage,
    setActivePage,
    settings,
    updateSettings,
    videoRef,
    currentMedia,
    isPlaying,
    currentTime,
    duration,
    volume,
    muted,
    playbackRate,
    isFullscreen,
    setIsFullscreen,
    isMiniPlayer,
    setIsMiniPlayer,
    mediaError,
    resumePrompt,
    acceptResumePrompt,
    startFromBeginningPrompt,
    loopA,
    loopB,
    setPointA,
    setPointB,
    clearLoop,
    timelineZoom,
    setTimelineZoom,
    openAndPlayFile,
    promptOpenFile,
    promptOpenFolderAndBrowse,
    togglePlayPause,
    seekTo,
    stepFrame,
    changeVolume,
    toggleMute,
    changePlaybackRate,
    playNext,
    playPrevious,
    closeCurrentMedia,
    subtitleTrack,
    promptLoadSubtitle,
    clearSubtitleTrack,
    recent,
    currentVideoMarkers,
    addMarker,
    jumpToAdjacentMarker,
    onVideoLoadedMetadata,
    onVideoTimeUpdate,
    onVideoPlay,
    onVideoPause,
    onVideoEnded,
    onVideoError,
    pushToast,
  } = useApp();

  const [showSidePanel, setShowSidePanel] = useState(true);
  const [sideTab, setSideTab] = useState<SidePanelTab>("info");
  const [showGamerBar, setShowGamerBar] = useState(true);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [showSubMenu, setShowSubMenu] = useState(false);

  // Add Marker Popover state
  const [markerModalOpen, setMarkerModalOpen] = useState(false);
  const [markerTimeSnapshot, setMarkerTimeSnapshot] = useState(0);
  const [markerCat, setMarkerCat] = useState<MarkerCategory>("Highlight");
  const [markerCustomLabel, setMarkerCustomLabel] = useState("");
  const [markerNote, setMarkerNote] = useState("");

  const idleTimerRef = useRef<number | null>(null);

  const isDockedMini = Boolean(
    currentMedia && (activePage !== "now-playing" || isMiniPlayer)
  );
  const isFullStageVisible = activePage === "now-playing" && !isMiniPlayer;

  const resetAutoHideTimer = useCallback(() => {
    setControlsVisible(true);
    if (idleTimerRef.current) {
      window.clearTimeout(idleTimerRef.current);
    }
    if (
      settings.appearance.autoHideControls &&
      isPlaying &&
      !markerModalOpen &&
      !showSubMenu
    ) {
      idleTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, (settings.appearance.autoHideDelaySec || 3) * 1000);
    }
  }, [
    isPlaying,
    markerModalOpen,
    settings.appearance.autoHideControls,
    settings.appearance.autoHideDelaySec,
    showSubMenu,
  ]);

  useEffect(() => {
    resetAutoHideTimer();
    return () => {
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    };
  }, [isPlaying, resetAutoHideTimer]);

  const openAddMarkerDialog = useCallback(() => {
    if (!currentMedia) return;
    const t = videoRef.current?.currentTime ?? currentTime;
    setMarkerTimeSnapshot(t);
    setMarkerNote("");
    setMarkerModalOpen(true);
    setControlsVisible(true);
  }, [currentMedia, currentTime, videoRef]);

  const captureCurrentFrame = useCallback(async () => {
    const v = videoRef.current;
    if (!v || !currentMedia || v.videoWidth === 0 || v.videoHeight === 0) {
      pushToast("warning", "Cannot Capture Frame", "No decoded video frame is ready yet.");
      return;
    }

    let destFolder = settings.library.screenshotFolder;
    if (!destFolder) {
      const chosen = await pickFolder("Select Folder to Save Screenshots");
      if (!chosen) return;
      destFolder = chosen;
      updateSettings((prev) => ({
        ...prev,
        library: { ...prev.library, screenshotFolder: chosen },
      }));
    }

    try {
      const canvas = document.createElement("canvas");
      canvas.width = v.videoWidth;
      canvas.height = v.videoHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/png");

      const baseStem = currentMedia.fileName.replace(/\.[^.]+$/, "");
      const timeTag = formatDuration(v.currentTime).replace(/:/g, "-");
      const suggested = `${baseStem}_${timeTag}.png`;

      const savedPath = await saveScreenshotFile(destFolder, suggested, dataUrl);
      pushToast("success", "Screenshot Saved", savedPath);
    } catch (err) {
      pushToast("error", "Screenshot Error", extractErrorMessage(err).message);
    }
  }, [
    currentMedia,
    pushToast,
    settings.library.screenshotFolder,
    updateSettings,
    videoRef,
  ]);

  // Respond to global keyboard shortcut triggers from AppShell
  const prevMarkerTrig = useRef(externalAddMarkerTrigger);
  useEffect(() => {
    if (externalAddMarkerTrigger !== prevMarkerTrig.current) {
      prevMarkerTrig.current = externalAddMarkerTrigger;
      openAddMarkerDialog();
    }
  }, [externalAddMarkerTrigger, openAddMarkerDialog]);

  const prevShotTrig = useRef(externalScreenshotTrigger);
  useEffect(() => {
    if (externalScreenshotTrigger !== prevShotTrig.current) {
      prevShotTrig.current = externalScreenshotTrigger;
      captureCurrentFrame();
    }
  }, [captureCurrentFrame, externalScreenshotTrigger]);

  const prevNoteTrig = useRef(externalAddNoteTrigger);
  useEffect(() => {
    if (externalAddNoteTrigger !== prevNoteTrig.current) {
      prevNoteTrig.current = externalAddNoteTrigger;
      if (currentMedia) {
        setActivePage("now-playing");
        setIsMiniPlayer(false);
        setShowSidePanel(true);
        setSideTab("notes");
      }
    }
  }, [currentMedia, externalAddNoteTrigger, setActivePage, setIsMiniPlayer]);

  const handleSaveMarkerModal = (e: React.FormEvent) => {
    e.preventDefault();
    addMarker({
      timestampSec: markerTimeSnapshot,
      category: markerCat,
      customLabel: markerCat === "Custom" ? markerCustomLabel : undefined,
      note: markerNote,
    });
    setMarkerModalOpen(false);
  };

  const cycleRepeatMode = () => {
    updateSettings((prev) => {
      const order: Array<"off" | "all" | "one"> = ["off", "all", "one"];
      const next = order[(order.indexOf(prev.playback.repeatMode) + 1) % order.length];
      return {
        ...prev,
        playback: { ...prev.playback, repeatMode: next },
      };
    });
  };

  const toggleShuffle = () => {
    updateSettings((prev) => ({
      ...prev,
      playback: { ...prev.playback, shuffle: !prev.playback.shuffle },
    }));
  };

  const handleFullscreenToggle = async () => {
    try {
      const next = await toggleAppFullscreen();
      setIsFullscreen(next);
    } catch {
      // Ignore fullscreen toggle errors
    }
  };

  const resolutionBadge = useMemo(() => {
    const h = currentMedia?.height;
    if (!h) return null;
    if (h >= 2160) return "4K UHD";
    if (h >= 1440) return "1440p QHD";
    if (h >= 1080) return "1080p FHD";
    if (h >= 720) return "720p HD";
    return `${h}p`;
  }, [currentMedia?.height]);

  const mediaSrc = useMemo(
    () => (currentMedia ? toAssetUrl(currentMedia.path) : ""),
    [currentMedia]
  );

  const controlPadding =
    settings.appearance.playerControlSize === "compact"
      ? "8px 14px"
      : settings.appearance.playerControlSize === "large"
      ? "16px 22px"
      : "12px 18px";

  const playButtonSize =
    settings.appearance.playerControlSize === "compact"
      ? 36
      : settings.appearance.playerControlSize === "large"
      ? 48
      : 42;

  // Hide completely if user is on another page and no video is open
  if (!isFullStageVisible && !isDockedMini) {
    return null;
  }

  return (
    <div
      style={
        isDockedMini
          ? {
              position: "fixed",
              right: 22,
              bottom: 22,
              width: 356,
              zIndex: 75,
              borderRadius: "var(--radius-lg)",
              background: "var(--elevated-bg)",
              backdropFilter: "var(--panel-backdrop)",
              border: "1px solid var(--border-strong)",
              boxShadow: "0 20px 50px rgba(0,0,0,0.55)",
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
            }
          : {
              width: "100%",
              height: "100%",
              display: "flex",
              minWidth: 0,
              minHeight: 0,
            }
      }
    >
      {/* Video + Controls Stage */}
      <div
        onMouseMove={isFullStageVisible ? resetAutoHideTimer : undefined}
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 0,
          display: "flex",
          flexDirection: "column",
          position: "relative",
          background: isDockedMini ? "#05070e" : "transparent",
        }}
      >
        {/* Top Header Bar (Full Stage Only, hidden in Fullscreen when controls auto-hide) */}
        {isFullStageVisible && (!isFullscreen || controlsVisible) && (
          <div className="page-header">
            <div className="page-title-group">
              <h1 className="page-title">
                {currentMedia ? currentMedia.fileName : "Now Playing"}
              </h1>
              <p className="page-subtitle">
                {currentMedia
                  ? currentMedia.path
                  : "Zai • Local MP4 & WebView Media Engine • Database-less Playback"}
              </p>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <button type="button" className="btn" onClick={promptOpenFile}>
                <Plus size={14} />
                <span>Open Video</span>
              </button>
              {currentMedia && (
                <>
                  <button
                    type="button"
                    className={`icon-btn ${showGamerBar ? "active" : ""}`}
                    onClick={() => setShowGamerBar((s) => !s)}
                    title="Toggle Gamer Toolkit Bar"
                  >
                    <Gamepad2 size={17} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => {
                      setIsMiniPlayer(true);
                      setActivePage("library");
                    }}
                    title="Mini Player Mode (I)"
                  >
                    <PictureInPicture2 size={17} />
                  </button>
                  {!isFullscreen && (
                    <button
                      type="button"
                      className={`icon-btn ${showSidePanel ? "active" : ""}`}
                      onClick={() => setShowSidePanel((s) => !s)}
                      title="Toggle Information & Markers Panel"
                    >
                      <PanelRight size={17} />
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {/* Video Viewport Container */}
        <div
          style={{
            flex: 1,
            minHeight: isDockedMini ? 196 : 0,
            height: isDockedMini ? 196 : undefined,
            margin: isFullStageVisible && !isFullscreen ? "12px 16px 0" : 0,
            borderRadius:
              isFullStageVisible && !isFullscreen ? "var(--radius-lg)" : 0,
            overflow: "hidden",
            background: "#04060c",
            position: "relative",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            border:
              isFullStageVisible && !isFullscreen
                ? "1px solid var(--border-subtle)"
                : "none",
          }}
          onDoubleClick={isFullStageVisible ? handleFullscreenToggle : undefined}
        >
          {/* Persistent HTML5 Video Element */}
          <video
            ref={videoRef}
            src={mediaSrc || undefined}
            playsInline
            onClick={togglePlayPause}
            onLoadedMetadata={onVideoLoadedMetadata}
            onTimeUpdate={onVideoTimeUpdate}
            onPlay={onVideoPlay}
            onPause={onVideoPause}
            onEnded={onVideoEnded}
            onError={currentMedia ? onVideoError : undefined}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "contain",
              display: currentMedia && !mediaError ? "block" : "none",
              cursor: controlsVisible ? "pointer" : "none",
            }}
          />

          {/* Top-Left Overlay Badges */}
          {currentMedia && !mediaError && !isDockedMini && controlsVisible && (
            <div
              style={{
                position: "absolute",
                top: 14,
                left: 14,
                display: "flex",
                alignItems: "center",
                gap: 8,
                pointerEvents: "none",
                zIndex: 15,
              }}
            >
              {resolutionBadge && (
                <span
                  style={{
                    padding: "4px 10px",
                    borderRadius: 8,
                    background: "rgba(9, 13, 26, 0.72)",
                    backdropFilter: "blur(8px)",
                    border: "1px solid rgba(255,255,255,0.14)",
                    color: "#f8fafc",
                    fontSize: 11.5,
                    fontWeight: 600,
                  }}
                >
                  {resolutionBadge}
                </span>
              )}
              {loopA !== null && (
                <span
                  style={{
                    padding: "4px 10px",
                    borderRadius: 8,
                    background: "rgba(20, 184, 166, 0.24)",
                    border: "1px solid rgba(20, 184, 166, 0.55)",
                    color: "#5eead4",
                    fontSize: 11.5,
                    fontWeight: 600,
                    fontFamily: "var(--font-mono)",
                  }}
                >
                  Loop {formatDuration(loopA)} → {loopB !== null ? formatDuration(loopB) : "..."}
                </span>
              )}
            </div>
          )}

          {/* Custom SRT/VTT Subtitle Overlay */}
          {currentMedia && !mediaError && <SubtitleOverlay compact={isDockedMini} />}

          {/* Resume Playback Choice Banner (Section 10) */}
          {resumePrompt && !isDockedMini && (
            <div
              style={{
                position: "absolute",
                top: 14,
                right: 14,
                zIndex: 25,
                padding: "10px 14px",
                borderRadius: "var(--radius)",
                background: "rgba(12, 16, 30, 0.92)",
                backdropFilter: "blur(12px)",
                border: "1px solid rgba(var(--accent-rgb), 0.45)",
                boxShadow: "0 12px 28px rgba(0,0,0,0.5)",
                display: "flex",
                alignItems: "center",
                gap: 10,
              }}
            >
              <RotateCcw size={16} color="var(--accent)" />
              <div style={{ fontSize: 12.5, color: "#f8fafc" }}>
                Stopped at <strong>{formatDuration(resumePrompt.savedPositionSec)}</strong>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                style={{ padding: "5px 10px", fontSize: 12 }}
                onClick={acceptResumePrompt}
              >
                Resume
              </button>
              <button
                type="button"
                className="btn"
                style={{ padding: "5px 10px", fontSize: 12 }}
                onClick={startFromBeginningPrompt}
              >
                Start from Beginning
              </button>
            </div>
          )}

          {/* Add Gameplay Marker Floating Card (Mockup Panel 5) */}
          {markerModalOpen && !isDockedMini && (
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                position: "absolute",
                left: 20,
                bottom: 20,
                width: 310,
                zIndex: 35,
                padding: 16,
                borderRadius: "var(--radius-lg)",
                background: "rgba(13, 18, 34, 0.95)",
                backdropFilter: "blur(16px)",
                border: "1px solid rgba(var(--accent-rgb), 0.42)",
                boxShadow: "0 20px 44px rgba(0,0,0,0.6)",
              }}
            >
              <form
                onSubmit={handleSaveMarkerModal}
                style={{ display: "flex", flexDirection: "column", gap: 10 }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <span style={{ fontSize: 14, fontWeight: 650, color: "#f8fafc" }}>
                    Add Marker
                  </span>
                  <span
                    className="pill"
                    style={{ fontFamily: "var(--font-mono)", fontSize: 12 }}
                  >
                    {formatDuration(markerTimeSnapshot)}
                  </span>
                </div>

                <div style={{ fontSize: 11.5, color: "#94a3b8" }}>Category</div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(2, 1fr)",
                    gap: 6,
                  }}
                >
                  {MARKER_CATEGORIES.map((cat) => {
                    const meta = MARKER_CATEGORY_META[cat];
                    const selected = markerCat === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setMarkerCat(cat)}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          padding: "6px 9px",
                          borderRadius: 8,
                          border: selected
                            ? `1px solid ${meta.color}`
                            : "1px solid rgba(255,255,255,0.1)",
                          background: selected ? meta.badgeBg : "rgba(255,255,255,0.04)",
                          color: "#f8fafc",
                          fontSize: 12,
                          fontWeight: selected ? 600 : 400,
                          cursor: "pointer",
                        }}
                      >
                        <span
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: "50%",
                            background: meta.color,
                          }}
                        />
                        <span>{cat}</span>
                      </button>
                    );
                  })}
                </div>

                {markerCat === "Custom" && (
                  <input
                    className="input-field"
                    placeholder="Custom label (e.g. Boss Phase 2)"
                    value={markerCustomLabel}
                    onChange={(e) => setMarkerCustomLabel(e.target.value)}
                  />
                )}

                <input
                  className="input-field"
                  placeholder="Optional note (e.g. Epic clutch 1v4)"
                  value={markerNote}
                  onChange={(e) => setMarkerNote(e.target.value)}
                  autoFocus
                />

                <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setMarkerModalOpen(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary">
                    Save Marker
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Explicit Media Error Display */}
          {mediaError && (
            <div
              style={{
                maxWidth: 460,
                padding: 24,
                textAlign: "center",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 10,
              }}
            >
              <AlertTriangle size={36} color="#f43f5e" />
              <div style={{ fontSize: 16, fontWeight: 650, color: "#f8fafc" }}>
                {mediaError.title}
              </div>
              <div style={{ fontSize: 13, color: "#94a3b8", lineHeight: 1.55 }}>
                {mediaError.detail}
              </div>
              <div
                style={{
                  fontSize: 11,
                  fontFamily: "var(--font-mono)",
                  color: "#64748b",
                }}
              >
                Error Code: {mediaError.code}
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={promptOpenFile}
                >
                  Open Another File
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={promptOpenFolderAndBrowse}
                >
                  Browse Folder
                </button>
              </div>
            </div>
          )}

          {/* Empty Welcome State */}
          {!currentMedia && !mediaError && !isDockedMini && (
            <div
              style={{
                maxWidth: 480,
                padding: 28,
                textAlign: "center",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 14,
              }}
            >
              <ZaiLogo size={68} title="Zai" />
              <div>
                <h2 style={{ margin: "0 0 6px", fontSize: 22, fontWeight: 700, color: "#f8fafc" }}>
                  Welcome to Zai
                </h2>
                <p style={{ margin: 0, fontSize: 13.5, color: "#94a3b8", lineHeight: 1.55 }}>
                  Open any MP4 video directly from disk or browse a folder — zero cloud, zero
                  database indexing, instant playback.
                </p>
              </div>

              <div style={{ display: "flex", gap: 10, marginTop: 4 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={promptOpenFile}
                >
                  <Play size={15} />
                  <span>Open Video File</span>
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={promptOpenFolderAndBrowse}
                >
                  <FolderOpen size={15} />
                  <span>Open Folder</span>
                </button>
              </div>

              {recent.videos.length > 0 && (
                <div style={{ marginTop: 10, width: "100%" }}>
                  <div style={{ fontSize: 11.5, color: "#64748b", marginBottom: 6 }}>
                    Recently Opened
                  </div>
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      justifyContent: "center",
                      gap: 6,
                    }}
                  >
                    {recent.videos.slice(0, 3).map((rv) => (
                      <button
                        key={rv.path}
                        type="button"
                        className="btn"
                        style={{ fontSize: 12, padding: "5px 10px", maxWidth: 210 }}
                        onClick={() => openAndPlayFile(rv.path)}
                      >
                        <span
                          style={{
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {rv.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Mini Player Compact Controls */}
        {isDockedMini && currentMedia && (
          <div
            style={{
              padding: "9px 12px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              borderTop: "1px solid var(--border-subtle)",
            }}
          >
            <div style={{ minWidth: 0, flex: 1 }}>
              <div
                style={{
                  fontSize: 12.5,
                  fontWeight: 600,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {currentMedia.fileName}
              </div>
              <div
                style={{
                  fontSize: 11,
                  color: "var(--text-secondary)",
                  fontFamily: "var(--font-mono)",
                }}
              >
                {formatDuration(currentTime)} / {formatDuration(duration)}
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 3 }}>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 28, height: 28 }}
                onClick={playPrevious}
                title="Previous"
              >
                <SkipBack size={14} />
              </button>
              <button
                type="button"
                className="icon-btn active"
                style={{ width: 30, height: 30 }}
                onClick={togglePlayPause}
                title="Play / Pause"
              >
                {isPlaying ? <Pause size={14} /> : <Play size={14} />}
              </button>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 28, height: 28 }}
                onClick={playNext}
                title="Next"
              >
                <SkipForward size={14} />
              </button>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 28, height: 28 }}
                onClick={() => {
                  setIsMiniPlayer(false);
                  setActivePage("now-playing");
                }}
                title="Expand to Now Playing"
              >
                <Maximize2 size={14} />
              </button>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 28, height: 28 }}
                onClick={closeCurrentMedia}
                title="Close Video"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}

        {/* Full Now Playing Controls + Gamer Toolkit Bar */}
        {isFullStageVisible && (!isFullscreen || controlsVisible) && (
          <div
            style={{
              padding: controlPadding,
              display: "flex",
              flexDirection: "column",
              gap: 6,
              opacity: controlsVisible || !isPlaying ? 1 : 0.18,
              transition: "opacity var(--transition-fast)",
            }}
          >
            {/* Scrubber Timeline with Markers, Loop & Zoom */}
            <TimelineBar
              currentTime={currentTime}
              duration={duration}
              markers={currentVideoMarkers}
              loopA={loopA}
              loopB={loopB}
              zoom={timelineZoom}
              onSeek={seekTo}
              onZoomChange={setTimelineZoom}
            />

            {/* Primary Transport Row */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              {/* Left: Timestamps & Volume */}
              <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 210 }}>
                <span
                  style={{
                    fontSize: 12.5,
                    fontFamily: "var(--font-mono)",
                    color: "var(--text-secondary)",
                    minWidth: 106,
                  }}
                >
                  <strong style={{ color: "var(--text-primary)" }}>
                    {formatDuration(currentTime)}
                  </strong>{" "}
                  / {formatDuration(duration)}
                </span>

                <button
                  type="button"
                  className="icon-btn"
                  onClick={toggleMute}
                  title="Mute / Unmute (M)"
                >
                  {muted || volume === 0 ? <VolumeX size={17} /> : <Volume2 size={17} />}
                </button>
                <input
                  type="range"
                  className="styled-slider"
                  min={0}
                  max={1}
                  step={0.02}
                  value={muted ? 0 : volume}
                  onChange={(e) => changeVolume(Number(e.target.value))}
                  style={{ width: 78 }}
                  aria-label="Volume"
                />
              </div>

              {/* Center: Transport Buttons */}
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <button
                  type="button"
                  className={`icon-btn ${settings.playback.shuffle ? "active" : ""}`}
                  onClick={toggleShuffle}
                  title="Shuffle Queue"
                >
                  <Shuffle size={16} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={playPrevious}
                  disabled={!currentMedia}
                  title="Previous Video (P)"
                >
                  <SkipBack size={18} />
                </button>
                <button
                  type="button"
                  onClick={togglePlayPause}
                  disabled={!currentMedia}
                  title="Play / Pause (Space)"
                  style={{
                    width: playButtonSize,
                    height: playButtonSize,
                    borderRadius: "50%",
                    border: "none",
                    background: "var(--accent)",
                    color: "#ffffff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: currentMedia ? "pointer" : "not-allowed",
                    opacity: currentMedia ? 1 : 0.45,
                    boxShadow: "0 6px 18px rgba(var(--accent-rgb), 0.42)",
                  }}
                >
                  {isPlaying ? (
                    <Pause size={19} fill="currentColor" />
                  ) : (
                    <Play size={19} fill="currentColor" style={{ marginLeft: 2 }} />
                  )}
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={playNext}
                  disabled={!currentMedia}
                  title="Next Video (N)"
                >
                  <SkipForward size={18} />
                </button>
                <button
                  type="button"
                  className={`icon-btn ${
                    settings.playback.repeatMode !== "off" ? "active" : ""
                  }`}
                  onClick={cycleRepeatMode}
                  title={`Repeat: ${settings.playback.repeatMode.toUpperCase()}`}
                >
                  {settings.playback.repeatMode === "one" ? (
                    <Repeat1 size={16} />
                  ) : (
                    <Repeat size={16} />
                  )}
                </button>
              </div>

              {/* Right: Speed, Subtitles, Fullscreen */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "flex-end",
                  gap: 6,
                  minWidth: 210,
                  position: "relative",
                }}
              >
                <select
                  className="select-field"
                  value={playbackRate}
                  onChange={(e) => changePlaybackRate(Number(e.target.value))}
                  style={{ padding: "5px 8px", fontSize: 12 }}
                  title="Playback Speed"
                >
                  {PLAYBACK_SPEEDS.map((spd) => (
                    <option key={spd} value={spd}>
                      {spd}x
                    </option>
                  ))}
                </select>

                <div style={{ position: "relative" }}>
                  <button
                    type="button"
                    className={`icon-btn ${
                      subtitleTrack && settings.subtitles.enabled ? "active" : ""
                    }`}
                    onClick={() => setShowSubMenu((s) => !s)}
                    title="Subtitles (.srt / .vtt)"
                  >
                    <Captions size={18} />
                  </button>

                  {showSubMenu && (
                    <div
                      className="surface-card"
                      style={{
                        position: "absolute",
                        right: 0,
                        bottom: 42,
                        width: 248,
                        padding: 12,
                        zIndex: 45,
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                        background: "var(--elevated-bg)",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <span style={{ fontSize: 12.5, fontWeight: 650 }}>Subtitles</span>
                        <label
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 5,
                            fontSize: 12,
                            cursor: "pointer",
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={settings.subtitles.enabled}
                            onChange={(e) =>
                              updateSettings((prev) => ({
                                ...prev,
                                subtitles: {
                                  ...prev.subtitles,
                                  enabled: e.target.checked,
                                },
                              }))
                            }
                          />
                          <span>Show</span>
                        </label>
                      </div>

                      <div style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
                        {subtitleTrack
                          ? `${subtitleTrack.fileName} (${subtitleTrack.cues.length} cues)`
                          : "No subtitle loaded"}
                      </div>

                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ flex: 1, padding: "5px 8px", fontSize: 12 }}
                          onClick={() => {
                            setShowSubMenu(false);
                            promptLoadSubtitle();
                          }}
                        >
                          Load SRT/VTT
                        </button>
                        {subtitleTrack && (
                          <button
                            type="button"
                            className="btn"
                            style={{ padding: "5px 8px", fontSize: 12 }}
                            onClick={clearSubtitleTrack}
                          >
                            Clear
                          </button>
                        )}
                      </div>

                      {subtitleTrack && (
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            fontSize: 11.5,
                            paddingTop: 4,
                            borderTop: "1px solid var(--border-subtle)",
                          }}
                        >
                          <span>Offset: {settings.subtitles.timingOffsetMs} ms</span>
                          <div style={{ display: "flex", gap: 4 }}>
                            <button
                              type="button"
                              className="btn"
                              style={{ padding: "2px 7px", fontSize: 11 }}
                              onClick={() =>
                                updateSettings((p) => ({
                                  ...p,
                                  subtitles: {
                                    ...p.subtitles,
                                    timingOffsetMs: p.subtitles.timingOffsetMs - 100,
                                  },
                                }))
                              }
                            >
                              -100ms
                            </button>
                            <button
                              type="button"
                              className="btn"
                              style={{ padding: "2px 7px", fontSize: 11 }}
                              onClick={() =>
                                updateSettings((p) => ({
                                  ...p,
                                  subtitles: {
                                    ...p.subtitles,
                                    timingOffsetMs: p.subtitles.timingOffsetMs + 100,
                                  },
                                }))
                              }
                            >
                              +100ms
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  className="icon-btn"
                  onClick={handleFullscreenToggle}
                  title="Fullscreen (F)"
                >
                  {isFullscreen ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
                </button>
              </div>
            </div>

            {/* Integrated Gamer Toolkit Strip */}
            {showGamerBar && currentMedia && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 6,
                  paddingTop: 8,
                  marginTop: 2,
                  borderTop: "1px solid var(--border-subtle)",
                  flexWrap: "wrap",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: "5px 10px", fontSize: 12 }}
                    onClick={openAddMarkerDialog}
                    title="Add Gameplay Marker (G)"
                  >
                    <Sparkles size={13} color="var(--accent)" />
                    <span>Marker</span>
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: "5px 8px", fontSize: 12 }}
                    disabled={currentVideoMarkers.length === 0}
                    onClick={() => jumpToAdjacentMarker(-1)}
                    title="Previous Marker"
                  >
                    <ChevronLeft size={13} />
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: "5px 8px", fontSize: 12 }}
                    disabled={currentVideoMarkers.length === 0}
                    onClick={() => jumpToAdjacentMarker(1)}
                    title="Next Marker"
                  >
                    <ChevronRight size={13} />
                  </button>

                  <span
                    style={{
                      width: 1,
                      height: 18,
                      background: "var(--border-subtle)",
                      margin: "0 2px",
                    }}
                  />

                  <button
                    type="button"
                    className={`btn ${loopA !== null ? "btn-primary" : ""}`}
                    style={{ padding: "5px 9px", fontSize: 12 }}
                    onClick={() => setPointA()}
                    title="Set Loop Point A (A)"
                  >
                    <span>A Loop {loopA !== null ? `(${formatDuration(loopA)})` : ""}</span>
                  </button>
                  <button
                    type="button"
                    className={`btn ${loopB !== null ? "btn-primary" : ""}`}
                    style={{ padding: "5px 9px", fontSize: 12 }}
                    onClick={() => setPointB()}
                    title="Set Loop Point B (B)"
                  >
                    <span>B Loop {loopB !== null ? `(${formatDuration(loopB)})` : ""}</span>
                  </button>
                  {(loopA !== null || loopB !== null) && (
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: "5px 8px", fontSize: 12 }}
                      onClick={clearLoop}
                      title="Clear A–B Loop (L)"
                    >
                      Clear
                    </button>
                  )}

                  <span
                    style={{
                      width: 1,
                      height: 18,
                      background: "var(--border-subtle)",
                      margin: "0 2px",
                    }}
                  />

                  <button
                    type="button"
                    className="btn"
                    style={{ padding: "5px 9px", fontSize: 12 }}
                    onClick={() => stepFrame(-1)}
                    title="Previous Frame (,)"
                  >
                    <StepBack size={13} />
                    <span>Frame -</span>
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: "5px 9px", fontSize: 12 }}
                    onClick={() => stepFrame(1)}
                    title="Next Frame (.)"
                  >
                    <span>Frame +</span>
                    <StepForward size={13} />
                  </button>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: "5px 9px", fontSize: 12 }}
                    onClick={() => {
                      const next =
                        timelineZoom === 1 ? 2 : timelineZoom === 2 ? 4 : timelineZoom === 4 ? 8 : 1;
                      setTimelineZoom(next);
                    }}
                    title="Timeline Zoom"
                  >
                    <ZoomIn size={13} />
                    <span>{timelineZoom}x</span>
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: "5px 9px", fontSize: 12 }}
                    onClick={captureCurrentFrame}
                    title="Capture Frame Screenshot (S)"
                  >
                    <Camera size={13} />
                    <span>Screenshot</span>
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: "5px 9px", fontSize: 12 }}
                    onClick={() => {
                      setShowSidePanel(true);
                      setSideTab("notes");
                    }}
                    title="Add Timestamp Note (T)"
                  >
                    <MessageSquarePlus size={13} />
                    <span>Note</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right Information / Markers / Notes / Queue Panel */}
      {isFullStageVisible && !isFullscreen && showSidePanel && (
        <NowPlayingSidePanel
          activeTab={sideTab}
          onTabChange={setSideTab}
          onOpenAddMarkerModal={openAddMarkerDialog}
        />
      )}
    </div>
  );
};
