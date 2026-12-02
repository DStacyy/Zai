export type PageId = "now-playing" | "library" | "playlist" | "settings" | "about";

export type VisualStyle = "glass" | "solid";
export type ThemeMode = "dark" | "light" | "system";
export type AccentPreset =
  | "violet"
  | "blue"
  | "teal"
  | "amber"
  | "rose"
  | "slate"
  | "coral"
  | "custom";

export type AnimationIntensity = "off" | "subtle" | "full";
export type PerformanceProfile =
  | "balanced"
  | "performance"
  | "visual"
  | "custom"
  | "adaptive";

export type RepeatMode = "off" | "one" | "all";
export type ViewMode = "grid" | "list";
export type SortField = "name" | "modified" | "size" | "added";
export type SortOrder = "asc" | "desc";

export interface AppearanceSettings {
  visualStyle: VisualStyle;
  themeMode: ThemeMode;
  accentPreset: AccentPreset;
  customAccent: string;
  cornerRadius: number; // px (4..24)
  surfaceTransparency: number; // % (0..45)
  blurStrength: number; // px (0..24)
  shadowIntensity: number; // % (0..100)
  animationIntensity: AnimationIntensity;
  sidebarCompact: boolean;
  thumbnailSize: "small" | "medium" | "large";
  gridDensity: "compact" | "comfortable" | "spacious";
  playerControlSize: "compact" | "normal" | "large";
  autoHideControls: boolean;
  autoHideDelaySec: number;
  defaultLandingPage: "now-playing" | "library" | "playlist";
  performanceProfile: PerformanceProfile;
}

export interface PlaybackSettings {
  defaultVolume: number;
  muted: boolean;
  defaultSpeed: number;
  seekStepSec: number;
  resumeBehavior: "ask" | "always" | "never";
  completedThresholdPct: number;
  repeatMode: RepeatMode;
  shuffle: boolean;
  frameStepFpsFallback: number;
  autoPlayNext: boolean;
}

export interface LibrarySettings {
  viewMode: ViewMode;
  sortBy: SortField;
  sortOrder: SortOrder;
  includeSubfolders: boolean;
  extensionFilter: string[]; // empty = all supported video extensions
  enableThumbnailCache: boolean;
  pinnedFolders: string[];
  hiddenPaths: string[];
  screenshotFolder: string | null;
}

export interface SubtitleSettings {
  enabled: boolean;
  fontSizePx: number;
  textColor: string;
  backgroundOpacity: number; // 0..100
  position: "bottom" | "top";
  verticalMarginPct: number; // 4..20
  timingOffsetMs: number; // -10000..10000
}

export type ShortcutAction =
  | "playPause"
  | "seekBackward"
  | "seekForward"
  | "volumeUp"
  | "volumeDown"
  | "fullscreen"
  | "mute"
  | "nextVideo"
  | "prevVideo"
  | "openFile"
  | "openFolder"
  | "setLoopA"
  | "setLoopB"
  | "clearLoop"
  | "addMarker"
  | "prevFrame"
  | "nextFrame"
  | "takeScreenshot"
  | "addNote"
  | "toggleSubtitles"
  | "toggleMiniPlayer";

export type ShortcutMap = Record<ShortcutAction, string>;

export interface AdvancedSettings {
  hardwareAutoDetectOnStart: boolean;
  rememberWindowMiniPlayer: boolean;
  confirmBeforeClearHistory: boolean;
  developerDiagnostics: boolean;
  aboutLinks: {
    developerName: string;
    githubUrl: string;
    websiteUrl: string;
    docsUrl: string;
    licenseLabel: string;
  };
}

export interface AppSettings {
  version: number;
  appearance: AppearanceSettings;
  playback: PlaybackSettings;
  library: LibrarySettings;
  subtitles: SubtitleSettings;
  shortcuts: ShortcutMap;
  advanced: AdvancedSettings;
}

export interface VideoFileEntry {
  name: string;
  path: string;
  parentDir: string;
  extension: string;
  sizeBytes: number;
  modifiedMs?: number | null;
  createdMs?: number | null;
  durationSec?: number | null;
  width?: number | null;
  height?: number | null;
  videoCodec?: string | null;
  audioCodec?: string | null;
  fps?: number | null;
}

export interface SubfolderEntry {
  name: string;
  path: string;
  modifiedMs?: number | null;
}

export interface DirectoryScanResult {
  currentPath: string;
  parentPath?: string | null;
  subfolders: SubfolderEntry[];
  files: VideoFileEntry[];
  totalFound: number;
  truncated: boolean;
  scanDurationMs: number;
}

export interface MediaProbeInfo {
  path: string;
  fileName: string;
  extension: string;
  sizeBytes: number;
  modifiedMs?: number | null;
  durationSec?: number | null;
  width?: number | null;
  height?: number | null;
  videoCodec?: string | null;
  audioCodec?: string | null;
  fps?: number | null;
  containerBrand?: string | null;
}

export interface HistoryEntry {
  path: string;
  name: string;
  sizeBytes?: number;
  lastPositionSec: number;
  durationSec: number;
  progressPct: number;
  completed: boolean;
  lastPlayedAt: string; // ISO string
  favorite: boolean;
  playCount: number;
}

export type HistoryStore = Record<string, HistoryEntry>;

export interface RecentStore {
  videos: Array<{
    path: string;
    name: string;
    openedAt: string;
    durationSec?: number;
  }>;
  folders: Array<{
    path: string;
    name: string;
    openedAt: string;
  }>;
}

export interface PlaylistItem {
  id: string;
  path: string;
  name: string;
  sizeBytes?: number;
  durationSec?: number;
  addedAt: string;
}

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  items: PlaylistItem[];
}

export interface PlaylistsStore {
  playlists: Playlist[];
}

export type MarkerCategory =
  | "Highlight"
  | "Clutch"
  | "Funny"
  | "Achievement"
  | "Strategy"
  | "Custom";

export interface GameplayMarker {
  id: string;
  videoPath: string;
  timestampSec: number;
  category: MarkerCategory;
  customLabel?: string;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export type MarkersStore = Record<string, GameplayMarker[]>;

export interface TimestampNote {
  id: string;
  videoPath: string;
  timestampSec: number;
  endTimestampSec?: number | null; // Optional clip range bookmark
  text: string;
  createdAt: string;
}

export type NotesStore = Record<string, TimestampNote[]>;

export interface SubtitleCue {
  id: number;
  startMs: number;
  endMs: number;
  text: string;
}

export interface LoadedSubtitleTrack {
  fileName: string;
  path?: string;
  format: "srt" | "vtt";
  cues: SubtitleCue[];
}

export interface HardwareProfile {
  cpuBrand: string;
  physicalCores: number;
  logicalCores: number;
  totalRamBytes: number;
  totalRamGb: number;
  osName: string;
  arch: string;
  recommendedProfile: "performance" | "balanced" | "visual";
  reason: string;
  gpuRenderer?: string;
}

export interface StorageFileStat {
  name: string;
  sizeBytes: number;
  exists: boolean;
}

export interface StorageSummary {
  appDataDir: string;
  thumbnailsDir: string;
  jsonFiles: StorageFileStat[];
  thumbnailCount: number;
  thumbnailBytes: number;
}

export interface ToastMessage {
  id: string;
  type: "info" | "success" | "warning" | "error";
  title: string;
  description?: string;
}
