import React from "react";
import {
  FileVideo,
  Folder,
  FolderOpen,
  Info,
  ListVideo,
  PanelLeftClose,
  PanelLeftOpen,
  PlayCircle,
  Plus,
  Settings,
} from "lucide-react";
import { useApp } from "../../context/AppContext";
import { PageId } from "../../types/app";
import { getFileBaseName, normalizePathKey } from "../../utils/format";
import { ZaiLogo } from "../common/ZaiLogo";

const NAV_ITEMS: Array<{ id: PageId; label: string; icon: React.ReactNode }> = [
  { id: "now-playing", label: "Now Playing", icon: <PlayCircle size={18} /> },
  { id: "library", label: "Library", icon: <FolderOpen size={18} /> },
  { id: "playlist", label: "Playlist", icon: <ListVideo size={18} /> },
  { id: "settings", label: "Settings", icon: <Settings size={18} /> },
  { id: "about", label: "About", icon: <Info size={18} /> },
];

export const Sidebar: React.FC = () => {
  const {
    activePage,
    setActivePage,
    settings,
    updateSettings,
    recent,
    openAndPlayFile,
    promptOpenFile,
    promptOpenFolderAndBrowse,
    setActiveBrowserFolder,
    setIsMiniPlayer,
  } = useApp();

  const compact = settings.appearance.sidebarCompact;

  const toggleCompact = () => {
    updateSettings((prev) => ({
      ...prev,
      appearance: {
        ...prev.appearance,
        sidebarCompact: !prev.appearance.sidebarCompact,
      },
    }));
  };

  const handleSelectNav = (page: PageId) => {
    setActivePage(page);
    if (page === "now-playing") {
      setIsMiniPlayer(false);
    }
  };

  // Combine pinned folders + recent folders without duplicates
  const quickFolders = React.useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ path: string; name: string; pinned: boolean }> = [];
    for (const p of settings.library.pinnedFolders) {
      const k = normalizePathKey(p);
      if (!seen.has(k)) {
        seen.add(k);
        list.push({ path: p, name: getFileBaseName(p), pinned: true });
      }
    }
    for (const f of recent.folders) {
      const k = normalizePathKey(f.path);
      if (!seen.has(k)) {
        seen.add(k);
        list.push({ path: f.path, name: f.name || getFileBaseName(f.path), pinned: false });
      }
    }
    return list.slice(0, 6);
  }, [recent.folders, settings.library.pinnedFolders]);

  return (
    <aside className={`sidebar ${compact ? "compact" : ""}`}>
      <div className="sidebar-brand">
        <div className="sidebar-brand-left">
          <ZaiLogo size={34} title="Zai" />
          {!compact && <span className="brand-title">Zai</span>}
        </div>
        {!compact && (
          <button
            type="button"
            className="icon-btn"
            onClick={toggleCompact}
            title="Collapse Sidebar"
            aria-label="Collapse Sidebar"
          >
            <PanelLeftClose size={16} />
          </button>
        )}
      </div>

      {compact && (
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 8 }}>
          <button
            type="button"
            className="icon-btn"
            onClick={toggleCompact}
            title="Expand Sidebar"
            aria-label="Expand Sidebar"
          >
            <PanelLeftOpen size={16} />
          </button>
        </div>
      )}

      <nav className="nav-list" aria-label="Primary Navigation">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`nav-item ${activePage === item.id ? "active" : ""}`}
            onClick={() => handleSelectNav(item.id)}
            title={compact ? item.label : undefined}
          >
            {item.icon}
            {!compact && <span>{item.label}</span>}
          </button>
        ))}
      </nav>

      {!compact && (
        <div className="sidebar-section">
          <div style={{ display: "flex", gap: 6, padding: "0 4px 12px" }}>
            <button
              type="button"
              className="btn"
              style={{ flex: 1, padding: "6px 8px", fontSize: 12 }}
              onClick={promptOpenFile}
              title="Open Local Video File (Ctrl+O)"
            >
              <Plus size={14} />
              <span>Open File</span>
            </button>
            <button
              type="button"
              className="btn"
              style={{ flex: 1, padding: "6px 8px", fontSize: 12 }}
              onClick={promptOpenFolderAndBrowse}
              title="Open Video Folder (Ctrl+Shift+O)"
            >
              <FolderOpen size={14} />
              <span>Folder</span>
            </button>
          </div>

          <div className="sidebar-heading">Quick Access</div>

          {recent.videos.length > 0 && (
            <>
              <div
                style={{
                  fontSize: 11,
                  color: "var(--text-muted)",
                  padding: "2px 8px 4px",
                }}
              >
                Recent Videos
              </div>
              <div className="quick-list">
                {recent.videos.slice(0, 4).map((vid) => (
                  <button
                    key={vid.path}
                    type="button"
                    className="quick-item"
                    title={vid.path}
                    onClick={() => {
                      setActivePage("now-playing");
                      setIsMiniPlayer(false);
                      openAndPlayFile(vid.path);
                    }}
                  >
                    <FileVideo size={14} style={{ flexShrink: 0, opacity: 0.75 }} />
                    <span>{vid.name}</span>
                  </button>
                ))}
              </div>
            </>
          )}

          {quickFolders.length > 0 && (
            <>
              <div
                style={{
                  fontSize: 11,
                  color: "var(--text-muted)",
                  padding: "2px 8px 4px",
                }}
              >
                Folders
              </div>
              <div className="quick-list">
                {quickFolders.map((folder) => (
                  <button
                    key={folder.path}
                    type="button"
                    className="quick-item"
                    title={folder.path}
                    onClick={() => {
                      setActiveBrowserFolder(folder.path);
                      setActivePage("library");
                    }}
                  >
                    <Folder
                      size={14}
                      style={{
                        flexShrink: 0,
                        color: folder.pinned ? "var(--accent)" : undefined,
                        opacity: folder.pinned ? 1 : 0.75,
                      }}
                    />
                    <span>{folder.name}</span>
                  </button>
                ))}
              </div>
            </>
          )}

          {recent.videos.length === 0 && quickFolders.length === 0 && (
            <div
              style={{
                padding: "8px 10px",
                fontSize: 12,
                color: "var(--text-muted)",
                lineHeight: 1.45,
              }}
            >
              Open any video or folder to populate quick access shortcuts.
            </div>
          )}
        </div>
      )}
    </aside>
  );
};
