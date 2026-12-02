import React, { useMemo, useState } from "react";
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  FolderOpen,
  Heart,
  Info,
  ListMusic,
  MessageSquarePlus,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { MARKER_CATEGORY_META } from "../../constants/defaults";
import { useApp } from "../../context/AppContext";
import {
  exportMarkersSidecar,
  extractErrorMessage,
  importMarkersSidecar,
  pickOpenJsonPath,
  pickSaveJsonPath,
  revealInFolder,
} from "../../services/tauriBridge";
import { GameplayMarker, MarkerCategory } from "../../types/app";
import {
  computeAspectRatioLabel,
  formatBytes,
  formatDuration,
  formatRelativeDate,
  generateId,
  normalizePathKey,
} from "../../utils/format";

export type SidePanelTab = "info" | "markers" | "notes" | "queue";

interface NowPlayingSidePanelProps {
  activeTab: SidePanelTab;
  onTabChange: (tab: SidePanelTab) => void;
  onOpenAddMarkerModal: () => void;
}

const CATEGORIES: MarkerCategory[] = [
  "Highlight",
  "Clutch",
  "Funny",
  "Achievement",
  "Strategy",
  "Custom",
];

export const NowPlayingSidePanel: React.FC<NowPlayingSidePanelProps> = ({
  activeTab,
  onTabChange,
  onOpenAddMarkerModal,
}) => {
  const {
    currentMedia,
    duration,
    currentTime,
    history,
    toggleFavorite,
    playlists,
    createPlaylist,
    addVideosToPlaylist,
    currentVideoMarkers,
    updateMarker,
    deleteMarker,
    replaceMarkersForCurrentVideo,
    jumpToAdjacentMarker,
    seekTo,
    currentVideoNotes,
    addTimestampNote,
    deleteTimestampNote,
    loopA,
    loopB,
    setPointA,
    setPointB,
    queue,
    queueIndex,
    openAndPlayFile,
    pushToast,
  } = useApp();

  const [categoryFilter, setCategoryFilter] = useState<MarkerCategory | "All">("All");
  const [editingMarkerId, setEditingMarkerId] = useState<string | null>(null);
  const [editCategory, setEditCategory] = useState<MarkerCategory>("Highlight");
  const [editCustomLabel, setEditCustomLabel] = useState("");
  const [editNote, setEditNote] = useState("");

  const [noteInput, setNoteInput] = useState("");
  const [saveRangeWithNote, setSaveRangeWithNote] = useState(false);
  const [showPlaylistPicker, setShowPlaylistPicker] = useState(false);

  const historyItem = useMemo(() => {
    if (!currentMedia) return null;
    return history[normalizePathKey(currentMedia.path)] ?? null;
  }, [currentMedia, history]);

  const filteredMarkers = useMemo(() => {
    if (categoryFilter === "All") return currentVideoMarkers;
    return currentVideoMarkers.filter((m) => m.category === categoryFilter);
  }, [categoryFilter, currentVideoMarkers]);

  const startEditing = (mk: GameplayMarker) => {
    setEditingMarkerId(mk.id);
    setEditCategory(mk.category);
    setEditCustomLabel(mk.customLabel ?? "");
    setEditNote(mk.note ?? "");
  };

  const commitEdit = (mkId: string) => {
    updateMarker(mkId, {
      category: editCategory,
      customLabel: editCustomLabel.trim() || undefined,
      note: editNote.trim() || undefined,
    });
    setEditingMarkerId(null);
  };

  const handleExportSidecar = async () => {
    if (!currentMedia) return;
    const defaultName = `${currentMedia.path}.markers.json`;
    const savePath = await pickSaveJsonPath(defaultName);
    if (!savePath) return;

    try {
      const payload = {
        schema: "zai-markers-v1",
        videoFileName: currentMedia.fileName,
        exportedAt: new Date().toISOString(),
        markers: currentVideoMarkers,
      };
      const saved = await exportMarkersSidecar(savePath, payload);
      pushToast("success", "Markers Exported", `Saved sidecar to ${saved}`);
    } catch (err) {
      pushToast("error", "Export Failed", extractErrorMessage(err).message);
    }
  };

  const handleImportSidecar = async () => {
    if (!currentMedia) return;
    const openPath = await pickOpenJsonPath();
    if (!openPath) return;

    try {
      const raw = (await importMarkersSidecar(openPath)) as Record<string, unknown>;
      const rawMarkers = Array.isArray(raw)
        ? raw
        : Array.isArray(raw?.markers)
        ? raw.markers
        : null;
      if (!rawMarkers) {
        pushToast("error", "Invalid Sidecar JSON", "No markers array found in file.");
        return;
      }
      const valid: GameplayMarker[] = rawMarkers
        .filter((m: any) => m && typeof m.timestampSec === "number")
        .map((m: any) => ({
          id: typeof m.id === "string" ? m.id : generateId("mk"),
          videoPath: currentMedia.path,
          timestampSec: Math.max(0, Number(m.timestampSec)),
          category: CATEGORIES.includes(m.category) ? m.category : "Custom",
          customLabel: typeof m.customLabel === "string" ? m.customLabel : undefined,
          note: typeof m.note === "string" ? m.note : undefined,
          createdAt:
            typeof m.createdAt === "string" ? m.createdAt : new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }));
      replaceMarkersForCurrentVideo(valid);
      pushToast("success", "Markers Imported", `Loaded ${valid.length} gameplay markers.`);
    } catch (err) {
      pushToast("error", "Import Failed", extractErrorMessage(err).message);
    }
  };

  const handleCreateNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim()) return;
    const hasLoop = loopA !== null && loopB !== null && loopB > loopA;
    if (saveRangeWithNote && hasLoop) {
      addTimestampNote(noteInput, loopA!, loopB!);
    } else {
      addTimestampNote(noteInput, currentTime, null);
    }
    setNoteInput("");
  };

  const effectiveDur = duration > 0 ? duration : currentMedia?.durationSec ?? 0;
  const aspectLabel = computeAspectRatioLabel(currentMedia?.width, currentMedia?.height);
  const codecsDisplay = [currentMedia?.videoCodec, currentMedia?.audioCodec]
    .filter(Boolean)
    .join(" / ");

  return (
    <aside
      style={{
        width: 300,
        minWidth: 300,
        height: "100%",
        borderLeft: "1px solid var(--border-subtle)",
        background: "var(--card-bg)",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      {/* Tab Strip */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: 4,
          padding: "10px 10px 8px",
          borderBottom: "1px solid var(--border-subtle)",
        }}
      >
        {(
          [
            { id: "info", label: "Info", icon: <Info size={13} /> },
            {
              id: "markers",
              label: `Markers${currentVideoMarkers.length ? ` (${currentVideoMarkers.length})` : ""}`,
              icon: <Sparkles size={13} />,
            },
            {
              id: "notes",
              label: `Notes${currentVideoNotes.length ? ` (${currentVideoNotes.length})` : ""}`,
              icon: <Bookmark size={13} />,
            },
            {
              id: "queue",
              label: `Queue${queue.length > 1 ? ` (${queue.length})` : ""}`,
              icon: <ListMusic size={13} />,
            },
          ] as Array<{ id: SidePanelTab; label: string; icon: React.ReactNode }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onTabChange(tab.id)}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 4,
              padding: "6px 4px",
              borderRadius: "var(--radius-sm)",
              border:
                activeTab === tab.id
                  ? "1px solid rgba(var(--accent-rgb), 0.36)"
                  : "1px solid transparent",
              background:
                activeTab === tab.id ? "rgba(var(--accent-rgb), 0.18)" : "transparent",
              color:
                activeTab === tab.id ? "var(--text-primary)" : "var(--text-secondary)",
              fontSize: 11.5,
              fontWeight: activeTab === tab.id ? 600 : 500,
              cursor: "pointer",
            }}
          >
            {tab.icon}
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {tab.label}
            </span>
          </button>
        ))}
      </div>

      {/* Panel Body */}
      <div style={{ flex: 1, overflowY: "auto", padding: 14 }}>
        {!currentMedia ? (
          <div
            style={{
              padding: "28px 12px",
              textAlign: "center",
              color: "var(--text-muted)",
              fontSize: 13,
            }}
          >
            Open a local video file to inspect technical metadata, gameplay markers, and notes.
          </div>
        ) : activeTab === "info" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 13 }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                color: "var(--text-muted)",
              }}
            >
              Information
            </div>

            <InfoRow label="File Name" value={currentMedia.fileName} mono={false} />
            <InfoRow label="Location" value={currentMedia.path} mono />
            {effectiveDur > 0 && (
              <InfoRow label="Duration" value={formatDuration(effectiveDur)} mono />
            )}
            {currentMedia.width && currentMedia.height ? (
              <InfoRow
                label="Resolution"
                value={`${currentMedia.width} × ${currentMedia.height}${
                  aspectLabel ? ` (${aspectLabel})` : ""
                }`}
                mono
              />
            ) : null}
            <InfoRow label="File Size" value={formatBytes(currentMedia.sizeBytes)} mono />
            <InfoRow
              label="Format"
              value={
                currentMedia.containerBrand
                  ? `${currentMedia.extension.toUpperCase()} (${currentMedia.containerBrand})`
                  : currentMedia.extension.toUpperCase()
              }
              mono
            />
            {codecsDisplay && <InfoRow label="Codecs" value={codecsDisplay} mono />}
            {currentMedia.fps ? (
              <InfoRow label="Frame Rate" value={`${currentMedia.fps} fps`} mono />
            ) : null}
            {historyItem?.lastPlayedAt && (
              <InfoRow
                label="Last Played"
                value={formatRelativeDate(historyItem.lastPlayedAt)}
              />
            )}

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 8,
                marginTop: 6,
                paddingTop: 12,
                borderTop: "1px solid var(--border-subtle)",
              }}
            >
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  className="btn"
                  style={{ flex: 1 }}
                  onClick={() =>
                    revealInFolder(currentMedia.path).catch((err) =>
                      pushToast("error", "Cannot Open Folder", extractErrorMessage(err).message)
                    )
                  }
                >
                  <FolderOpen size={14} />
                  <span>Open in Folder</span>
                </button>
                <button
                  type="button"
                  className={`btn ${historyItem?.favorite ? "btn-primary" : ""}`}
                  onClick={() => toggleFavorite(currentMedia.path, currentMedia.fileName)}
                  title="Toggle Favorite"
                >
                  <Heart
                    size={14}
                    fill={historyItem?.favorite ? "currentColor" : "none"}
                  />
                </button>
              </div>

              <div style={{ position: "relative" }}>
                <button
                  type="button"
                  className="btn"
                  style={{ width: "100%" }}
                  onClick={() => setShowPlaylistPicker((s) => !s)}
                >
                  <Plus size={14} />
                  <span>Add to Playlist</span>
                </button>

                {showPlaylistPicker && (
                  <div
                    className="surface-card"
                    style={{
                      marginTop: 6,
                      padding: 8,
                      display: "flex",
                      flexDirection: "column",
                      gap: 4,
                    }}
                  >
                    {playlists.map((pl) => (
                      <button
                        key={pl.id}
                        type="button"
                        className="context-menu-item"
                        onClick={() => {
                          addVideosToPlaylist(pl.id, [
                            {
                              path: currentMedia.path,
                              name: currentMedia.fileName,
                              sizeBytes: currentMedia.sizeBytes,
                              durationSec: effectiveDur || undefined,
                            },
                          ]);
                          setShowPlaylistPicker(false);
                        }}
                      >
                        <ListMusic size={13} />
                        <span>{pl.name}</span>
                      </button>
                    ))}
                    <button
                      type="button"
                      className="context-menu-item"
                      style={{ color: "var(--accent)", fontWeight: 600 }}
                      onClick={() => {
                        const created = createPlaylist("My Playlist");
                        addVideosToPlaylist(created.id, [
                          {
                            path: currentMedia.path,
                            name: currentMedia.fileName,
                            sizeBytes: currentMedia.sizeBytes,
                            durationSec: effectiveDur || undefined,
                          },
                        ]);
                        setShowPlaylistPicker(false);
                      }}
                    >
                      <Plus size={13} />
                      <span>+ Create New Playlist</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : activeTab === "markers" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", gap: 6 }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 1, padding: "7px 10px", fontSize: 12.5 }}
                onClick={onOpenAddMarkerModal}
              >
                <Plus size={14} />
                <span>Add Marker ({formatDuration(currentTime)})</span>
              </button>
              <button
                type="button"
                className="icon-btn"
                title="Previous Marker"
                disabled={currentVideoMarkers.length === 0}
                onClick={() => jumpToAdjacentMarker(-1)}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                className="icon-btn"
                title="Next Marker"
                disabled={currentVideoMarkers.length === 0}
                onClick={() => jumpToAdjacentMarker(1)}
              >
                <ChevronRight size={16} />
              </button>
            </div>

            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <select
                className="select-field"
                style={{ flex: 1, padding: "6px 8px", fontSize: 12 }}
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as MarkerCategory | "All")}
              >
                <option value="All">All Categories ({currentVideoMarkers.length})</option>
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="icon-btn"
                title="Export sidecar .markers.json"
                onClick={handleExportSidecar}
                disabled={currentVideoMarkers.length === 0}
              >
                <Download size={15} />
              </button>
              <button
                type="button"
                className="icon-btn"
                title="Import sidecar .markers.json"
                onClick={handleImportSidecar}
              >
                <Upload size={15} />
              </button>
            </div>

            {filteredMarkers.length === 0 ? (
              <div
                style={{
                  padding: "24px 10px",
                  textAlign: "center",
                  fontSize: 12.5,
                  color: "var(--text-muted)",
                  lineHeight: 1.5,
                }}
              >
                No gameplay markers yet. Press <strong>G</strong> or click{" "}
                <strong>Add Marker</strong> to tag highlights, clutches, or strategies.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                {filteredMarkers.map((mk) => {
                  const meta = MARKER_CATEGORY_META[mk.category];
                  const isEditing = editingMarkerId === mk.id;

                  if (isEditing) {
                    return (
                      <div
                        key={mk.id}
                        className="surface-card"
                        style={{ padding: 10, display: "flex", flexDirection: "column", gap: 7 }}
                      >
                        <select
                          className="select-field"
                          value={editCategory}
                          onChange={(e) =>
                            setEditCategory(e.target.value as MarkerCategory)
                          }
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        {editCategory === "Custom" && (
                          <input
                            className="input-field"
                            placeholder="Custom badge label"
                            value={editCustomLabel}
                            onChange={(e) => setEditCustomLabel(e.target.value)}
                          />
                        )}
                        <input
                          className="input-field"
                          placeholder="Optional note..."
                          value={editNote}
                          onChange={(e) => setEditNote(e.target.value)}
                        />
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}>
                          <button
                            type="button"
                            className="btn"
                            style={{ padding: "4px 10px", fontSize: 12 }}
                            onClick={() => setEditingMarkerId(null)}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary"
                            style={{ padding: "4px 10px", fontSize: 12 }}
                            onClick={() => commitEdit(mk.id)}
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={mk.id}
                      onClick={() => seekTo(mk.timestampSec)}
                      style={{
                        padding: "9px 10px",
                        borderRadius: "var(--radius-sm)",
                        background: "var(--elevated-bg)",
                        border: "1px solid var(--border-subtle)",
                        cursor: "pointer",
                        display: "flex",
                        flexDirection: "column",
                        gap: 4,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 6,
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <span
                            style={{
                              width: 8,
                              height: 8,
                              borderRadius: "50%",
                              background: meta.color,
                              flexShrink: 0,
                            }}
                          />
                          <span
                            style={{
                              fontSize: 12,
                              fontFamily: "var(--font-mono)",
                              fontWeight: 600,
                            }}
                          >
                            {formatDuration(mk.timestampSec)}
                          </span>
                          <span
                            style={{
                              fontSize: 11,
                              padding: "1px 7px",
                              borderRadius: 999,
                              background: meta.badgeBg,
                              color: meta.color,
                              fontWeight: 600,
                            }}
                          >
                            {mk.category === "Custom" && mk.customLabel
                              ? mk.customLabel
                              : mk.category}
                          </span>
                        </div>

                        <div
                          style={{ display: "flex", gap: 2 }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ width: 24, height: 24 }}
                            onClick={() => startEditing(mk)}
                            title="Edit Marker"
                          >
                            <Edit3 size={12} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ width: 24, height: 24 }}
                            onClick={() => deleteMarker(mk.id)}
                            title="Delete Marker"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>

                      {mk.note && (
                        <div
                          style={{
                            fontSize: 12,
                            color: "var(--text-secondary)",
                            paddingLeft: 14,
                            wordBreak: "break-word",
                          }}
                        >
                          {mk.note}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : activeTab === "notes" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <form
              onSubmit={handleCreateNote}
              style={{ display: "flex", flexDirection: "column", gap: 7 }}
            >
              <textarea
                className="input-field"
                rows={2}
                placeholder={`Add note at ${formatDuration(currentTime)}...`}
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                style={{ resize: "vertical" }}
              />
              {loopA !== null && loopB !== null && loopB > loopA && (
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    fontSize: 12,
                    color: "var(--text-secondary)",
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={saveRangeWithNote}
                    onChange={(e) => setSaveRangeWithNote(e.target.checked)}
                  />
                  <span>
                    Bookmark A–B Clip Range ({formatDuration(loopA)} → {formatDuration(loopB)})
                  </span>
                </label>
              )}
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!noteInput.trim()}
                style={{ fontSize: 12.5, padding: "7px 10px" }}
              >
                <MessageSquarePlus size={14} />
                <span>Save Timestamp Note</span>
              </button>
            </form>

            {currentVideoNotes.length === 0 ? (
              <div
                style={{
                  padding: "22px 8px",
                  textAlign: "center",
                  fontSize: 12.5,
                  color: "var(--text-muted)",
                }}
              >
                No timestamp notes saved for this video yet.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                {currentVideoNotes.map((n) => (
                  <div
                    key={n.id}
                    onClick={() => {
                      seekTo(n.timestampSec);
                      if (n.endTimestampSec && n.endTimestampSec > n.timestampSec) {
                        setPointA(n.timestampSec);
                        setPointB(n.endTimestampSec);
                      }
                    }}
                    style={{
                      padding: "9px 10px",
                      borderRadius: "var(--radius-sm)",
                      background: "var(--elevated-bg)",
                      border: "1px solid var(--border-subtle)",
                      cursor: "pointer",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: 4,
                      }}
                    >
                      <span
                        className="pill"
                        style={{ fontFamily: "var(--font-mono)", fontSize: 11 }}
                      >
                        {n.endTimestampSec
                          ? `${formatDuration(n.timestampSec)} → ${formatDuration(
                              n.endTimestampSec
                            )}`
                          : formatDuration(n.timestampSec)}
                      </span>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 22, height: 22 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteTimestampNote(n.id);
                        }}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                    <div style={{ fontSize: 12.5, lineHeight: 1.45 }}>{n.text}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                color: "var(--text-muted)",
                marginBottom: 4,
              }}
            >
              Playback Queue ({queue.length})
            </div>
            {queue.map((item, idx) => {
              const active = idx === queueIndex;
              return (
                <button
                  key={`${item.path}_${idx}`}
                  type="button"
                  onClick={() => openAndPlayFile(item.path, queue, idx)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    padding: "8px 10px",
                    borderRadius: "var(--radius-sm)",
                    border: active
                      ? "1px solid rgba(var(--accent-rgb), 0.42)"
                      : "1px solid var(--border-subtle)",
                    background: active
                      ? "rgba(var(--accent-rgb), 0.16)"
                      : "var(--elevated-bg)",
                    color: "var(--text-primary)",
                    cursor: "pointer",
                    textAlign: "left",
                  }}
                >
                  <span
                    style={{
                      fontSize: 12.5,
                      fontWeight: active ? 600 : 400,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {idx + 1}. {item.name}
                  </span>
                  {item.durationSec ? (
                    <span
                      style={{
                        fontSize: 11,
                        color: "var(--text-muted)",
                        fontFamily: "var(--font-mono)",
                        flexShrink: 0,
                      }}
                    >
                      {formatDuration(item.durationSec)}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
};

const InfoRow: React.FC<{ label: string; value: string; mono?: boolean }> = ({
  label,
  value,
  mono = false,
}) => (
  <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
    <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{label}</span>
    <span
      style={{
        fontSize: 13,
        fontWeight: 500,
        color: "var(--text-primary)",
        fontFamily: mono ? "var(--font-mono)" : undefined,
        wordBreak: "break-all",
        lineHeight: 1.4,
      }}
    >
      {value}
    </span>
  </div>
);
