import {
  AccentPreset,
  AppearanceSettings,
  AppSettings,
  MarkerCategory,
  PerformanceProfile,
  ShortcutAction,
  ShortcutMap,
} from "../types/app";

export const ACCENT_PRESETS: Record<
  Exclude<AccentPreset, "custom">,
  { label: string; hex: string }
> = {
  violet: { label: "Violet", hex: "#8B5CF6" },
  blue: { label: "Blue", hex: "#3B82F6" },
  teal: { label: "Teal", hex: "#14B8A6" },
  amber: { label: "Amber", hex: "#F59E0B" },
  rose: { label: "Rose", hex: "#F43F5E" },
  slate: { label: "Slate", hex: "#64748B" },
  coral: { label: "Coral", hex: "#FB7185" },
};

export const MARKER_CATEGORY_META: Record<
  MarkerCategory,
  { label: string; color: string; badgeBg: string }
> = {
  Highlight: {
    label: "Highlight",
    color: "#8B5CF6",
    badgeBg: "rgba(139, 92, 246, 0.18)",
  },
  Clutch: {
    label: "Clutch",
    color: "#F43F5E",
    badgeBg: "rgba(244, 63, 94, 0.18)",
  },
  Funny: {
    label: "Funny",
    color: "#F59E0B",
    badgeBg: "rgba(245, 158, 11, 0.18)",
  },
  Achievement: {
    label: "Achievement",
    color: "#10B981",
    badgeBg: "rgba(16, 185, 129, 0.18)",
  },
  Strategy: {
    label: "Strategy",
    color: "#3B82F6",
    badgeBg: "rgba(59, 130, 246, 0.18)",
  },
  Custom: {
    label: "Custom",
    color: "#EC4899",
    badgeBg: "rgba(236, 72, 153, 0.18)",
  },
};

export const DEFAULT_SHORTCUTS: ShortcutMap = {
  playPause: "Space",
  seekBackward: "ArrowLeft",
  seekForward: "ArrowRight",
  volumeUp: "ArrowUp",
  volumeDown: "ArrowDown",
  fullscreen: "KeyF",
  mute: "KeyM",
  nextVideo: "KeyN",
  prevVideo: "KeyP",
  openFile: "Ctrl+KeyO",
  openFolder: "Ctrl+Shift+KeyO",
  setLoopA: "KeyA",
  setLoopB: "KeyB",
  clearLoop: "KeyL",
  addMarker: "KeyG",
  prevFrame: "Comma",
  nextFrame: "Period",
  takeScreenshot: "KeyS",
  addNote: "KeyT",
  toggleSubtitles: "KeyC",
  toggleMiniPlayer: "KeyI",
};

export const SHORTCUT_LABELS: Record<
  ShortcutAction,
  { label: string; group: "Playback" | "Navigation & Files" | "Gamer Toolkit" }
> = {
  playPause: { label: "Play / Pause", group: "Playback" },
  seekBackward: { label: "Seek Backward", group: "Playback" },
  seekForward: { label: "Seek Forward", group: "Playback" },
  volumeUp: { label: "Volume Up", group: "Playback" },
  volumeDown: { label: "Volume Down", group: "Playback" },
  mute: { label: "Mute / Unmute", group: "Playback" },
  fullscreen: { label: "Toggle Fullscreen", group: "Playback" },
  toggleSubtitles: { label: "Toggle Subtitles", group: "Playback" },
  toggleMiniPlayer: { label: "Toggle Mini Player", group: "Navigation & Files" },
  nextVideo: { label: "Next Video", group: "Navigation & Files" },
  prevVideo: { label: "Previous Video", group: "Navigation & Files" },
  openFile: { label: "Open Video File", group: "Navigation & Files" },
  openFolder: { label: "Open Video Folder", group: "Navigation & Files" },
  addMarker: { label: "Add Gameplay Marker", group: "Gamer Toolkit" },
  setLoopA: { label: "Set Loop Point A", group: "Gamer Toolkit" },
  setLoopB: { label: "Set Loop Point B", group: "Gamer Toolkit" },
  clearLoop: { label: "Clear A–B Loop", group: "Gamer Toolkit" },
  prevFrame: { label: "Previous Frame", group: "Gamer Toolkit" },
  nextFrame: { label: "Next Frame", group: "Gamer Toolkit" },
  takeScreenshot: { label: "Capture Frame Screenshot", group: "Gamer Toolkit" },
  addNote: { label: "Add Timestamp Note", group: "Gamer Toolkit" },
};

export const PERFORMANCE_PROFILE_VALUES: Record<
  Exclude<PerformanceProfile, "custom" | "adaptive">,
  Partial<AppearanceSettings>
> = {
  balanced: {
    visualStyle: "glass",
    cornerRadius: 14,
    surfaceTransparency: 22,
    blurStrength: 10,
    shadowIntensity: 50,
    animationIntensity: "subtle",
  },
  performance: {
    visualStyle: "solid",
    cornerRadius: 10,
    surfaceTransparency: 0,
    blurStrength: 0,
    shadowIntensity: 20,
    animationIntensity: "off",
  },
  visual: {
    visualStyle: "glass",
    cornerRadius: 16,
    surfaceTransparency: 30,
    blurStrength: 18,
    shadowIntensity: 75,
    animationIntensity: "full",
  },
};

export const DEFAULT_SETTINGS: AppSettings = {
  version: 1,
  appearance: {
    visualStyle: "glass",
    themeMode: "dark",
    accentPreset: "violet",
    customAccent: "#8B5CF6",
    cornerRadius: 14,
    surfaceTransparency: 22,
    blurStrength: 10,
    shadowIntensity: 50,
    animationIntensity: "subtle",
    sidebarCompact: false,
    thumbnailSize: "medium",
    gridDensity: "comfortable",
    playerControlSize: "normal",
    autoHideControls: true,
    autoHideDelaySec: 3,
    defaultLandingPage: "now-playing",
    performanceProfile: "balanced",
  },
  playback: {
    defaultVolume: 0.85,
    muted: false,
    defaultSpeed: 1.0,
    seekStepSec: 5,
    resumeBehavior: "ask",
    completedThresholdPct: 95,
    repeatMode: "off",
    shuffle: false,
    frameStepFpsFallback: 30,
    autoPlayNext: true,
  },
  library: {
    viewMode: "grid",
    sortBy: "name",
    sortOrder: "asc",
    includeSubfolders: false,
    extensionFilter: [],
    enableThumbnailCache: true,
    pinnedFolders: [],
    hiddenPaths: [],
    screenshotFolder: null,
  },
  subtitles: {
    enabled: true,
    fontSizePx: 22,
    textColor: "#FFFFFF",
    backgroundOpacity: 68,
    position: "bottom",
    verticalMarginPct: 8,
    timingOffsetMs: 0,
  },
  shortcuts: { ...DEFAULT_SHORTCUTS },
  advanced: {
    hardwareAutoDetectOnStart: true,
    rememberWindowMiniPlayer: true,
    confirmBeforeClearHistory: true,
    developerDiagnostics: false,
    aboutLinks: {
      developerName: "Configurable Developer / Team Placeholder",
      githubUrl: "",
      websiteUrl: "",
      docsUrl: "",
      licenseLabel: "Pending Official License Selection",
    },
  },
};

export const SUPPORTED_EXTENSIONS = [
  "mp4",
  "m4v",
  "webm",
  "mov",
  "mkv",
  "ogv",
  "avi",
];

export const PLAYBACK_SPEEDS = [0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0];
