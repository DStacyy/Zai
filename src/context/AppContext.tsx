import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { DEFAULT_SETTINGS } from "../constants/defaults";
import { parseSubtitleContent } from "../services/subtitleParser";
import {
  extractErrorMessage,
  getHardwareProfile,
  loadJsonStore,
  loadSubtitleText,
  pickFolder,
  pickSubtitleFile,
  pickVideoFiles,
  prepareMediaFile,
  resetJsonStore,
  saveJsonStore,
} from "../services/tauriBridge";
import {
  AppSettings,
  GameplayMarker,
  HardwareProfile,
  HistoryEntry,
  HistoryStore,
  LoadedSubtitleTrack,
  MarkerCategory,
  MarkersStore,
  MediaProbeInfo,
  NotesStore,
  PageId,
  Playlist,
  PlaylistItem,
  PlaylistsStore,
  RecentStore,
  TimestampNote,
  ToastMessage,
} from "../types/app";
import { generateId, getFileBaseName, normalizePathKey } from "../utils/format";

export interface QueueEntry {
  path: string;
  name: string;
  durationSec?: number;
}

export interface ResumePromptState {
  path: string;
  name: string;
  savedPositionSec: number;
  durationSec: number;
}

export interface MediaPlaybackError {
  code: string;
  title: string;
  detail: string;
  path?: string;
}

interface AppContextValue {
  ready: boolean;
  activePage: PageId;
  setActivePage: (page: PageId) => void;

  settings: AppSettings;
  updateSettings: (updater: (prev: AppSettings) => AppSettings) => void;
  resetAllSettings: () => Promise<void>;

  hardwareProfile: HardwareProfile | null;
  refreshHardwareProfile: () => Promise<void>;

  // Persistent Player State
  videoRef: React.RefObject<HTMLVideoElement | null>;
  currentMedia: MediaProbeInfo | null;
  queue: QueueEntry[];
  queueIndex: number;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  playbackRate: number;
  isFullscreen: boolean;
  setIsFullscreen: React.Dispatch<React.SetStateAction<boolean>>;
  isMiniPlayer: boolean;
  setIsMiniPlayer: React.Dispatch<React.SetStateAction<boolean>>;
  mediaError: MediaPlaybackError | null;
  clearMediaError: () => void;
  resumePrompt: ResumePromptState | null;
  acceptResumePrompt: () => void;
  startFromBeginningPrompt: () => void;

  // A–B Loop & Timeline Zoom
  loopA: number | null;
  loopB: number | null;
  setPointA: (time?: number) => void;
  setPointB: (time?: number) => void;
  clearLoop: () => void;
  timelineZoom: number;
  setTimelineZoom: React.Dispatch<React.SetStateAction<number>>;

  // Playback Actions
  openAndPlayFile: (
    filePath: string,
    customQueue?: QueueEntry[],
    startIndex?: number
  ) => Promise<void>;
  promptOpenFile: () => Promise<void>;
  promptOpenFolderAndBrowse: () => Promise<string | null>;
  togglePlayPause: () => void;
  seekTo: (timeSec: number) => void;
  seekRelative: (deltaSec: number) => void;
  stepFrame: (direction: 1 | -1) => void;
  changeVolume: (nextVol: number) => void;
  toggleMute: () => void;
  changePlaybackRate: (rate: number) => void;
  playNext: () => void;
  playPrevious: () => void;
  enqueueSmartNext: (entry: QueueEntry) => void;
  closeCurrentMedia: () => void;

  // Subtitles
  subtitleTrack: LoadedSubtitleTrack | null;
  promptLoadSubtitle: () => Promise<void>;
  loadSubtitleFromPath: (path: string) => Promise<void>;
  clearSubtitleTrack: () => void;

  // Library / Browser shared active directory
  activeBrowserFolder: string | null;
  setActiveBrowserFolder: (folder: string | null) => void;

  // History, Recent & Favorites
  history: HistoryStore;
  recent: RecentStore;
  toggleFavorite: (filePath: string, fileName?: string) => void;
  recordOpenedFolder: (folderPath: string) => void;
  clearWatchHistory: () => Promise<void>;

  // Playlists
  playlists: Playlist[];
  createPlaylist: (name: string, description?: string) => Playlist;
  renamePlaylist: (id: string, name: string) => void;
  deletePlaylist: (id: string) => void;
  addVideosToPlaylist: (
    playlistId: string,
    items: Array<{ path: string; name: string; sizeBytes?: number; durationSec?: number }>
  ) => void;
  removePlaylistItem: (playlistId: string, itemId: string) => void;
  reorderPlaylistItems: (playlistId: string, fromIdx: number, toIdx: number) => void;
  playPlaylist: (playlistId: string, startIndex?: number, shuffleOverride?: boolean) => void;

  // Gamer Toolkit: Markers & Timestamp Notes
  markersByVideo: MarkersStore;
  currentVideoMarkers: GameplayMarker[];
  addMarker: (input: {
    timestampSec: number;
    category: MarkerCategory;
    customLabel?: string;
    note?: string;
  }) => GameplayMarker | null;
  updateMarker: (
    markerId: string,
    patch: Partial<Pick<GameplayMarker, "category" | "customLabel" | "note" | "timestampSec">>
  ) => void;
  deleteMarker: (markerId: string) => void;
  replaceMarkersForCurrentVideo: (markers: GameplayMarker[]) => void;
  jumpToAdjacentMarker: (direction: 1 | -1) => void;

  notesByVideo: NotesStore;
  currentVideoNotes: TimestampNote[];
  addTimestampNote: (
    text: string,
    timestampSec?: number,
    endTimestampSec?: number | null
  ) => TimestampNote | null;
  deleteTimestampNote: (noteId: string) => void;

  // Video Event Bindings (used by persistent VideoEngine)
  onVideoLoadedMetadata: () => void;
  onVideoTimeUpdate: () => void;
  onVideoPlay: () => void;
  onVideoPause: () => void;
  onVideoEnded: () => void;
  onVideoError: () => void;

  // Toasts
  toasts: ToastMessage[];
  pushToast: (
    type: ToastMessage["type"],
    title: string,
    description?: string
  ) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function deepMergeSettings(loaded: Partial<AppSettings> | null): AppSettings {
  if (!loaded || typeof loaded !== "object") return DEFAULT_SETTINGS;
  return {
    version: DEFAULT_SETTINGS.version,
    appearance: { ...DEFAULT_SETTINGS.appearance, ...(loaded.appearance ?? {}) },
    playback: { ...DEFAULT_SETTINGS.playback, ...(loaded.playback ?? {}) },
    library: { ...DEFAULT_SETTINGS.library, ...(loaded.library ?? {}) },
    subtitles: { ...DEFAULT_SETTINGS.subtitles, ...(loaded.subtitles ?? {}) },
    shortcuts: { ...DEFAULT_SETTINGS.shortcuts, ...(loaded.shortcuts ?? {}) },
    advanced: {
      ...DEFAULT_SETTINGS.advanced,
      ...(loaded.advanced ?? {}),
      aboutLinks: {
        ...DEFAULT_SETTINGS.advanced.aboutLinks,
        ...(loaded.advanced?.aboutLinks ?? {}),
      },
    },
  };
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [activePage, setActivePage] = useState<PageId>("now-playing");
  const [hardwareProfile, setHardwareProfile] = useState<HardwareProfile | null>(null);

  const [history, setHistory] = useState<HistoryStore>({});
  const [recent, setRecent] = useState<RecentStore>({ videos: [], folders: [] });
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [markersByVideo, setMarkersByVideo] = useState<MarkersStore>({});
  const [notesByVideo, setNotesByVideo] = useState<NotesStore>({});

  const [activeBrowserFolder, setActiveBrowserFolder] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Player states
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [currentMedia, setCurrentMedia] = useState<MediaProbeInfo | null>(null);
  const [queue, setQueue] = useState<QueueEntry[]>([]);
  const [queueIndex, setQueueIndex] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(DEFAULT_SETTINGS.playback.defaultVolume);
  const [muted, setMuted] = useState(DEFAULT_SETTINGS.playback.muted);
  const [playbackRate, setPlaybackRate] = useState(DEFAULT_SETTINGS.playback.defaultSpeed);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMiniPlayer, setIsMiniPlayer] = useState(false);
  const [mediaError, setMediaError] = useState<MediaPlaybackError | null>(null);
  const [resumePrompt, setResumePrompt] = useState<ResumePromptState | null>(null);

  const [loopA, setLoopA] = useState<number | null>(null);
  const [loopB, setLoopB] = useState<number | null>(null);
  const [timelineZoom, setTimelineZoom] = useState<number>(1);
  const [subtitleTrack, setSubtitleTrack] = useState<LoadedSubtitleTrack | null>(null);

  // Dirty tracking refs so we never write unchanged JSON on initial mount
  const hydratedRef = useRef(false);
  const historyDirtyRef = useRef(false);
  const latestHistoryRef = useRef<HistoryStore>({});
  latestHistoryRef.current = history;

  const pushToast = useCallback(
    (type: ToastMessage["type"], title: string, description?: string) => {
      const id = generateId("toast");
      setToasts((prev) => [...prev.slice(-3), { id, type, title, description }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshHardwareProfile = useCallback(async () => {
    try {
      const hw = await getHardwareProfile();
      setHardwareProfile(hw);
    } catch {
      // Non-fatal
    }
  }, []);

  // Initial load from OS App Data JSON files
  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      try {
        const [
          settingsRes,
          historyRes,
          playlistsRes,
          recentRes,
          markersRes,
          notesRes,
          hw,
        ] = await Promise.all([
          loadJsonStore<Partial<AppSettings>>("settings"),
          loadJsonStore<HistoryStore>("history"),
          loadJsonStore<PlaylistsStore>("playlists"),
          loadJsonStore<RecentStore>("recent"),
          loadJsonStore<MarkersStore>("markers"),
          loadJsonStore<NotesStore>("notes"),
          getHardwareProfile().catch(() => null),
        ]);

        if (cancelled) return;

        const mergedSettings = deepMergeSettings(settingsRes.data);
        setSettings(mergedSettings);
        setActivePage(mergedSettings.appearance.defaultLandingPage);
        setVolume(mergedSettings.playback.defaultVolume);
        setMuted(mergedSettings.playback.muted);
        setPlaybackRate(mergedSettings.playback.defaultSpeed);

        if (historyRes.data && typeof historyRes.data === "object") {
          setHistory(historyRes.data);
        }
        if (playlistsRes.data?.playlists && Array.isArray(playlistsRes.data.playlists)) {
          setPlaylists(playlistsRes.data.playlists);
        }
        if (recentRes.data && typeof recentRes.data === "object") {
          setRecent({
            videos: Array.isArray(recentRes.data.videos) ? recentRes.data.videos : [],
            folders: Array.isArray(recentRes.data.folders) ? recentRes.data.folders : [],
          });
          if (recentRes.data.folders?.[0]?.path) {
            setActiveBrowserFolder(recentRes.data.folders[0].path);
          }
        }
        if (markersRes.data && typeof markersRes.data === "object") {
          setMarkersByVideo(markersRes.data);
        }
        if (notesRes.data && typeof notesRes.data === "object") {
          setNotesByVideo(notesRes.data);
        }
        if (hw) {
          setHardwareProfile(hw);
        }

        // Notify user if any JSON file underwent automatic corruption recovery
        for (const res of [
          settingsRes,
          historyRes,
          playlistsRes,
          recentRes,
          markersRes,
          notesRes,
        ]) {
          if (
            res.status === "recovered_from_backup" ||
            res.status === "corrupted_reset"
          ) {
            pushToast(
              "warning",
              `Storage Recovery (${res.store}.json)`,
              res.message ?? "Recovered safely from corrupted JSON state."
            );
          }
        }
      } finally {
        if (!cancelled) {
          hydratedRef.current = true;
          setReady(true);
        }
      }
    }

    bootstrap();
    return () => {
      cancelled = true;
    };
  }, [pushToast]);

  // Debounced JSON persistence (only after hydration)
  const settingsSkipFirst = useRef(true);
  useEffect(() => {
    if (!hydratedRef.current) return;
    if (settingsSkipFirst.current) {
      settingsSkipFirst.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      saveJsonStore("settings", settings).catch(() => {});
    }, 400);
    return () => clearTimeout(timer);
  }, [settings]);

  const playlistsSkipFirst = useRef(true);
  useEffect(() => {
    if (!hydratedRef.current) return;
    if (playlistsSkipFirst.current) {
      playlistsSkipFirst.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      saveJsonStore<PlaylistsStore>("playlists", { playlists }).catch(() => {});
    }, 400);
    return () => clearTimeout(timer);
  }, [playlists]);

  const recentSkipFirst = useRef(true);
  useEffect(() => {
    if (!hydratedRef.current) return;
    if (recentSkipFirst.current) {
      recentSkipFirst.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      saveJsonStore<RecentStore>("recent", recent).catch(() => {});
    }, 500);
    return () => clearTimeout(timer);
  }, [recent]);

  const markersSkipFirst = useRef(true);
  useEffect(() => {
    if (!hydratedRef.current) return;
    if (markersSkipFirst.current) {
      markersSkipFirst.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      saveJsonStore<MarkersStore>("markers", markersByVideo).catch(() => {});
    }, 400);
    return () => clearTimeout(timer);
  }, [markersByVideo]);

  const notesSkipFirst = useRef(true);
  useEffect(() => {
    if (!hydratedRef.current) return;
    if (notesSkipFirst.current) {
      notesSkipFirst.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      saveJsonStore<NotesStore>("notes", notesByVideo).catch(() => {});
    }, 400);
    return () => clearTimeout(timer);
  }, [notesByVideo]);

  const flushHistoryNow = useCallback((snapshot?: HistoryStore) => {
    if (!hydratedRef.current) return;
    const target = snapshot ?? latestHistoryRef.current;
    historyDirtyRef.current = false;
    saveJsonStore<HistoryStore>("history", target).catch(() => {});
  }, []);

  // Periodic 10-second flush for playback position (never writes every second!)
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (historyDirtyRef.current) {
        flushHistoryNow();
      }
    }, 10_000);

    const handleBeforeUnload = () => {
      if (historyDirtyRef.current) {
        flushHistoryNow();
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      clearInterval(interval);
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [flushHistoryNow]);

  const updateSettings = useCallback((updater: (prev: AppSettings) => AppSettings) => {
    setSettings((prev) => updater(prev));
  }, []);

  const resetAllSettings = useCallback(async () => {
    await resetJsonStore("settings");
    setSettings(DEFAULT_SETTINGS);
    pushToast("success", "Settings Reset", "All preferences restored to defaults.");
  }, [pushToast]);

  const recordOpenedFolder = useCallback((folderPath: string) => {
    const name = getFileBaseName(folderPath);
    const now = new Date().toISOString();
    setRecent((prev) => {
      const filtered = prev.folders.filter(
        (f) => normalizePathKey(f.path) !== normalizePathKey(folderPath)
      );
      return {
        ...prev,
        folders: [{ path: folderPath, name, openedAt: now }, ...filtered].slice(0, 25),
      };
    });
  }, []);

  const updatePlaybackProgressInState = useCallback(
    (media: MediaProbeInfo, posSec: number, durSec: number, flushImmediately = false) => {
      if (!Number.isFinite(posSec) || !Number.isFinite(durSec) || durSec <= 0) return;
      const key = normalizePathKey(media.path);
      const pct = Math.min(100, Math.max(0, (posSec / durSec) * 100));
      const completed = pct >= settings.playback.completedThresholdPct;

      setHistory((prev) => {
        const existing = prev[key];
        const nextEntry: HistoryEntry = {
          path: media.path,
          name: media.fileName,
          sizeBytes: media.sizeBytes,
          lastPositionSec: completed ? 0 : posSec,
          durationSec: durSec,
          progressPct: Math.round(pct * 10) / 10,
          completed,
          lastPlayedAt: new Date().toISOString(),
          favorite: existing?.favorite ?? false,
          playCount: existing?.playCount ?? 1,
        };
        const updated = { ...prev, [key]: nextEntry };
        latestHistoryRef.current = updated;
        historyDirtyRef.current = true;
        if (flushImmediately) {
          flushHistoryNow(updated);
        }
        return updated;
      });
    },
    [flushHistoryNow, settings.playback.completedThresholdPct]
  );

  const openAndPlayFile = useCallback(
    async (filePath: string, customQueue?: QueueEntry[], startIndex?: number) => {
      // Save previous video position before switching
      if (currentMedia && videoRef.current && duration > 0) {
        updatePlaybackProgressInState(
          currentMedia,
          videoRef.current.currentTime,
          duration,
          true
        );
      }

      setMediaError(null);
      setResumePrompt(null);
      setLoopA(null);
      setLoopB(null);
      setTimelineZoom(1);
      setSubtitleTrack(null);

      try {
        const info = await prepareMediaFile(filePath);
        setCurrentMedia(info);
        setCurrentTime(0);
        setDuration(info.durationSec ?? 0);

        if (customQueue && customQueue.length > 0) {
          setQueue(customQueue);
          setQueueIndex(
            startIndex !== undefined
              ? startIndex
              : Math.max(
                  0,
                  customQueue.findIndex(
                    (q) => normalizePathKey(q.path) === normalizePathKey(info.path)
                  )
                )
          );
        } else {
          setQueue((prevQueue) => {
            const idx = prevQueue.findIndex(
              (q) => normalizePathKey(q.path) === normalizePathKey(info.path)
            );
            if (idx >= 0) {
              setQueueIndex(idx);
              return prevQueue;
            }
            const single: QueueEntry = {
              path: info.path,
              name: info.fileName,
              durationSec: info.durationSec ?? undefined,
            };
            setQueueIndex(0);
            return [single];
          });
        }

        // Update recent.json & increment playCount in history
        const now = new Date().toISOString();
        setRecent((prev) => {
          const rest = prev.videos.filter(
            (v) => normalizePathKey(v.path) !== normalizePathKey(info.path)
          );
          return {
            ...prev,
            videos: [
              {
                path: info.path,
                name: info.fileName,
                openedAt: now,
                durationSec: info.durationSec ?? undefined,
              },
              ...rest,
            ].slice(0, 40),
          };
        });

        const key = normalizePathKey(info.path);
        const existingHist = latestHistoryRef.current[key];
        if (existingHist) {
          setHistory((prev) => {
            const updated = {
              ...prev,
              [key]: {
                ...existingHist,
                lastPlayedAt: now,
                playCount: (existingHist.playCount || 0) + 1,
              },
            };
            latestHistoryRef.current = updated;
            historyDirtyRef.current = true;
            return updated;
          });
        }

        // Auto-detect matching sidecar .srt or .vtt if present in same folder
        const dotIdx = info.path.lastIndexOf(".");
        if (dotIdx > 0) {
          const baseNoExt = info.path.slice(0, dotIdx);
          for (const ext of ["srt", "vtt"] as const) {
            try {
              const candidateSub = `${baseNoExt}.${ext}`;
              const subText = await loadSubtitleText(candidateSub);
              const parsed = parseSubtitleContent(subText, ext);
              if (parsed.cues.length > 0) {
                setSubtitleTrack({
                  fileName: getFileBaseName(candidateSub),
                  path: candidateSub,
                  format: parsed.format,
                  cues: parsed.cues,
                });
                break;
              }
            } catch {
              // No matching sidecar subtitle — ignore silently
            }
          }
        }
      } catch (err) {
        const parsed = extractErrorMessage(err);
        setMediaError({
          code: parsed.code,
          title:
            parsed.code === "FILE_NOT_FOUND"
              ? "Missing Video File"
              : parsed.code === "PERMISSION_DENIED"
              ? "Permission Denied"
              : parsed.code === "UNSUPPORTED_FORMAT"
              ? "Unsupported Video Format"
              : "Cannot Open Media",
          detail: parsed.message,
          path: filePath,
        });
        pushToast("error", "Playback Error", parsed.message);
      }
    },
    [currentMedia, duration, pushToast, updatePlaybackProgressInState]
  );

  const promptOpenFile = useCallback(async () => {
    const files = await pickVideoFiles(false);
    if (files.length > 0) {
      setActivePage("now-playing");
      setIsMiniPlayer(false);
      await openAndPlayFile(files[0]);
    }
  }, [openAndPlayFile]);

  const promptOpenFolderAndBrowse = useCallback(async () => {
    const folder = await pickFolder("Open Video Folder");
    if (folder) {
      setActiveBrowserFolder(folder);
      recordOpenedFolder(folder);
      setActivePage("library");
      return folder;
    }
    return null;
  }, [recordOpenedFolder]);

  // Video Element Event Handlers
  const onVideoLoadedMetadata = useCallback(() => {
    const v = videoRef.current;
    if (!v || !currentMedia) return;

    const realDuration = Number.isFinite(v.duration) ? v.duration : currentMedia.durationSec ?? 0;
    setDuration(realDuration);
    v.volume = volume;
    v.muted = muted;
    v.playbackRate = playbackRate;

    // Backfill actual decoded resolution/duration from WebView video element if MP4 header lacked them
    if (v.videoWidth > 0 && v.videoHeight > 0) {
      setCurrentMedia((prev) =>
        prev
          ? {
              ...prev,
              width: prev.width ?? v.videoWidth,
              height: prev.height ?? v.videoHeight,
              durationSec: realDuration || prev.durationSec,
            }
          : prev
      );
    }

    // Check Resume Playback logic
    const key = normalizePathKey(currentMedia.path);
    const saved = latestHistoryRef.current[key];
    if (
      saved &&
      !saved.completed &&
      saved.lastPositionSec >= 4 &&
      realDuration > 10 &&
      saved.lastPositionSec < realDuration - 3
    ) {
      if (settings.playback.resumeBehavior === "always") {
        v.currentTime = saved.lastPositionSec;
        setCurrentTime(saved.lastPositionSec);
        v.play().catch(() => {});
      } else if (settings.playback.resumeBehavior === "ask") {
        // Pause briefly or start playing while offering clear Resume vs Start from Beginning banner
        setResumePrompt({
          path: currentMedia.path,
          name: currentMedia.fileName,
          savedPositionSec: saved.lastPositionSec,
          durationSec: realDuration,
        });
        v.play().catch(() => {});
      } else {
        v.play().catch(() => {});
      }
    } else {
      v.play().catch(() => {});
    }
  }, [currentMedia, muted, playbackRate, settings.playback.resumeBehavior, volume]);

  const acceptResumePrompt = useCallback(() => {
    if (!resumePrompt || !videoRef.current) {
      setResumePrompt(null);
      return;
    }
    videoRef.current.currentTime = resumePrompt.savedPositionSec;
    setCurrentTime(resumePrompt.savedPositionSec);
    videoRef.current.play().catch(() => {});
    setResumePrompt(null);
  }, [resumePrompt]);

  const startFromBeginningPrompt = useCallback(() => {
    if (videoRef.current) {
      videoRef.current.currentTime = 0;
      setCurrentTime(0);
      videoRef.current.play().catch(() => {});
    }
    setResumePrompt(null);
  }, []);

  const onVideoTimeUpdate = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    const t = v.currentTime;

    // Enforce A–B Loop accurately
    if (loopA !== null && loopB !== null && loopB > loopA + 0.08) {
      if (t >= loopB || t < loopA - 0.25) {
        v.currentTime = loopA;
        setCurrentTime(loopA);
        return;
      }
    }

    setCurrentTime(t);
    if (currentMedia && v.duration > 0) {
      updatePlaybackProgressInState(currentMedia, t, v.duration, false);
    }
  }, [currentMedia, loopA, loopB, updatePlaybackProgressInState]);

  const onVideoPlay = useCallback(() => {
    setIsPlaying(true);
  }, []);

  const onVideoPause = useCallback(() => {
    setIsPlaying(false);
    const v = videoRef.current;
    if (v && currentMedia && v.duration > 0) {
      updatePlaybackProgressInState(currentMedia, v.currentTime, v.duration, true);
    }
  }, [currentMedia, updatePlaybackProgressInState]);

  const playNext = useCallback(() => {
    if (queue.length === 0) return;
    if (settings.playback.shuffle && queue.length > 1) {
      let nextIdx = queueIndex;
      while (nextIdx === queueIndex) {
        nextIdx = Math.floor(Math.random() * queue.length);
      }
      openAndPlayFile(queue[nextIdx].path, queue, nextIdx);
      return;
    }

    const nextIdx = queueIndex + 1;
    if (nextIdx < queue.length) {
      openAndPlayFile(queue[nextIdx].path, queue, nextIdx);
    } else if (settings.playback.repeatMode === "all" && queue.length > 0) {
      openAndPlayFile(queue[0].path, queue, 0);
    }
  }, [
    openAndPlayFile,
    queue,
    queueIndex,
    settings.playback.repeatMode,
    settings.playback.shuffle,
  ]);

  const playPrevious = useCallback(() => {
    if (videoRef.current && videoRef.current.currentTime > 3.5) {
      videoRef.current.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    if (queue.length === 0) return;
    const prevIdx = queueIndex - 1;
    if (prevIdx >= 0) {
      openAndPlayFile(queue[prevIdx].path, queue, prevIdx);
    } else if (settings.playback.repeatMode === "all" && queue.length > 0) {
      openAndPlayFile(queue[queue.length - 1].path, queue, queue.length - 1);
    }
  }, [openAndPlayFile, queue, queueIndex, settings.playback.repeatMode]);

  const onVideoEnded = useCallback(() => {
    const v = videoRef.current;
    if (v && currentMedia && v.duration > 0) {
      updatePlaybackProgressInState(currentMedia, v.duration, v.duration, true);
    }

    if (settings.playback.repeatMode === "one" && v) {
      v.currentTime = 0;
      v.play().catch(() => {});
      return;
    }

    if (settings.playback.autoPlayNext && queue.length > 1) {
      playNext();
    } else {
      setIsPlaying(false);
    }
  }, [
    currentMedia,
    playNext,
    queue.length,
    settings.playback.autoPlayNext,
    settings.playback.repeatMode,
    updatePlaybackProgressInState,
  ]);

  const onVideoError = useCallback(() => {
    const v = videoRef.current;
    const mediaErr = v?.error;
    let code = "MEDIA_DECODE_ERROR";
    let title = "Unsupported Codec or Corrupted Media";
    let detail =
      "The system WebView could not decode this video stream. Ensure the MP4 uses a compatible codec such as H.264 (AVC) + AAC.";

    if (mediaErr) {
      switch (mediaErr.code) {
        case MediaError.MEDIA_ERR_ABORTED:
          code = "MEDIA_ABORTED";
          title = "Playback Aborted";
          detail = "Media loading was interrupted before completion.";
          break;
        case MediaError.MEDIA_ERR_NETWORK:
          code = "MEDIA_IO_ERROR";
          title = "File Stream Interrupted";
          detail =
            "Could not read media bytes from disk. Verify the file was not moved or disconnected.";
          break;
        case MediaError.MEDIA_ERR_DECODE:
          code = "MEDIA_ERR_DECODE";
          title = "Media Decode Failure";
          detail = `Hardware or WebView decoder failed to decode '${
            currentMedia?.videoCodec ?? "video stream"
          }'. H.264 + AAC is recommended for cross-platform compatibility.`;
          break;
        case MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED:
          code = "UNSUPPORTED_CODEC";
          title = "Unsupported Video/Audio Codec";
          detail = `This container or codec (${
            [currentMedia?.videoCodec, currentMedia?.audioCodec]
              .filter(Boolean)
              .join(" / ") ||
            currentMedia?.extension?.toUpperCase() ||
            "Unknown"
          }) is not supported by the current OS WebView.`;
          break;
      }
    }

    setIsPlaying(false);
    setMediaError({
      code,
      title,
      detail,
      path: currentMedia?.path,
    });
  }, [currentMedia]);

  const clearMediaError = useCallback(() => setMediaError(null), []);

  const togglePlayPause = useCallback(() => {
    const v = videoRef.current;
    if (!v || !currentMedia) return;
    if (v.paused) {
      v.play().catch((e) => {
        pushToast("error", "Playback Failed", String(e));
      });
    } else {
      v.pause();
    }
  }, [currentMedia, pushToast]);

  const seekTo = useCallback(
    (timeSec: number) => {
      const v = videoRef.current;
      if (!v || !currentMedia) return;
      const maxDur = Number.isFinite(v.duration) ? v.duration : duration;
      const clamped = Math.max(0, Math.min(maxDur || 0, timeSec));
      try {
        v.currentTime = clamped;
        setCurrentTime(clamped);
      } catch {
        pushToast("warning", "Seek Failed", "Unable to seek to requested timestamp.");
      }
    },
    [currentMedia, duration, pushToast]
  );

  const seekRelative = useCallback(
    (deltaSec: number) => {
      const v = videoRef.current;
      if (!v) return;
      seekTo(v.currentTime + deltaSec);
    },
    [seekTo]
  );

  const stepFrame = useCallback(
    (direction: 1 | -1) => {
      const v = videoRef.current;
      if (!v || !currentMedia) return;
      if (!v.paused) {
        v.pause();
      }
      const effectiveFps =
        currentMedia.fps && currentMedia.fps > 1
          ? currentMedia.fps
          : settings.playback.frameStepFpsFallback || 30;
      const frameDelta = 1 / effectiveFps;
      seekTo(v.currentTime + direction * frameDelta);
    },
    [currentMedia, seekTo, settings.playback.frameStepFpsFallback]
  );

  const changeVolume = useCallback((nextVol: number) => {
    const clamped = Math.max(0, Math.min(1, nextVol));
    setVolume(clamped);
    if (clamped > 0) setMuted(false);
    if (videoRef.current) {
      videoRef.current.volume = clamped;
      if (clamped > 0) videoRef.current.muted = false;
    }
    setSettings((prev) => ({
      ...prev,
      playback: { ...prev.playback, defaultVolume: clamped, muted: false },
    }));
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      if (videoRef.current) {
        videoRef.current.muted = next;
      }
      setSettings((s) => ({
        ...s,
        playback: { ...s.playback, muted: next },
      }));
      return next;
    });
  }, []);

  const changePlaybackRate = useCallback((rate: number) => {
    const clamped = Math.max(0.25, Math.min(2.0, rate));
    setPlaybackRate(clamped);
    if (videoRef.current) {
      videoRef.current.playbackRate = clamped;
    }
    setSettings((s) => ({
      ...s,
      playback: { ...s.playback, defaultSpeed: clamped },
    }));
  }, []);

  const enqueueSmartNext = useCallback(
    (entry: QueueEntry) => {
      setQueue((prev) => {
        if (prev.length === 0) {
          openAndPlayFile(entry.path, [entry], 0);
          return [entry];
        }
        const insertAt = Math.min(prev.length, queueIndex + 1);
        const copy = [...prev];
        copy.splice(insertAt, 0, entry);
        return copy;
      });
      pushToast("info", "Queued Next", `"${entry.name}" will play next.`);
    },
    [openAndPlayFile, pushToast, queueIndex]
  );

  const closeCurrentMedia = useCallback(() => {
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.removeAttribute("src");
      videoRef.current.load();
    }
    setCurrentMedia(null);
    setIsPlaying(false);
    setIsMiniPlayer(false);
    setResumePrompt(null);
  }, []);

  // A–B Loop controls with validation
  const setPointA = useCallback(
    (time?: number) => {
      if (!currentMedia) return;
      const t = time ?? videoRef.current?.currentTime ?? currentTime;
      if (loopB !== null && t >= loopB - 0.1) {
        setLoopB(null);
        pushToast("info", "Loop Point A Updated", "Cleared Point B because A was set after B.");
      }
      setLoopA(t);
    },
    [currentMedia, currentTime, loopB, pushToast]
  );

  const setPointB = useCallback(
    (time?: number) => {
      if (!currentMedia) return;
      const t = time ?? videoRef.current?.currentTime ?? currentTime;
      if (loopA === null) {
        setLoopA(0);
        setLoopB(Math.max(0.2, t));
        return;
      }
      if (t <= loopA + 0.1) {
        pushToast(
          "warning",
          "Invalid Loop Range",
          "Point B must be set after Point A."
        );
        return;
      }
      setLoopB(t);
    },
    [currentMedia, currentTime, loopA, pushToast]
  );

  const clearLoop = useCallback(() => {
    setLoopA(null);
    setLoopB(null);
  }, []);

  // Subtitles
  const loadSubtitleFromPath = useCallback(
    async (path: string) => {
      try {
        const raw = await loadSubtitleText(path);
        const ext = path.toLowerCase().endsWith(".vtt") ? "vtt" : "srt";
        const parsed = parseSubtitleContent(raw, ext);
        if (parsed.cues.length === 0) {
          pushToast(
            "warning",
            "Empty or Invalid Subtitle",
            "No valid subtitle timestamps were found in the selected file."
          );
          return;
        }
        setSubtitleTrack({
          fileName: getFileBaseName(path),
          path,
          format: parsed.format,
          cues: parsed.cues,
        });
        setSettings((prev) => ({
          ...prev,
          subtitles: { ...prev.subtitles, enabled: true },
        }));
        pushToast(
          "success",
          "Subtitle Loaded",
          `Loaded ${parsed.cues.length} cues from ${getFileBaseName(path)}`
        );
      } catch (err) {
        const msg = extractErrorMessage(err).message;
        pushToast("error", "Subtitle Error", msg);
      }
    },
    [pushToast]
  );

  const promptLoadSubtitle = useCallback(async () => {
    const path = await pickSubtitleFile();
    if (path) {
      await loadSubtitleFromPath(path);
    }
  }, [loadSubtitleFromPath]);

  const clearSubtitleTrack = useCallback(() => {
    setSubtitleTrack(null);
  }, []);

  // Favorites & History
  const toggleFavorite = useCallback(
    (filePath: string, fileName?: string) => {
      const key = normalizePathKey(filePath);
      setHistory((prev) => {
        const existing = prev[key];
        const nextFav = !(existing?.favorite ?? false);
        const updated: HistoryStore = {
          ...prev,
          [key]: existing
            ? { ...existing, favorite: nextFav }
            : {
                path: filePath,
                name: fileName ?? getFileBaseName(filePath),
                lastPositionSec: 0,
                durationSec: 0,
                progressPct: 0,
                completed: false,
                lastPlayedAt: new Date().toISOString(),
                favorite: nextFav,
                playCount: 0,
              },
        };
        latestHistoryRef.current = updated;
        flushHistoryNow(updated);
        return updated;
      });
    },
    [flushHistoryNow]
  );

  const clearWatchHistory = useCallback(async () => {
    await resetJsonStore("history");
    await resetJsonStore("recent");
    setHistory({});
    latestHistoryRef.current = {};
    setRecent({ videos: [], folders: [] });
    pushToast("success", "History Cleared", "Watch history and recent items removed.");
  }, [pushToast]);

  // Playlists CRUD
  const createPlaylist = useCallback(
    (name: string, description?: string): Playlist => {
      const now = new Date().toISOString();
      const created: Playlist = {
        id: generateId("pl"),
        name: name.trim() || "Untitled Playlist",
        description: description?.trim(),
        createdAt: now,
        updatedAt: now,
        items: [],
      };
      setPlaylists((prev) => [created, ...prev]);
      pushToast("success", "Playlist Created", `Created "${created.name}".`);
      return created;
    },
    [pushToast]
  );

  const renamePlaylist = useCallback((id: string, name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setPlaylists((prev) =>
      prev.map((pl) =>
        pl.id === id ? { ...pl, name: clean, updatedAt: new Date().toISOString() } : pl
      )
    );
  }, []);

  const deletePlaylist = useCallback(
    (id: string) => {
      setPlaylists((prev) => prev.filter((pl) => pl.id !== id));
      pushToast("info", "Playlist Deleted");
    },
    [pushToast]
  );

  const addVideosToPlaylist = useCallback(
    (
      playlistId: string,
      items: Array<{ path: string; name: string; sizeBytes?: number; durationSec?: number }>
    ) => {
      if (items.length === 0) return;
      const now = new Date().toISOString();
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          const appended: PlaylistItem[] = items.map((it) => ({
            id: generateId("pli"),
            path: it.path,
            name: it.name,
            sizeBytes: it.sizeBytes,
            durationSec: it.durationSec,
            addedAt: now,
          }));
          return {
            ...pl,
            updatedAt: now,
            items: [...pl.items, ...appended],
          };
        })
      );
      pushToast(
        "success",
        "Added to Playlist",
        `Added ${items.length} video${items.length > 1 ? "s" : ""}.`
      );
    },
    [pushToast]
  );

  const removePlaylistItem = useCallback((playlistId: string, itemId: string) => {
    setPlaylists((prev) =>
      prev.map((pl) =>
        pl.id === playlistId
          ? {
              ...pl,
              updatedAt: new Date().toISOString(),
              items: pl.items.filter((i) => i.id !== itemId),
            }
          : pl
      )
    );
  }, []);

  const reorderPlaylistItems = useCallback(
    (playlistId: string, fromIdx: number, toIdx: number) => {
      if (fromIdx === toIdx) return;
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          if (
            fromIdx < 0 ||
            toIdx < 0 ||
            fromIdx >= pl.items.length ||
            toIdx >= pl.items.length
          ) {
            return pl;
          }
          const nextItems = [...pl.items];
          const [moved] = nextItems.splice(fromIdx, 1);
          nextItems.splice(toIdx, 0, moved);
          return {
            ...pl,
            updatedAt: new Date().toISOString(),
            items: nextItems,
          };
        })
      );
    },
    []
  );

  const playPlaylist = useCallback(
    (playlistId: string, startIndex = 0, shuffleOverride?: boolean) => {
      const target = playlists.find((p) => p.id === playlistId);
      if (!target || target.items.length === 0) {
        pushToast("warning", "Empty Playlist", "Add videos to this playlist first.");
        return;
      }

      if (shuffleOverride !== undefined) {
        setSettings((s) => ({
          ...s,
          playback: { ...s.playback, shuffle: shuffleOverride },
        }));
      }

      const entries: QueueEntry[] = target.items.map((i) => ({
        path: i.path,
        name: i.name,
        durationSec: i.durationSec,
      }));
      const firstIdx = shuffleOverride
        ? Math.floor(Math.random() * entries.length)
        : Math.max(0, Math.min(entries.length - 1, startIndex));

      setActivePage("now-playing");
      setIsMiniPlayer(false);
      openAndPlayFile(entries[firstIdx].path, entries, firstIdx);
    },
    [openAndPlayFile, playlists, pushToast]
  );

  // Gameplay Markers
  const currentVideoKey = currentMedia ? normalizePathKey(currentMedia.path) : "";

  const currentVideoMarkers = useMemo(() => {
    if (!currentVideoKey) return [];
    const list = markersByVideo[currentVideoKey] ?? [];
    return [...list].sort((a, b) => a.timestampSec - b.timestampSec);
  }, [currentVideoKey, markersByVideo]);

  const addMarker = useCallback(
    (input: {
      timestampSec: number;
      category: MarkerCategory;
      customLabel?: string;
      note?: string;
    }): GameplayMarker | null => {
      if (!currentMedia) return null;
      const key = normalizePathKey(currentMedia.path);
      const now = new Date().toISOString();
      const marker: GameplayMarker = {
        id: generateId("mk"),
        videoPath: currentMedia.path,
        timestampSec: Math.max(0, input.timestampSec),
        category: input.category,
        customLabel: input.customLabel?.trim() || undefined,
        note: input.note?.trim() || undefined,
        createdAt: now,
        updatedAt: now,
      };
      setMarkersByVideo((prev) => ({
        ...prev,
        [key]: [...(prev[key] ?? []), marker].sort(
          (a, b) => a.timestampSec - b.timestampSec
        ),
      }));
      pushToast("success", `${marker.category} Marker Saved`);
      return marker;
    },
    [currentMedia, pushToast]
  );

  const updateMarker = useCallback(
    (
      markerId: string,
      patch: Partial<
        Pick<GameplayMarker, "category" | "customLabel" | "note" | "timestampSec">
      >
    ) => {
      if (!currentVideoKey) return;
      const now = new Date().toISOString();
      setMarkersByVideo((prev) => ({
        ...prev,
        [currentVideoKey]: (prev[currentVideoKey] ?? [])
          .map((m) => (m.id === markerId ? { ...m, ...patch, updatedAt: now } : m))
          .sort((a, b) => a.timestampSec - b.timestampSec),
      }));
    },
    [currentVideoKey]
  );

  const deleteMarker = useCallback(
    (markerId: string) => {
      if (!currentVideoKey) return;
      setMarkersByVideo((prev) => ({
        ...prev,
        [currentVideoKey]: (prev[currentVideoKey] ?? []).filter((m) => m.id !== markerId),
      }));
    },
    [currentVideoKey]
  );

  const replaceMarkersForCurrentVideo = useCallback(
    (markers: GameplayMarker[]) => {
      if (!currentVideoKey || !currentMedia) return;
      setMarkersByVideo((prev) => ({
        ...prev,
        [currentVideoKey]: markers
          .map((m) => ({ ...m, videoPath: currentMedia.path }))
          .sort((a, b) => a.timestampSec - b.timestampSec),
      }));
    },
    [currentMedia, currentVideoKey]
  );

  const jumpToAdjacentMarker = useCallback(
    (direction: 1 | -1) => {
      if (currentVideoMarkers.length === 0) return;
      const nowT = videoRef.current?.currentTime ?? currentTime;
      if (direction === 1) {
        const next = currentVideoMarkers.find((m) => m.timestampSec > nowT + 0.35);
        seekTo((next ?? currentVideoMarkers[0]).timestampSec);
      } else {
        const prevList = currentVideoMarkers.filter((m) => m.timestampSec < nowT - 0.5);
        const target =
          prevList.length > 0
            ? prevList[prevList.length - 1]
            : currentVideoMarkers[currentVideoMarkers.length - 1];
        seekTo(target.timestampSec);
      }
    },
    [currentTime, currentVideoMarkers, seekTo]
  );

  // Timestamp Notes
  const currentVideoNotes = useMemo(() => {
    if (!currentVideoKey) return [];
    return [...(notesByVideo[currentVideoKey] ?? [])].sort(
      (a, b) => a.timestampSec - b.timestampSec
    );
  }, [currentVideoKey, notesByVideo]);

  const addTimestampNote = useCallback(
    (
      text: string,
      timestampSec?: number,
      endTimestampSec?: number | null
    ): TimestampNote | null => {
      if (!currentMedia || !text.trim()) return null;
      const key = normalizePathKey(currentMedia.path);
      const note: TimestampNote = {
        id: generateId("note"),
        videoPath: currentMedia.path,
        timestampSec: Math.max(
          0,
          timestampSec ?? videoRef.current?.currentTime ?? currentTime
        ),
        endTimestampSec: endTimestampSec ?? null,
        text: text.trim(),
        createdAt: new Date().toISOString(),
      };
      setNotesByVideo((prev) => ({
        ...prev,
        [key]: [...(prev[key] ?? []), note].sort(
          (a, b) => a.timestampSec - b.timestampSec
        ),
      }));
      pushToast("success", "Timestamp Note Saved");
      return note;
    },
    [currentMedia, currentTime, pushToast]
  );

  const deleteTimestampNote = useCallback(
    (noteId: string) => {
      if (!currentVideoKey) return;
      setNotesByVideo((prev) => ({
        ...prev,
        [currentVideoKey]: (prev[currentVideoKey] ?? []).filter((n) => n.id !== noteId),
      }));
    },
    [currentVideoKey]
  );

  const value: AppContextValue = {
    ready,
    activePage,
    setActivePage,
    settings,
    updateSettings,
    resetAllSettings,
    hardwareProfile,
    refreshHardwareProfile,
    videoRef,
    currentMedia,
    queue,
    queueIndex,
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
    clearMediaError,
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
    seekRelative,
    stepFrame,
    changeVolume,
    toggleMute,
    changePlaybackRate,
    playNext,
    playPrevious,
    enqueueSmartNext,
    closeCurrentMedia,
    subtitleTrack,
    promptLoadSubtitle,
    loadSubtitleFromPath,
    clearSubtitleTrack,
    activeBrowserFolder,
    setActiveBrowserFolder,
    history,
    recent,
    toggleFavorite,
    recordOpenedFolder,
    clearWatchHistory,
    playlists,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    addVideosToPlaylist,
    removePlaylistItem,
    reorderPlaylistItems,
    playPlaylist,
    markersByVideo,
    currentVideoMarkers,
    addMarker,
    updateMarker,
    deleteMarker,
    replaceMarkersForCurrentVideo,
    jumpToAdjacentMarker,
    notesByVideo,
    currentVideoNotes,
    addTimestampNote,
    deleteTimestampNote,
    onVideoLoadedMetadata,
    onVideoTimeUpdate,
    onVideoPlay,
    onVideoPause,
    onVideoEnded,
    onVideoError,
    toasts,
    pushToast,
    dismissToast,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside <AppProvider>");
  }
  return ctx;
}
