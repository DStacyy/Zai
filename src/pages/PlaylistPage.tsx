import React, { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  GripVertical,
  ListVideo,
  Play,
  Plus,
  Repeat,
  Repeat1,
  Shuffle,
  Trash2,
} from "lucide-react";
import { ConfirmModal } from "../components/layout/ConfirmModal";
import { useApp } from "../context/AppContext";
import { pickVideoFiles, probeBatchMetadata } from "../services/tauriBridge";
import { formatDuration, getFileBaseName } from "../utils/format";

export const PlaylistPage: React.FC = () => {
  const {
    playlists,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    addVideosToPlaylist,
    removePlaylistItem,
    reorderPlaylistItems,
    playPlaylist,
    settings,
    updateSettings,
  } = useApp();

  const [selectedId, setSelectedId] = useState<string | null>(
    playlists[0]?.id ?? null
  );
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const activePlaylist = useMemo(() => {
    if (!playlists.length) return null;
    return playlists.find((p) => p.id === selectedId) ?? playlists[0];
  }, [playlists, selectedId]);

  const totalDurationSec = useMemo(() => {
    if (!activePlaylist) return 0;
    return activePlaylist.items.reduce(
      (sum, item) => sum + (item.durationSec || 0),
      0
    );
  }, [activePlaylist]);

  const handleCreatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newPlaylistName.trim() || `Playlist ${playlists.length + 1}`;
    const created = createPlaylist(name);
    setSelectedId(created.id);
    setNewPlaylistName("");
  };

  const handleAddVideosDialog = async () => {
    if (!activePlaylist) return;
    const paths = await pickVideoFiles(true);
    if (paths.length === 0) return;

    const probed = await probeBatchMetadata(paths);
    const byPath = new Map(probed.map((p) => [p.path, p]));

    addVideosToPlaylist(
      activePlaylist.id,
      paths.map((p) => {
        const meta = byPath.get(p);
        return {
          path: p,
          name: meta?.fileName ?? getFileBaseName(p),
          sizeBytes: meta?.sizeBytes,
          durationSec: meta?.durationSec ?? undefined,
        };
      })
    );
  };

  const cycleRepeat = () => {
    updateSettings((prev) => {
      const order: Array<"off" | "all" | "one"> = ["off", "all", "one"];
      const next = order[(order.indexOf(prev.playback.repeatMode) + 1) % order.length];
      return {
        ...prev,
        playback: { ...prev.playback, repeatMode: next },
      };
    });
  };

  return (
    <div className="page-view" style={{ flexDirection: "row" }}>
      {/* Left Playlists Column */}
      <div
        style={{
          width: 268,
          minWidth: 268,
          borderRight: "1px solid var(--border-subtle)",
          display: "flex",
          flexDirection: "column",
          padding: 16,
          gap: 12,
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 650 }}>Playlists</h2>
          <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--text-secondary)" }}>
            Stored locally in playlists.json
          </p>
        </div>

        <form onSubmit={handleCreatePlaylist} style={{ display: "flex", gap: 6 }}>
          <input
            className="input-field"
            style={{ flex: 1, minWidth: 0 }}
            placeholder="New playlist name..."
            value={newPlaylistName}
            onChange={(e) => setNewPlaylistName(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" style={{ padding: "8px 10px" }}>
            <Plus size={15} />
          </button>
        </form>

        <div
          style={{
            flex: 1,
            overflowY: "auto",
            display: "flex",
            flexDirection: "column",
            gap: 5,
          }}
        >
          {playlists.length === 0 ? (
            <div
              style={{
                padding: "24px 8px",
                textAlign: "center",
                fontSize: 12.5,
                color: "var(--text-muted)",
              }}
            >
              Create your first playlist above.
            </div>
          ) : (
            playlists.map((pl) => {
              const selected = activePlaylist?.id === pl.id;
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => setSelectedId(pl.id)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    padding: "10px 12px",
                    borderRadius: "var(--radius-sm)",
                    border: selected
                      ? "1px solid rgba(var(--accent-rgb), 0.38)"
                      : "1px solid transparent",
                    background: selected
                      ? "rgba(var(--accent-rgb), 0.16)"
                      : "transparent",
                    color: "var(--text-primary)",
                    cursor: "pointer",
                    textAlign: "left",
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 13.5,
                        fontWeight: selected ? 600 : 500,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {pl.name}
                    </div>
                    <div style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
                      {pl.items.length} video{pl.items.length === 1 ? "" : "s"}
                    </div>
                  </div>
                  <ListVideo size={16} color={selected ? "var(--accent)" : "var(--text-muted)"} />
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Selected Playlist Workspace */}
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        {!activePlaylist ? (
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 12,
              textAlign: "center",
              padding: 24,
            }}
          >
            <ListVideo size={42} color="var(--accent)" />
            <h3 style={{ margin: 0, fontSize: 18 }}>No Playlist Selected</h3>
            <p style={{ margin: 0, fontSize: 13.5, color: "var(--text-secondary)" }}>
              Create a playlist on the left to organize and reorder your favorite local MP4 videos.
            </p>
          </div>
        ) : (
          <>
            <div className="page-header">
              <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                {renamingId === activePlaylist.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      renamePlaylist(activePlaylist.id, renameText);
                      setRenamingId(null);
                    }}
                    style={{ display: "flex", gap: 6 }}
                  >
                    <input
                      className="input-field"
                      value={renameText}
                      onChange={(e) => setRenameText(e.target.value)}
                      autoFocus
                    />
                    <button type="submit" className="btn btn-primary">
                      Save
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => setRenamingId(null)}
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <div>
                    <h1 className="page-title">{activePlaylist.name}</h1>
                    <p className="page-subtitle">
                      {activePlaylist.items.length} video
                      {activePlaylist.items.length === 1 ? "" : "s"}
                      {totalDurationSec > 0
                        ? ` • Total Duration: ${formatDuration(totalDurationSec)}`
                        : ""}
                    </p>
                  </div>
                )}
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleAddVideosDialog}
                >
                  <Plus size={15} />
                  <span>Add Video</span>
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  title="Rename Playlist"
                  onClick={() => {
                    setRenamingId(activePlaylist.id);
                    setRenameText(activePlaylist.name);
                  }}
                >
                  <Edit3 size={16} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  title="Delete Playlist"
                  onClick={() => setConfirmDeleteId(activePlaylist.id)}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>

            {/* Track Table */}
            <div style={{ flex: 1, overflowY: "auto", padding: "12px 20px" }}>
              {activePlaylist.items.length === 0 ? (
                <div
                  style={{
                    padding: 48,
                    textAlign: "center",
                    color: "var(--text-muted)",
                    fontSize: 13.5,
                  }}
                >
                  This playlist is empty. Click <strong>Add Video</strong> or right-click any video
                  in the Library to add items.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "36px 40px 1fr 90px 104px",
                      padding: "6px 10px",
                      fontSize: 11.5,
                      fontWeight: 600,
                      color: "var(--text-muted)",
                      borderBottom: "1px solid var(--border-subtle)",
                    }}
                  >
                    <span></span>
                    <span>#</span>
                    <span>Title</span>
                    <span style={{ textAlign: "right" }}>Duration</span>
                    <span style={{ textAlign: "right" }}>Actions</span>
                  </div>

                  {activePlaylist.items.map((item, idx) => {
                    const isOver = dragOverIndex === idx && dragIndex !== idx;
                    return (
                      <div
                        key={item.id}
                        draggable
                        onDragStart={() => setDragIndex(idx)}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setDragOverIndex(idx);
                        }}
                        onDragLeave={() => {
                          if (dragOverIndex === idx) setDragOverIndex(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (dragIndex !== null && dragIndex !== idx) {
                            reorderPlaylistItems(activePlaylist.id, dragIndex, idx);
                          }
                          setDragIndex(null);
                          setDragOverIndex(null);
                        }}
                        onDragEnd={() => {
                          setDragIndex(null);
                          setDragOverIndex(null);
                        }}
                        onDoubleClick={() => playPlaylist(activePlaylist.id, idx, false)}
                        style={{
                          display: "grid",
                          gridTemplateColumns: "36px 40px 1fr 90px 104px",
                          alignItems: "center",
                          padding: "8px 10px",
                          borderRadius: "var(--radius-sm)",
                          background: isOver
                            ? "rgba(var(--accent-rgb), 0.16)"
                            : "var(--card-bg)",
                          border: isOver
                            ? "1px dashed var(--accent)"
                            : "1px solid var(--border-subtle)",
                          cursor: "grab",
                          transition: "background-color var(--transition-micro)",
                        }}
                      >
                        <span style={{ color: "var(--text-muted)", display: "flex" }}>
                          <GripVertical size={15} />
                        </span>
                        <span
                          style={{
                            fontSize: 12.5,
                            color: "var(--text-secondary)",
                            fontFamily: "var(--font-mono)",
                          }}
                        >
                          {idx + 1}
                        </span>
                        <div
                          onClick={() => playPlaylist(activePlaylist.id, idx, false)}
                          style={{ minWidth: 0, cursor: "pointer" }}
                        >
                          <div
                            style={{
                              fontSize: 13.5,
                              fontWeight: 500,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {item.name}
                          </div>
                          <div
                            style={{
                              fontSize: 11,
                              color: "var(--text-muted)",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {item.path}
                          </div>
                        </div>

                        <span
                          style={{
                            textAlign: "right",
                            fontSize: 12.5,
                            fontFamily: "var(--font-mono)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          {item.durationSec ? formatDuration(item.durationSec) : "--:--"}
                        </span>

                        <div
                          style={{
                            display: "flex",
                            justifyContent: "flex-end",
                            gap: 2,
                          }}
                        >
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ width: 26, height: 26 }}
                            disabled={idx === 0}
                            onClick={() =>
                              reorderPlaylistItems(activePlaylist.id, idx, idx - 1)
                            }
                            title="Move Up"
                          >
                            <ArrowUp size={13} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ width: 26, height: 26 }}
                            disabled={idx === activePlaylist.items.length - 1}
                            onClick={() =>
                              reorderPlaylistItems(activePlaylist.id, idx, idx + 1)
                            }
                            title="Move Down"
                          >
                            <ArrowDown size={13} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ width: 26, height: 26 }}
                            onClick={() => removePlaylistItem(activePlaylist.id, item.id)}
                            title="Remove from Playlist"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Bottom Playlist Transport Footer */}
            <div
              style={{
                padding: "12px 20px",
                borderTop: "1px solid var(--border-subtle)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={activePlaylist.items.length === 0}
                  onClick={() => playPlaylist(activePlaylist.id, 0, false)}
                >
                  <Play size={15} fill="currentColor" />
                  <span>Play All</span>
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={activePlaylist.items.length === 0}
                  onClick={() => playPlaylist(activePlaylist.id, 0, true)}
                >
                  <Shuffle size={15} />
                  <span>Shuffle Play</span>
                </button>
                <button
                  type="button"
                  className={`btn ${
                    settings.playback.repeatMode !== "off" ? "btn-primary" : ""
                  }`}
                  onClick={cycleRepeat}
                >
                  {settings.playback.repeatMode === "one" ? (
                    <Repeat1 size={15} />
                  ) : (
                    <Repeat size={15} />
                  )}
                  <span>Repeat: {settings.playback.repeatMode.toUpperCase()}</span>
                </button>
              </div>

              <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                Total Duration:{" "}
                <strong style={{ fontFamily: "var(--font-mono)", color: "var(--text-primary)" }}>
                  {totalDurationSec > 0 ? formatDuration(totalDurationSec) : "--:--"}
                </strong>
              </div>
            </div>
          </>
        )}
      </div>

      <ConfirmModal
        open={Boolean(confirmDeleteId)}
        title="Delete Playlist?"
        description="This removes the playlist entry from playlists.json. None of your local video files on disk will be affected."
        confirmLabel="Delete Playlist"
        danger
        onCancel={() => setConfirmDeleteId(null)}
        onConfirm={() => {
          if (confirmDeleteId) {
            deletePlaylist(confirmDeleteId);
            setConfirmDeleteId(null);
          }
        }}
      />
    </div>
  );
};
