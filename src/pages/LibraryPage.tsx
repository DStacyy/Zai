import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  ArrowDownAZ,
  ArrowUpAZ,
  ArrowUpLeft,
  Clock,
  EyeOff,
  FileVideo,
  Folder,
  FolderOpen,
  Grid,
  Heart,
  List,
  ListMusic,
  MoreVertical,
  Pin,
  Play,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react";
import { SUPPORTED_EXTENSIONS } from "../constants/defaults";
import { QueueEntry, useApp } from "../context/AppContext";
import {
  extractErrorMessage,
  probeBatchMetadata,
  revealInFolder,
  scanDirectory,
} from "../services/tauriBridge";
import { requestVideoThumbnail } from "../services/thumbnailQueue";
import { SortField, SubfolderEntry, VideoFileEntry } from "../types/app";
import {
  formatBytes,
  formatDuration,
  formatRelativeDate,
  normalizePathKey,
} from "../utils/format";

type BrowserScope = "folder" | "recent" | "favorites";

interface ContextMenuState {
  anchorX: number;
  anchorY: number;
  triggerTop: number;
  triggerLeft: number;
  fromButton: boolean;
  file: VideoFileEntry;
}

export const LibraryPage: React.FC = () => {
  const {
    settings,
    updateSettings,
    activeBrowserFolder,
    setActiveBrowserFolder,
    promptOpenFolderAndBrowse,
    promptOpenFile,
    openAndPlayFile,
    enqueueSmartNext,
    setActivePage,
    setIsMiniPlayer,
    history,
    toggleFavorite,
    recordOpenedFolder,
    playlists,
    createPlaylist,
    addVideosToPlaylist,
    pushToast,
  } = useApp();

  const [scope, setScope] = useState<BrowserScope>("folder");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [scanMs, setScanMs] = useState<number | null>(null);
  const [parentPath, setParentPath] = useState<string | null>(null);
  const [subfolders, setSubfolders] = useState<SubfolderEntry[]>([]);
  const [rawFiles, setRawFiles] = useState<VideoFileEntry[]>([]);
  const [probedMap, setProbedMap] = useState<
    Record<string, { durationSec?: number; width?: number; height?: number }>
  >({});

  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  // Viewport virtualization state
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportSize, setViewportSize] = useState({ width: 960, height: 600 });

  const libCfg = settings.library;

  const loadFolder = useCallback(
    async (folderPath: string) => {
      setLoading(true);
      try {
        const res = await scanDirectory(
          folderPath,
          libCfg.includeSubfolders,
          libCfg.extensionFilter
        );
        setActiveBrowserFolder(res.currentPath);
        setParentPath(res.parentPath ?? null);
        setSubfolders(res.subfolders);
        setRawFiles(res.files);
        setScanMs(res.scanDurationMs);
        recordOpenedFolder(res.currentPath);
        if (scrollContainerRef.current) {
          scrollContainerRef.current.scrollTop = 0;
          setScrollTop(0);
        }
      } catch (err) {
        pushToast("error", "Cannot Scan Folder", extractErrorMessage(err).message);
      } finally {
        setLoading(false);
      }
    },
    [
      libCfg.extensionFilter,
      libCfg.includeSubfolders,
      pushToast,
      recordOpenedFolder,
      setActiveBrowserFolder,
    ]
  );

  useEffect(() => {
    if (scope === "folder" && activeBrowserFolder) {
      loadFolder(activeBrowserFolder);
    }
  }, [activeBrowserFolder, loadFolder, scope]);

  // Observe scroll container dimensions for responsive virtual grid
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const updateSize = () => {
      setViewportSize({
        width: el.clientWidth || 960,
        height: el.clientHeight || 600,
      });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Dismiss context menu on outside pointerdown, Escape, or window resize
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [menuCoords, setMenuCoords] = useState<{ left: number; top: number }>({
    left: 0,
    top: 0,
  });

  useLayoutEffect(() => {
    if (!contextMenu || !menuRef.current) return;
    const el = menuRef.current;
    const menuW = el.offsetWidth || 200;
    const menuH = el.offsetHeight || 220;
    const margin = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let nextLeft: number;
    let nextTop: number;

    if (contextMenu.fromButton) {
      // Align right edge of popup with right edge of the 3-dots button
      nextLeft = contextMenu.anchorX - menuW;
      if (nextLeft < margin) {
        nextLeft = Math.max(margin, contextMenu.triggerLeft);
      }
      if (nextLeft + menuW > vw - margin) {
        nextLeft = Math.max(margin, vw - menuW - margin);
      }

      nextTop = contextMenu.anchorY;
      if (nextTop + menuH > vh - margin) {
        nextTop = Math.max(margin, contextMenu.triggerTop - menuH - 4);
      }
    } else {
      nextLeft = contextMenu.anchorX;
      if (nextLeft + menuW > vw - margin) {
        nextLeft = Math.max(margin, contextMenu.anchorX - menuW);
      }
      nextTop = contextMenu.anchorY;
      if (nextTop + menuH > vh - margin) {
        nextTop = Math.max(margin, contextMenu.anchorY - menuH);
      }
    }

    setMenuCoords({
      left: Math.round(nextLeft),
      top: Math.round(nextTop),
    });
  }, [contextMenu]);

  useEffect(() => {
    if (!contextMenu) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && menuRef.current.contains(e.target as Node)) {
        return;
      }
      setContextMenu(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setContextMenu(null);
    };
    const handleResize = () => setContextMenu(null);

    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
    };
  }, [contextMenu]);

  const hiddenSet = useMemo(
    () => new Set(libCfg.hiddenPaths.map(normalizePathKey)),
    [libCfg.hiddenPaths]
  );

  // Build active dataset based on Folder / Recent / Favorites scope
  const activeDataset: VideoFileEntry[] = useMemo(() => {
    if (scope === "folder") {
      return rawFiles;
    }

    const histEntries = Object.values(history);
    const filteredHist =
      scope === "favorites"
        ? histEntries.filter((h) => h.favorite)
        : histEntries
            .filter((h) => h.playCount > 0)
            .sort((a, b) => b.lastPlayedAt.localeCompare(a.lastPlayedAt));

    return filteredHist.map((h) => {
      const ext = h.name.includes(".")
        ? h.name.split(".").pop()!.toLowerCase()
        : "mp4";
      const slashIdx = Math.max(h.path.lastIndexOf("/"), h.path.lastIndexOf("\\"));
      return {
        name: h.name,
        path: h.path,
        parentDir: slashIdx > 0 ? h.path.slice(0, slashIdx) : "",
        extension: ext,
        sizeBytes: h.sizeBytes ?? 0,
        modifiedMs: new Date(h.lastPlayedAt).getTime(),
        createdMs: new Date(h.lastPlayedAt).getTime(),
        durationSec: h.durationSec || undefined,
      };
    });
  }, [history, rawFiles, scope]);

  const visibleFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const extFilter = libCfg.extensionFilter;

    const filtered = activeDataset.filter((file) => {
      if (hiddenSet.has(normalizePathKey(file.path))) return false;
      if (extFilter.length > 0 && !extFilter.includes(file.extension.toLowerCase())) {
        return false;
      }
      if (q && !file.name.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    const dirMult = libCfg.sortOrder === "asc" ? 1 : -1;
    filtered.sort((a, b) => {
      switch (libCfg.sortBy) {
        case "size":
          return (a.sizeBytes - b.sizeBytes) * dirMult;
        case "modified":
          return ((a.modifiedMs ?? 0) - (b.modifiedMs ?? 0)) * dirMult;
        case "added":
          return ((a.createdMs ?? a.modifiedMs ?? 0) - (b.createdMs ?? b.modifiedMs ?? 0)) * dirMult;
        case "name":
        default:
          return (
            a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }) *
            dirMult
          );
      }
    });

    return filtered;
  }, [
    activeDataset,
    hiddenSet,
    libCfg.extensionFilter,
    libCfg.sortBy,
    libCfg.sortOrder,
    searchQuery,
  ]);

  // Grid / List Virtualization Geometry
  const isGrid = libCfg.viewMode === "grid";
  const minCardWidth =
    settings.appearance.thumbnailSize === "small"
      ? 190
      : settings.appearance.thumbnailSize === "large"
      ? 290
      : 236;

  const gridGap =
    settings.appearance.gridDensity === "compact"
      ? 10
      : settings.appearance.gridDensity === "spacious"
      ? 18
      : 14;

  const usableWidth = Math.max(320, viewportSize.width - 36);
  const columnCount = isGrid
    ? Math.max(1, Math.floor((usableWidth + gridGap) / (minCardWidth + gridGap)))
    : 1;

  const cardWidth = isGrid
    ? Math.floor((usableWidth - gridGap * (columnCount - 1)) / columnCount)
    : usableWidth;

  const rowHeight = isGrid ? Math.round(cardWidth * 0.5625) + 74 + gridGap : 62;
  const totalRows = Math.ceil(visibleFiles.length / columnCount);
  const totalHeight = totalRows * rowHeight;

  // Compute subfolder header height offset inside scroll container
  const showSubfolders =
    scope === "folder" && !libCfg.includeSubfolders && subfolders.length > 0 && !searchQuery;

  const startRow = Math.max(0, Math.floor(scrollTop / rowHeight) - 2);
  const endRow = Math.min(
    totalRows,
    Math.ceil((scrollTop + viewportSize.height) / rowHeight) + 3
  );

  const renderedSlice = useMemo(() => {
    const startIdx = startRow * columnCount;
    const endIdx = Math.min(visibleFiles.length, endRow * columnCount);
    return {
      startIdx,
      items: visibleFiles.slice(startIdx, endIdx),
    };
  }, [columnCount, endRow, startRow, visibleFiles]);

  // Probe MP4 header durations in lightweight batches ONLY for currently visible items
  useEffect(() => {
    const missingPaths = renderedSlice.items
      .filter((f) => {
        const k = normalizePathKey(f.path);
        return !f.durationSec && !probedMap[k] && ["mp4", "m4v", "mov"].includes(f.extension);
      })
      .map((f) => f.path);

    if (missingPaths.length === 0) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      probeBatchMetadata(missingPaths.slice(0, 24)).then((infos) => {
        if (cancelled || infos.length === 0) return;
        setProbedMap((prev) => {
          const next = { ...prev };
          for (const info of infos) {
            next[normalizePathKey(info.path)] = {
              durationSec: info.durationSec ?? undefined,
              width: info.width ?? undefined,
              height: info.height ?? undefined,
            };
          }
          return next;
        });
      });
    }, 120);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [probedMap, renderedSlice.items]);

  const handlePlayFromBrowser = useCallback(
    (file: VideoFileEntry) => {
      // Build queue from visible files (capped around target if huge folder)
      const idx = visibleFiles.findIndex(
        (f) => normalizePathKey(f.path) === normalizePathKey(file.path)
      );
      const sliceStart = Math.max(0, idx - 100);
      const sliceEnd = Math.min(visibleFiles.length, sliceStart + 300);
      const queueSlice: QueueEntry[] = visibleFiles
        .slice(sliceStart, sliceEnd)
        .map((f) => ({
          path: f.path,
          name: f.name,
          durationSec:
            f.durationSec ?? probedMap[normalizePathKey(f.path)]?.durationSec,
        }));
      const adjustedIdx = Math.max(0, idx - sliceStart);

      setActivePage("now-playing");
      setIsMiniPlayer(false);
      openAndPlayFile(file.path, queueSlice, adjustedIdx);
    },
    [openAndPlayFile, probedMap, setActivePage, setIsMiniPlayer, visibleFiles]
  );

  const isCurrentFolderPinned = useMemo(() => {
    if (!activeBrowserFolder) return false;
    const target = normalizePathKey(activeBrowserFolder);
    return libCfg.pinnedFolders.some((p) => normalizePathKey(p) === target);
  }, [activeBrowserFolder, libCfg.pinnedFolders]);

  const togglePinCurrentFolder = () => {
    if (!activeBrowserFolder) return;
    const targetKey = normalizePathKey(activeBrowserFolder);
    updateSettings((prev) => {
      const exists = prev.library.pinnedFolders.some(
        (p) => normalizePathKey(p) === targetKey
      );
      return {
        ...prev,
        library: {
          ...prev.library,
          pinnedFolders: exists
            ? prev.library.pinnedFolders.filter(
                (p) => normalizePathKey(p) !== targetKey
              )
            : [activeBrowserFolder, ...prev.library.pinnedFolders],
        },
      };
    });
  };

  const hideFileFromView = (filePath: string) => {
    updateSettings((prev) => ({
      ...prev,
      library: {
        ...prev.library,
        hiddenPaths: [...prev.library.hiddenPaths, filePath],
      },
    }));
    pushToast(
      "info",
      "Hidden from View",
      "Original video file on disk was NOT deleted. You can restore hidden items in Settings → Library."
    );
  };

  return (
    <div className="page-view">
      {/* Top Toolbar */}
      <div className="page-header" style={{ flexWrap: "wrap", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0, flex: 1 }}>
          {/* Scope Tabs */}
          <div
            style={{
              display: "inline-flex",
              padding: 3,
              borderRadius: "var(--radius-sm)",
              background: "var(--input-bg)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            {(
              [
                { id: "folder", label: "Folder Browser", icon: <Folder size={13} /> },
                { id: "recent", label: "Recently Played", icon: <Clock size={13} /> },
                { id: "favorites", label: "Favorites", icon: <Heart size={13} /> },
              ] as Array<{ id: BrowserScope; label: string; icon: React.ReactNode }>
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setScope(t.id)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "5px 10px",
                  borderRadius: 6,
                  border: "none",
                  background:
                    scope === t.id ? "rgba(var(--accent-rgb), 0.22)" : "transparent",
                  color: scope === t.id ? "var(--text-primary)" : "var(--text-secondary)",
                  fontSize: 12.5,
                  fontWeight: scope === t.id ? 600 : 500,
                  cursor: "pointer",
                }}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          {scope === "folder" && (
            <>
              <button
                type="button"
                className="btn btn-primary"
                onClick={promptOpenFolderAndBrowse}
              >
                <FolderOpen size={14} />
                <span>Open Folder</span>
              </button>
              <button type="button" className="btn" onClick={promptOpenFile}>
                <Plus size={14} />
                <span>Open File</span>
              </button>
            </>
          )}
        </div>

        {/* Search, Filter, Sort & View Mode */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <div style={{ position: "relative" }}>
            <Search
              size={14}
              style={{
                position: "absolute",
                left: 10,
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--text-muted)",
              }}
            />
            <input
              className="input-field"
              style={{ paddingLeft: 30, width: 200 }}
              placeholder="Search videos..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <select
            className="select-field"
            value={libCfg.extensionFilter[0] ?? "all"}
            onChange={(e) => {
              const val = e.target.value;
              updateSettings((prev) => ({
                ...prev,
                library: {
                  ...prev.library,
                  extensionFilter: val === "all" ? [] : [val],
                },
              }));
            }}
            title="Filter by Extension"
          >
            <option value="all">All Video Formats</option>
            {SUPPORTED_EXTENSIONS.map((ext) => (
              <option key={ext} value={ext}>
                .{ext.toUpperCase()}
              </option>
            ))}
          </select>

          <select
            className="select-field"
            value={libCfg.sortBy}
            onChange={(e) =>
              updateSettings((prev) => ({
                ...prev,
                library: { ...prev.library, sortBy: e.target.value as SortField },
              }))
            }
            title="Sort Videos By"
          >
            <option value="name">Sort: Name</option>
            <option value="modified">Sort: Date Modified</option>
            <option value="size">Sort: File Size</option>
            <option value="added">Sort: Date Added</option>
          </select>

          <button
            type="button"
            className="icon-btn"
            onClick={() =>
              updateSettings((prev) => ({
                ...prev,
                library: {
                  ...prev.library,
                  sortOrder: prev.library.sortOrder === "asc" ? "desc" : "asc",
                },
              }))
            }
            title={`Order: ${libCfg.sortOrder.toUpperCase()}`}
          >
            {libCfg.sortOrder === "asc" ? <ArrowDownAZ size={16} /> : <ArrowUpAZ size={16} />}
          </button>

          <button
            type="button"
            className={`icon-btn ${isGrid ? "active" : ""}`}
            onClick={() =>
              updateSettings((prev) => ({
                ...prev,
                library: { ...prev.library, viewMode: "grid" },
              }))
            }
            title="Grid View"
          >
            <Grid size={16} />
          </button>
          <button
            type="button"
            className={`icon-btn ${!isGrid ? "active" : ""}`}
            onClick={() =>
              updateSettings((prev) => ({
                ...prev,
                library: { ...prev.library, viewMode: "list" },
              }))
            }
            title="List View"
          >
            <List size={16} />
          </button>
        </div>
      </div>

      {/* Folder Path Bar */}
      {scope === "folder" && activeBrowserFolder && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            padding: "8px 20px",
            borderBottom: "1px solid var(--border-subtle)",
            background: "rgba(var(--accent-rgb), 0.04)",
            fontSize: 12.5,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            <button
              type="button"
              className="icon-btn"
              style={{ width: 28, height: 28 }}
              disabled={!parentPath}
              onClick={() => parentPath && loadFolder(parentPath)}
              title="Up to Parent Folder"
            >
              <ArrowUpLeft size={15} />
            </button>
            <span
              style={{
                fontFamily: "var(--font-mono)",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
              title={activeBrowserFolder}
            >
              {activeBrowserFolder}
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: 5,
                fontSize: 12,
                color: "var(--text-secondary)",
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={libCfg.includeSubfolders}
                onChange={(e) =>
                  updateSettings((prev) => ({
                    ...prev,
                    library: {
                      ...prev.library,
                      includeSubfolders: e.target.checked,
                    },
                  }))
                }
              />
              <span>Include Subfolders</span>
            </label>

            <button
              type="button"
              className={`icon-btn ${isCurrentFolderPinned ? "active" : ""}`}
              style={{ width: 28, height: 28 }}
              onClick={togglePinCurrentFolder}
              title={isCurrentFolderPinned ? "Unpin Folder" : "Pin to Quick Access"}
            >
              <Pin size={14} />
            </button>
            <button
              type="button"
              className="icon-btn"
              style={{ width: 28, height: 28 }}
              onClick={() => loadFolder(activeBrowserFolder)}
              title="Refresh Folder"
            >
              <RefreshCw size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Virtualized Content Area */}
      <div
        ref={scrollContainerRef}
        onScroll={(e) => {
          setScrollTop(e.currentTarget.scrollTop);
          if (contextMenu) setContextMenu(null);
        }}
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "14px 18px 24px",
          position: "relative",
        }}
      >
        {scope === "folder" && !activeBrowserFolder ? (
          <div
            style={{
              height: "100%",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 12,
              textAlign: "center",
            }}
          >
            <FolderOpen size={42} color="var(--accent)" />
            <h3 style={{ margin: 0, fontSize: 18 }}>No Folder Selected</h3>
            <p style={{ margin: 0, maxWidth: 420, fontSize: 13.5, color: "var(--text-secondary)" }}>
              Browse any folder directly from disk without importing or copying your videos into a
              database.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={promptOpenFolderAndBrowse}
            >
              <FolderOpen size={15} />
              <span>Choose Video Folder</span>
            </button>
          </div>
        ) : (
          <>
            {/* Subfolders Strip */}
            {showSubfolders && (
              <div style={{ marginBottom: 16 }}>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                    color: "var(--text-muted)",
                    marginBottom: 8,
                  }}
                >
                  Subfolders ({subfolders.length})
                </div>
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 8,
                  }}
                >
                  {subfolders.slice(0, 40).map((sf) => (
                    <button
                      key={sf.path}
                      type="button"
                      className="btn"
                      style={{ padding: "6px 11px", fontSize: 12.5 }}
                      onClick={() => loadFolder(sf.path)}
                    >
                      <Folder size={14} color="var(--accent)" />
                      <span>{sf.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {loading ? (
              <div
                style={{
                  padding: 40,
                  textAlign: "center",
                  color: "var(--text-secondary)",
                  fontSize: 13.5,
                }}
              >
                Scanning directory...
              </div>
            ) : visibleFiles.length === 0 ? (
              <div
                style={{
                  padding: 48,
                  textAlign: "center",
                  color: "var(--text-muted)",
                  fontSize: 13.5,
                }}
              >
                {searchQuery
                  ? `No videos matching "${searchQuery}".`
                  : scope === "favorites"
                  ? "No favorite videos marked yet."
                  : scope === "recent"
                  ? "No recently played videos yet."
                  : "No supported video files found in this folder."}
              </div>
            ) : (
              <div
                style={{
                  position: "relative",
                  width: "100%",
                  height: totalHeight,
                }}
              >
                {renderedSlice.items.map((file, localIdx) => {
                  const globalIdx = renderedSlice.startIdx + localIdx;
                  const row = Math.floor(globalIdx / columnCount);
                  const col = globalIdx % columnCount;
                  const top = row * rowHeight;
                  const left = isGrid ? col * (cardWidth + gridGap) : 0;

                  const key = normalizePathKey(file.path);
                  const hist = history[key];
                  const probed = probedMap[key];
                  const effectiveDuration =
                    file.durationSec ?? probed?.durationSec ?? hist?.durationSec;

                  return (
                    <VideoBrowserCard
                      key={file.path}
                      file={file}
                      isGrid={isGrid}
                      top={top}
                      left={left}
                      width={cardWidth}
                      height={rowHeight - (isGrid ? gridGap : 6)}
                      durationSec={effectiveDuration}
                      progressPct={hist?.progressPct ?? 0}
                      favorite={hist?.favorite ?? false}
                      enableThumbCache={libCfg.enableThumbnailCache}
                      onPlay={() => handlePlayFromBrowser(file)}
                      onToggleFavorite={() => toggleFavorite(file.path, file.name)}
                      onOpenActionButton={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const rect = e.currentTarget.getBoundingClientRect();
                        setContextMenu((prev) =>
                          prev &&
                          prev.fromButton &&
                          normalizePathKey(prev.file.path) === normalizePathKey(file.path)
                            ? null
                            : {
                                anchorX: rect.right,
                                anchorY: rect.bottom + 4,
                                triggerTop: rect.top,
                                triggerLeft: rect.left,
                                fromButton: true,
                                file,
                              }
                        );
                      }}
                      onOpenContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setContextMenu({
                          anchorX: e.clientX,
                          anchorY: e.clientY,
                          triggerTop: e.clientY,
                          triggerLeft: e.clientX,
                          fromButton: false,
                          file,
                        });
                      }}
                    />
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* Footer Status Bar */}
      <div
        style={{
          padding: "8px 20px",
          borderTop: "1px solid var(--border-subtle)",
          display: "flex",
          justifyContent: "space-between",
          fontSize: 12,
          color: "var(--text-secondary)",
        }}
      >
        <span>
          {visibleFiles.length.toLocaleString()} item
          {visibleFiles.length === 1 ? "" : "s"}
          {scanMs !== null && scope === "folder" ? ` • scanned in ${scanMs} ms` : ""}
        </span>
        <span>
          Virtualized DOM ({renderedSlice.items.length} mounted)
        </span>
      </div>

      {/* Context Menu rendered in Portal to avoid backdrop-filter/transform fixed-offset bug */}
      {contextMenu &&
        createPortal(
          <div
            ref={menuRef}
            className="context-menu"
            style={{ left: menuCoords.left, top: menuCoords.top }}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="context-menu-item"
              onClick={() => {
                handlePlayFromBrowser(contextMenu.file);
                setContextMenu(null);
              }}
            >
              <Play size={14} />
              <span>Play Now</span>
            </button>
            <button
              type="button"
              className="context-menu-item"
              onClick={() => {
                enqueueSmartNext({
                  path: contextMenu.file.path,
                  name: contextMenu.file.name,
                  durationSec: contextMenu.file.durationSec ?? undefined,
                });
                setContextMenu(null);
              }}
            >
              <ListMusic size={14} />
              <span>Play Next in Queue</span>
            </button>
            <button
              type="button"
              className="context-menu-item"
              onClick={() => {
                toggleFavorite(contextMenu.file.path, contextMenu.file.name);
                setContextMenu(null);
              }}
            >
              <Heart size={14} />
              <span>Toggle Favorite</span>
            </button>

            <div className="context-menu-divider" />

            {playlists.slice(0, 4).map((pl) => (
              <button
                key={pl.id}
                type="button"
                className="context-menu-item"
                onClick={() => {
                  addVideosToPlaylist(pl.id, [
                    {
                      path: contextMenu.file.path,
                      name: contextMenu.file.name,
                      sizeBytes: contextMenu.file.sizeBytes,
                      durationSec:
                        contextMenu.file.durationSec ??
                        probedMap[normalizePathKey(contextMenu.file.path)]?.durationSec,
                    },
                  ]);
                  setContextMenu(null);
                }}
              >
                <Plus size={14} />
                <span>Add to "{pl.name}"</span>
              </button>
            ))}
            {playlists.length === 0 && (
              <button
                type="button"
                className="context-menu-item"
                onClick={() => {
                  const pl = createPlaylist("My Playlist");
                  addVideosToPlaylist(pl.id, [
                    {
                      path: contextMenu.file.path,
                      name: contextMenu.file.name,
                      sizeBytes: contextMenu.file.sizeBytes,
                    },
                  ]);
                  setContextMenu(null);
                }}
              >
                <Plus size={14} />
                <span>Add to New Playlist</span>
              </button>
            )}

            <div className="context-menu-divider" />

            <button
              type="button"
              className="context-menu-item"
              onClick={() => {
                revealInFolder(contextMenu.file.path).catch((err) =>
                  pushToast("error", "Cannot Open Folder", extractErrorMessage(err).message)
                );
                setContextMenu(null);
              }}
            >
              <FolderOpen size={14} />
              <span>Open in Folder</span>
            </button>
            <button
              type="button"
              className="context-menu-item"
              onClick={() => {
                hideFileFromView(contextMenu.file.path);
                setContextMenu(null);
              }}
            >
              <EyeOff size={14} />
              <span>Remove from View</span>
            </button>
          </div>,
          document.body
        )}
    </div>
  );
};

interface VideoBrowserCardProps {
  file: VideoFileEntry;
  isGrid: boolean;
  top: number;
  left: number;
  width: number;
  height: number;
  durationSec?: number | null;
  progressPct: number;
  favorite: boolean;
  enableThumbCache: boolean;
  onPlay: () => void;
  onToggleFavorite: () => void;
  onOpenActionButton: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onOpenContextMenu: (e: React.MouseEvent) => void;
}

const VideoBrowserCard: React.FC<VideoBrowserCardProps> = React.memo(
  ({
    file,
    isGrid,
    top,
    left,
    width,
    height,
    durationSec,
    progressPct,
    favorite,
    enableThumbCache,
    onPlay,
    onToggleFavorite,
    onOpenActionButton,
    onOpenContextMenu,
  }) => {
    const [thumbUrl, setThumbUrl] = useState<string | null>(null);
    const [fallbackDur, setFallbackDur] = useState<number | undefined>(undefined);

    useEffect(() => {
      let cancelled = false;
      const timer = window.setTimeout(() => {
        requestVideoThumbnail(
          file.path,
          file.sizeBytes,
          file.modifiedMs,
          enableThumbCache
        ).then((res) => {
          if (cancelled) return;
          if (res.thumbUrl) setThumbUrl(res.thumbUrl);
          if (res.durationSec) setFallbackDur(res.durationSec);
        });
      }, 90);
      return () => {
        cancelled = true;
        clearTimeout(timer);
      };
    }, [enableThumbCache, file.modifiedMs, file.path, file.sizeBytes]);

    const shownDuration = durationSec || fallbackDur;

    if (!isGrid) {
      return (
        <div
          onDoubleClick={onPlay}
          onContextMenu={onOpenContextMenu}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter") onPlay();
          }}
          className="surface-card"
          style={{
            position: "absolute",
            top,
            left,
            width,
            height,
            padding: "6px 12px",
            display: "flex",
            alignItems: "center",
            gap: 12,
            cursor: "pointer",
          }}
        >
          <div
            onClick={onPlay}
            style={{
              width: 76,
              height: 44,
              borderRadius: 6,
              overflow: "hidden",
              background: "#0b1020",
              flexShrink: 0,
              position: "relative",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {thumbUrl ? (
              <img
                src={thumbUrl}
                alt=""
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            ) : (
              <FileVideo size={18} color="var(--text-muted)" />
            )}
            {progressPct > 1 && (
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  bottom: 0,
                  height: 3,
                  background: "rgba(255,255,255,0.2)",
                }}
              >
                <div
                  style={{
                    width: `${Math.min(100, progressPct)}%`,
                    height: "100%",
                    background: "var(--accent)",
                  }}
                />
              </div>
            )}
          </div>

          <div onClick={onPlay} style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontSize: 13.5,
                fontWeight: 600,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {file.name}
            </div>
            <div style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
              {formatBytes(file.sizeBytes)} • {formatRelativeDate(file.modifiedMs)}
            </div>
          </div>

          {shownDuration ? (
            <span
              style={{
                fontSize: 12,
                fontFamily: "var(--font-mono)",
                color: "var(--text-secondary)",
              }}
            >
              {formatDuration(shownDuration)}
            </span>
          ) : null}

          <button
            type="button"
            className="icon-btn"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite();
            }}
            title="Favorite"
          >
            <Heart
              size={15}
              color={favorite ? "#f43f5e" : undefined}
              fill={favorite ? "#f43f5e" : "none"}
            />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={onOpenActionButton}
            title="Actions"
          >
            <MoreVertical size={15} />
          </button>
        </div>
      );
    }

    return (
      <div
        onDoubleClick={onPlay}
        onContextMenu={onOpenContextMenu}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter") onPlay();
        }}
        className="surface-card"
        style={{
          position: "absolute",
          top,
          left,
          width,
          height,
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          cursor: "pointer",
          transition: "transform var(--transition-fast), border-color var(--transition-fast)",
        }}
      >
        <div
          onClick={onPlay}
          style={{
            position: "relative",
            width: "100%",
            flex: 1,
            minHeight: 0,
            background: "linear-gradient(135deg, #0d1326, #161f3a)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
          }}
        >
          {thumbUrl ? (
            <img
              src={thumbUrl}
              alt=""
              loading="lazy"
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          ) : (
            <FileVideo size={28} color="rgba(148,163,184,0.45)" />
          )}

          {shownDuration ? (
            <span
              style={{
                position: "absolute",
                top: 8,
                right: 8,
                padding: "2px 7px",
                borderRadius: 6,
                background: "rgba(6, 9, 18, 0.82)",
                color: "#f8fafc",
                fontSize: 11,
                fontWeight: 600,
                fontFamily: "var(--font-mono)",
              }}
            >
              {formatDuration(shownDuration)}
            </span>
          ) : null}

          {favorite && (
            <span
              style={{
                position: "absolute",
                top: 8,
                left: 8,
                padding: 4,
                borderRadius: "50%",
                background: "rgba(6, 9, 18, 0.72)",
                display: "flex",
              }}
            >
              <Heart size={12} color="#f43f5e" fill="#f43f5e" />
            </span>
          )}

          {progressPct > 1 && (
            <div
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                bottom: 0,
                height: 3.5,
                background: "rgba(255,255,255,0.22)",
              }}
            >
              <div
                style={{
                  width: `${Math.min(100, progressPct)}%`,
                  height: "100%",
                  background: "var(--accent)",
                }}
              />
            </div>
          )}
        </div>

        <div
          style={{
            height: 66,
            padding: "9px 11px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 6,
          }}
        >
          <div onClick={onPlay} style={{ minWidth: 0, flex: 1 }}>
            <div
              title={file.name}
              style={{
                fontSize: 13,
                fontWeight: 600,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {file.name}
            </div>
            <div
              style={{
                fontSize: 11.5,
                color: "var(--text-secondary)",
                marginTop: 3,
              }}
            >
              {formatBytes(file.sizeBytes)} • .{file.extension.toUpperCase()}
            </div>
          </div>

          <button
            type="button"
            className="icon-btn"
            style={{ width: 28, height: 28, flexShrink: 0 }}
            onClick={onOpenActionButton}
            title="More options"
          >
            <MoreVertical size={15} />
          </button>
        </div>
      </div>
    );
  }
);
