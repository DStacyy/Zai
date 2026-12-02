import React, { useCallback, useEffect, useState } from "react";
import {
  Captions,
  Cpu,
  Database,
  FolderOpen,
  Gauge,
  HardDrive,
  Keyboard,
  Palette,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  Sliders,
  Trash2,
} from "lucide-react";
import { ConfirmModal } from "../components/layout/ConfirmModal";
import {
  ACCENT_PRESETS,
  DEFAULT_SHORTCUTS,
  PERFORMANCE_PROFILE_VALUES,
  PLAYBACK_SPEEDS,
  SHORTCUT_LABELS,
} from "../constants/defaults";
import { useApp } from "../context/AppContext";
import {
  eventToShortcutCombo,
  formatShortcutCombo,
} from "../hooks/useKeyboardShortcuts";
import {
  clearThumbnailCache,
  extractErrorMessage,
  getStorageSummary,
  pickFolder,
  revealInFolder,
} from "../services/tauriBridge";
import { clearInMemoryThumbnails } from "../services/thumbnailQueue";
import {
  AccentPreset,
  PerformanceProfile,
  ShortcutAction,
  StorageSummary,
} from "../types/app";
import { formatBytes } from "../utils/format";

type SettingsTab =
  | "appearance"
  | "playback"
  | "library"
  | "subtitles"
  | "shortcuts"
  | "storage"
  | "advanced";

const TABS: Array<{ id: SettingsTab; label: string; icon: React.ReactNode }> = [
  { id: "appearance", label: "Appearance", icon: <Palette size={15} /> },
  { id: "playback", label: "Playback", icon: <PlayCircle size={15} /> },
  { id: "library", label: "Library", icon: <FolderOpen size={15} /> },
  { id: "subtitles", label: "Subtitles", icon: <Captions size={15} /> },
  { id: "shortcuts", label: "Shortcuts", icon: <Keyboard size={15} /> },
  { id: "storage", label: "Storage & Cache", icon: <Database size={15} /> },
  { id: "advanced", label: "Advanced", icon: <Sliders size={15} /> },
];

export const SettingsPage: React.FC = () => {
  const {
    settings,
    updateSettings,
    resetAllSettings,
    hardwareProfile,
    refreshHardwareProfile,
    clearWatchHistory,
    pushToast,
  } = useApp();

  const [tab, setTab] = useState<SettingsTab>("appearance");
  const [recordingAction, setRecordingAction] = useState<ShortcutAction | null>(
    null
  );
  const [storageSummary, setStorageSummary] = useState<StorageSummary | null>(
    null
  );
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmClearHistOpen, setConfirmClearHistOpen] = useState(false);

  const loadStorageStats = useCallback(async () => {
    try {
      const summary = await getStorageSummary();
      setStorageSummary(summary);
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => {
    if (tab === "storage") {
      loadStorageStats();
    }
  }, [loadStorageStats, tab]);

  // Shortcut key recorder listener
  useEffect(() => {
    if (!recordingAction) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setRecordingAction(null);
        return;
      }
      const combo = eventToShortcutCombo(e);
      if (!combo) return;

      updateSettings((prev) => {
        const nextMap = { ...prev.shortcuts };
        // Clear duplicate binding if another action used this combo
        for (const [act, existing] of Object.entries(nextMap) as Array<
          [ShortcutAction, string]
        >) {
          if (act !== recordingAction && existing === combo) {
            nextMap[act] = "";
            pushToast(
              "warning",
              "Shortcut Reassigned",
              `Unassigned "${SHORTCUT_LABELS[act].label}" because ${formatShortcutCombo(
                combo
              )} is now bound to "${SHORTCUT_LABELS[recordingAction].label}".`
            );
          }
        }
        nextMap[recordingAction] = combo;
        return { ...prev, shortcuts: nextMap };
      });
      setRecordingAction(null);
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [pushToast, recordingAction, updateSettings]);

  const applyPerformanceProfile = (profile: PerformanceProfile) => {
    updateSettings((prev) => {
      if (profile === "custom") {
        return {
          ...prev,
          appearance: { ...prev.appearance, performanceProfile: "custom" },
        };
      }
      const targetKey =
        profile === "adaptive"
          ? hardwareProfile?.recommendedProfile ?? "balanced"
          : profile;
      const preset = PERFORMANCE_PROFILE_VALUES[targetKey];
      return {
        ...prev,
        appearance: {
          ...prev.appearance,
          ...preset,
          performanceProfile: profile,
        },
      };
    });
  };

  const appCfg = settings.appearance;
  const playCfg = settings.playback;
  const libCfg = settings.library;
  const subCfg = settings.subtitles;
  const advCfg = settings.advanced;

  return (
    <div className="page-view">
      <div className="page-header" style={{ flexWrap: "wrap", gap: 10 }}>
        <div>
          <h1 className="page-title">Settings & Customization</h1>
          <p className="page-subtitle">
            Live design tokens, playback preferences, shortcuts, and JSON storage controls
          </p>
        </div>

        <button
          type="button"
          className="btn btn-danger"
          onClick={() => setConfirmResetOpen(true)}
        >
          <RotateCcw size={14} />
          <span>Reset to Default</span>
        </button>
      </div>

      {/* Category Sub-Navigation */}
      <div
        style={{
          display: "flex",
          gap: 6,
          padding: "10px 20px",
          borderBottom: "1px solid var(--border-subtle)",
          overflowX: "auto",
          flexShrink: 0,
        }}
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className="btn"
            style={{
              background:
                tab === t.id ? "rgba(var(--accent-rgb), 0.2)" : "transparent",
              borderColor:
                tab === t.id ? "rgba(var(--accent-rgb), 0.42)" : "transparent",
              color: tab === t.id ? "var(--text-primary)" : "var(--text-secondary)",
              fontWeight: tab === t.id ? 600 : 500,
              padding: "7px 12px",
            }}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* Tab Body */}
      <div style={{ flex: 1, overflowY: "auto", padding: 20 }}>
        {tab === "appearance" && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
              gap: 16,
              alignItems: "start",
            }}
          >
            {/* Column 1: Theme Style, Color Mode, Accent */}
            <div className="surface-card" style={{ padding: 18 }}>
              <SectionTitle title="Theme Style" />
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 10,
                  marginBottom: 18,
                }}
              >
                {(
                  [
                    {
                      id: "glass",
                      name: "Rounded Glass",
                      desc: "Controlled transparency, soft border & subtle blur",
                    },
                    {
                      id: "solid",
                      name: "Classic Solid",
                      desc: "Crisp opaque surfaces, firm corners & zero blur",
                    },
                  ] as const
                ).map((st) => {
                  const active = appCfg.visualStyle === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() =>
                        updateSettings((prev) => ({
                          ...prev,
                          appearance: {
                            ...prev.appearance,
                            visualStyle: st.id,
                            cornerRadius: st.id === "solid" ? 8 : 14,
                            blurStrength: st.id === "solid" ? 0 : 12,
                            performanceProfile: "custom",
                          },
                        }))
                      }
                      style={{
                        padding: 12,
                        borderRadius: "var(--radius)",
                        border: active
                          ? "1.5px solid var(--accent)"
                          : "1px solid var(--border-subtle)",
                        background: active
                          ? "rgba(var(--accent-rgb), 0.14)"
                          : "var(--input-bg)",
                        textAlign: "left",
                        cursor: "pointer",
                      }}
                    >
                      <div style={{ fontSize: 13.5, fontWeight: 650, marginBottom: 4 }}>
                        {st.name}
                      </div>
                      <div style={{ fontSize: 11.5, color: "var(--text-secondary)", lineHeight: 1.4 }}>
                        {st.desc}
                      </div>
                    </button>
                  );
                })}
              </div>

              <SectionTitle title="Color Mode" />
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3, 1fr)",
                  gap: 8,
                  marginBottom: 18,
                }}
              >
                {(
                  [
                    { id: "light", label: "Light" },
                    { id: "dark", label: "Dark" },
                    { id: "system", label: "System" },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`btn ${appCfg.themeMode === m.id ? "btn-primary" : ""}`}
                    onClick={() =>
                      updateSettings((prev) => ({
                        ...prev,
                        appearance: { ...prev.appearance, themeMode: m.id },
                      }))
                    }
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <SectionTitle title="Accent Color" />
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 10,
                  marginBottom: 12,
                }}
              >
                {(
                  Object.entries(ACCENT_PRESETS) as Array<
                    [Exclude<AccentPreset, "custom">, { label: string; hex: string }]
                  >
                ).map(([key, meta]) => {
                  const selected = appCfg.accentPreset === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      title={meta.label}
                      onClick={() =>
                        updateSettings((prev) => ({
                          ...prev,
                          appearance: { ...prev.appearance, accentPreset: key },
                        }))
                      }
                      style={{
                        width: 30,
                        height: 30,
                        borderRadius: "50%",
                        background: meta.hex,
                        border: selected
                          ? "3px solid var(--text-primary)"
                          : "2px solid transparent",
                        boxShadow: selected ? `0 0 12px ${meta.hex}` : "none",
                        cursor: "pointer",
                      }}
                    />
                  );
                })}
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <input
                  type="color"
                  value={appCfg.customAccent}
                  onChange={(e) =>
                    updateSettings((prev) => ({
                      ...prev,
                      appearance: {
                        ...prev.appearance,
                        accentPreset: "custom",
                        customAccent: e.target.value,
                      },
                    }))
                  }
                  style={{
                    width: 34,
                    height: 32,
                    border: "none",
                    background: "transparent",
                    cursor: "pointer",
                  }}
                />
                <input
                  className="input-field"
                  style={{ width: 120, fontFamily: "var(--font-mono)" }}
                  value={appCfg.customAccent}
                  onChange={(e) =>
                    updateSettings((prev) => ({
                      ...prev,
                      appearance: {
                        ...prev.appearance,
                        accentPreset: "custom",
                        customAccent: e.target.value,
                      },
                    }))
                  }
                />
                <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                  Custom Hex Accent
                </span>
              </div>
            </div>

            {/* Column 2: Fine UI Customization Tokens */}
            <div className="surface-card" style={{ padding: 18 }}>
              <SectionTitle title="UI Customization" />

              <SliderSetting
                label="Corner Radius"
                valueLabel={`${appCfg.cornerRadius}px`}
                min={4}
                max={24}
                value={appCfg.cornerRadius}
                onChange={(v) =>
                  updateSettings((p) => ({
                    ...p,
                    appearance: {
                      ...p.appearance,
                      cornerRadius: v,
                      performanceProfile: "custom",
                    },
                  }))
                }
              />

              <SliderSetting
                label="Surface Transparency"
                valueLabel={`${appCfg.surfaceTransparency}%`}
                min={0}
                max={42}
                value={appCfg.surfaceTransparency}
                onChange={(v) =>
                  updateSettings((p) => ({
                    ...p,
                    appearance: {
                      ...p.appearance,
                      surfaceTransparency: v,
                      performanceProfile: "custom",
                    },
                  }))
                }
              />

              <SliderSetting
                label="Blur Strength"
                valueLabel={`${appCfg.blurStrength}px`}
                min={0}
                max={24}
                value={appCfg.blurStrength}
                onChange={(v) =>
                  updateSettings((p) => ({
                    ...p,
                    appearance: {
                      ...p.appearance,
                      blurStrength: v,
                      performanceProfile: "custom",
                    },
                  }))
                }
              />

              <SliderSetting
                label="Shadow Intensity"
                valueLabel={`${appCfg.shadowIntensity}%`}
                min={0}
                max={100}
                value={appCfg.shadowIntensity}
                onChange={(v) =>
                  updateSettings((p) => ({
                    ...p,
                    appearance: {
                      ...p.appearance,
                      shadowIntensity: v,
                      performanceProfile: "custom",
                    },
                  }))
                }
              />

              <div style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 12.5, fontWeight: 500, marginBottom: 6 }}>
                  Animation Intensity
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
                  {(["off", "subtle", "full"] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      className={`btn ${
                        appCfg.animationIntensity === lvl ? "btn-primary" : ""
                      }`}
                      onClick={() =>
                        updateSettings((p) => ({
                          ...p,
                          appearance: {
                            ...p.appearance,
                            animationIntensity: lvl,
                            performanceProfile: "custom",
                          },
                        }))
                      }
                    >
                      {lvl.charAt(0).toUpperCase() + lvl.slice(1)}
                    </button>
                  ))}
                </div>
              </div>

              <SelectRow
                label="Thumbnail Card Size"
                value={appCfg.thumbnailSize}
                options={[
                  { value: "small", label: "Small" },
                  { value: "medium", label: "Medium" },
                  { value: "large", label: "Large" },
                ]}
                onChange={(v) =>
                  updateSettings((p) => ({
                    ...p,
                    appearance: { ...p.appearance, thumbnailSize: v as any },
                  }))
                }
              />

              <SelectRow
                label="Grid Density"
                value={appCfg.gridDensity}
                options={[
                  { value: "compact", label: "Compact" },
                  { value: "comfortable", label: "Comfortable" },
                  { value: "spacious", label: "Spacious" },
                ]}
                onChange={(v) =>
                  updateSettings((p) => ({
                    ...p,
                    appearance: { ...p.appearance, gridDensity: v as any },
                  }))
                }
              />

              <SelectRow
                label="Player Control Size"
                value={appCfg.playerControlSize}
                options={[
                  { value: "compact", label: "Compact" },
                  { value: "normal", label: "Normal" },
                  { value: "large", label: "Large" },
                ]}
                onChange={(v) =>
                  updateSettings((p) => ({
                    ...p,
                    appearance: { ...p.appearance, playerControlSize: v as any },
                  }))
                }
              />

              <SelectRow
                label="Default Landing Page"
                value={appCfg.defaultLandingPage}
                options={[
                  { value: "now-playing", label: "Now Playing" },
                  { value: "library", label: "Library (File Browser)" },
                  { value: "playlist", label: "Playlist" },
                ]}
                onChange={(v) =>
                  updateSettings((p) => ({
                    ...p,
                    appearance: { ...p.appearance, defaultLandingPage: v as any },
                  }))
                }
              />

              <ToggleRow
                label="Auto-hide Playback Controls When Idle"
                checked={appCfg.autoHideControls}
                onChange={(c) =>
                  updateSettings((p) => ({
                    ...p,
                    appearance: { ...p.appearance, autoHideControls: c },
                  }))
                }
              />
            </div>

            {/* Column 3: Adaptive Performance Profiles & Hardware Card */}
            <div className="surface-card" style={{ padding: 18 }}>
              <SectionTitle title="Adaptive Performance Profile" />
              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 16 }}>
                {(
                  [
                    {
                      id: "balanced",
                      title: "Balanced",
                      desc: "Recommended — smooth glass surfaces with controlled GPU cost",
                    },
                    {
                      id: "performance",
                      title: "Performance",
                      desc: "Minimizes blur, transparency, shadows, and animations",
                    },
                    {
                      id: "visual",
                      title: "Visual",
                      desc: "Richer glass depth, elevated shadows, and fluid transitions",
                    },
                    {
                      id: "adaptive",
                      title: "Adaptive (Hardware Guided)",
                      desc: `Applies hardware suggestion (${
                        hardwareProfile?.recommendedProfile ?? "balanced"
                      })`,
                    },
                    {
                      id: "custom",
                      title: "Custom",
                      desc: "Manual control over every individual token",
                    },
                  ] as Array<{ id: PerformanceProfile; title: string; desc: string }>
                ).map((prof) => {
                  const selected = appCfg.performanceProfile === prof.id;
                  return (
                    <button
                      key={prof.id}
                      type="button"
                      onClick={() => applyPerformanceProfile(prof.id)}
                      style={{
                        padding: "10px 12px",
                        borderRadius: "var(--radius-sm)",
                        border: selected
                          ? "1.5px solid var(--accent)"
                          : "1px solid var(--border-subtle)",
                        background: selected
                          ? "rgba(var(--accent-rgb), 0.16)"
                          : "var(--input-bg)",
                        textAlign: "left",
                        cursor: "pointer",
                      }}
                    >
                      <div style={{ fontSize: 13, fontWeight: 650 }}>{prof.title}</div>
                      <div style={{ fontSize: 11.5, color: "var(--text-secondary)", marginTop: 2 }}>
                        {prof.desc}
                      </div>
                    </button>
                  );
                })}
              </div>

              {hardwareProfile && (
                <div
                  style={{
                    padding: 14,
                    borderRadius: "var(--radius)",
                    background: "var(--input-bg)",
                    border: "1px solid var(--border-subtle)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Gauge size={18} color="#10b981" />
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 650 }}>
                        Suggested:{" "}
                        {hardwareProfile.recommendedProfile.charAt(0).toUpperCase() +
                          hardwareProfile.recommendedProfile.slice(1)}
                      </div>
                      <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>
                        One-shot capability check (no background polling)
                      </div>
                    </div>
                  </div>

                  <div
                    style={{
                      fontSize: 12,
                      display: "flex",
                      flexDirection: "column",
                      gap: 4,
                      paddingTop: 6,
                      borderTop: "1px solid var(--border-subtle)",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <span style={{ color: "var(--text-muted)" }}>CPU</span>
                      <span style={{ textAlign: "right", fontWeight: 500 }}>
                        {hardwareProfile.cpuBrand}
                      </span>
                    </div>
                    {hardwareProfile.gpuRenderer && (
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                        <span style={{ color: "var(--text-muted)" }}>GPU</span>
                        <span style={{ textAlign: "right", fontWeight: 500 }}>
                          {hardwareProfile.gpuRenderer}
                        </span>
                      </div>
                    )}
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <span style={{ color: "var(--text-muted)" }}>RAM</span>
                      <span style={{ fontFamily: "var(--font-mono)" }}>
                        {hardwareProfile.totalRamGb} GB ({hardwareProfile.physicalCores}C /{" "}
                        {hardwareProfile.logicalCores}T)
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="btn"
                    style={{ marginTop: 4 }}
                    onClick={() => {
                      refreshHardwareProfile();
                      pushToast("info", "Hardware Re-detected");
                    }}
                  >
                    <Cpu size={14} />
                    <span>Auto Detect Again</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "playback" && (
          <div className="surface-card" style={{ maxWidth: 640, padding: 20 }}>
            <SectionTitle title="Playback & Resume Preferences" />
            <SelectRow
              label="Resume Playback Behavior"
              value={playCfg.resumeBehavior}
              options={[
                { value: "ask", label: "Ask (Resume or Start from Beginning)" },
                { value: "always", label: "Always Resume Automatically" },
                { value: "never", label: "Always Start from Beginning" },
              ]}
              onChange={(v) =>
                updateSettings((p) => ({
                  ...p,
                  playback: { ...p.playback, resumeBehavior: v as any },
                }))
              }
            />
            <SelectRow
              label="Default Playback Speed"
              value={String(playCfg.defaultSpeed)}
              options={PLAYBACK_SPEEDS.map((s) => ({
                value: String(s),
                label: `${s}x`,
              }))}
              onChange={(v) =>
                updateSettings((p) => ({
                  ...p,
                  playback: { ...p.playback, defaultSpeed: Number(v) },
                }))
              }
            />
            <SelectRow
              label="Arrow Key Seek Step"
              value={String(playCfg.seekStepSec)}
              options={[
                { value: "3", label: "3 seconds" },
                { value: "5", label: "5 seconds" },
                { value: "10", label: "10 seconds" },
                { value: "15", label: "15 seconds" },
                { value: "30", label: "30 seconds" },
              ]}
              onChange={(v) =>
                updateSettings((p) => ({
                  ...p,
                  playback: { ...p.playback, seekStepSec: Number(v) },
                }))
              }
            />
            <SliderSetting
              label="Mark Video as Completed Threshold"
              valueLabel={`${playCfg.completedThresholdPct}%`}
              min={80}
              max={99}
              value={playCfg.completedThresholdPct}
              onChange={(v) =>
                updateSettings((p) => ({
                  ...p,
                  playback: { ...p.playback, completedThresholdPct: v },
                }))
              }
            />
            <SelectRow
              label="Frame-by-Frame Fallback FPS (when container lacks FPS header)"
              value={String(playCfg.frameStepFpsFallback)}
              options={[
                { value: "24", label: "24 fps" },
                { value: "25", label: "25 fps" },
                { value: "30", label: "30 fps" },
                { value: "60", label: "60 fps" },
              ]}
              onChange={(v) =>
                updateSettings((p) => ({
                  ...p,
                  playback: { ...p.playback, frameStepFpsFallback: Number(v) },
                }))
              }
            />
            <ToggleRow
              label="Auto-play Next Video in Queue / Playlist"
              checked={playCfg.autoPlayNext}
              onChange={(c) =>
                updateSettings((p) => ({
                  ...p,
                  playback: { ...p.playback, autoPlayNext: c },
                }))
              }
            />
          </div>
        )}

        {tab === "library" && (
          <div className="surface-card" style={{ maxWidth: 680, padding: 20 }}>
            <SectionTitle title="File Browser & Media Folders" />
            <ToggleRow
              label="Scan Subfolders Recursively by Default"
              checked={libCfg.includeSubfolders}
              onChange={(c) =>
                updateSettings((p) => ({
                  ...p,
                  library: { ...p.library, includeSubfolders: c },
                }))
              }
            />
            <ToggleRow
              label="Enable Local Disk Thumbnail Cache"
              checked={libCfg.enableThumbnailCache}
              onChange={(c) =>
                updateSettings((p) => ({
                  ...p,
                  library: { ...p.library, enableThumbnailCache: c },
                }))
              }
            />

            <div
              style={{
                marginTop: 16,
                paddingTop: 16,
                borderTop: "1px solid var(--border-subtle)",
              }}
            >
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                Frame Capture / Screenshot Folder
              </div>
              <div
                style={{
                  fontSize: 12,
                  color: "var(--text-secondary)",
                  fontFamily: "var(--font-mono)",
                  marginBottom: 8,
                }}
              >
                {libCfg.screenshotFolder || "Not set yet (will prompt on first capture)"}
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  className="btn"
                  onClick={async () => {
                    const chosen = await pickFolder("Select Screenshot Destination Folder");
                    if (chosen) {
                      updateSettings((p) => ({
                        ...p,
                        library: { ...p.library, screenshotFolder: chosen },
                      }));
                    }
                  }}
                >
                  <FolderOpen size={14} />
                  <span>Choose Folder</span>
                </button>
                {libCfg.screenshotFolder && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => revealInFolder(libCfg.screenshotFolder!)}
                  >
                    Open in Explorer
                  </button>
                )}
              </div>
            </div>

            <div
              style={{
                marginTop: 16,
                paddingTop: 16,
                borderTop: "1px solid var(--border-subtle)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <div>
                <div style={{ fontSize: 13, fontWeight: 600 }}>
                  Hidden Videos ({libCfg.hiddenPaths.length})
                </div>
                <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                  Videos hidden via "Remove from View" in the File Browser
                </div>
              </div>
              <button
                type="button"
                className="btn"
                disabled={libCfg.hiddenPaths.length === 0}
                onClick={() => {
                  updateSettings((p) => ({
                    ...p,
                    library: { ...p.library, hiddenPaths: [] },
                  }));
                  pushToast("success", "Restored Hidden Videos");
                }}
              >
                Restore All
              </button>
            </div>
          </div>
        )}

        {tab === "subtitles" && (
          <div className="surface-card" style={{ maxWidth: 660, padding: 20 }}>
            <SectionTitle title="Subtitle Styling & Timing" />
            <ToggleRow
              label="Show Subtitles When Loaded"
              checked={subCfg.enabled}
              onChange={(c) =>
                updateSettings((p) => ({
                  ...p,
                  subtitles: { ...p.subtitles, enabled: c },
                }))
              }
            />
            <SliderSetting
              label="Font Size"
              valueLabel={`${subCfg.fontSizePx}px`}
              min={14}
              max={42}
              value={subCfg.fontSizePx}
              onChange={(v) =>
                updateSettings((p) => ({
                  ...p,
                  subtitles: { ...p.subtitles, fontSizePx: v },
                }))
              }
            />
            <SliderSetting
              label="Background Box Opacity"
              valueLabel={`${subCfg.backgroundOpacity}%`}
              min={0}
              max={100}
              value={subCfg.backgroundOpacity}
              onChange={(v) =>
                updateSettings((p) => ({
                  ...p,
                  subtitles: { ...p.subtitles, backgroundOpacity: v },
                }))
              }
            />
            <SelectRow
              label="Subtitle Screen Position"
              value={subCfg.position}
              options={[
                { value: "bottom", label: "Bottom" },
                { value: "top", label: "Top" },
              ]}
              onChange={(v) =>
                updateSettings((p) => ({
                  ...p,
                  subtitles: { ...p.subtitles, position: v as "bottom" | "top" },
                }))
              }
            />
            <SliderSetting
              label="Vertical Screen Margin"
              valueLabel={`${subCfg.verticalMarginPct}%`}
              min={4}
              max={20}
              value={subCfg.verticalMarginPct}
              onChange={(v) =>
                updateSettings((p) => ({
                  ...p,
                  subtitles: { ...p.subtitles, verticalMarginPct: v },
                }))
              }
            />

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 14,
              }}
            >
              <span style={{ fontSize: 13 }}>Subtitle Text Color</span>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                {["#FFFFFF", "#FDE047", "#67E8F9", "#86EFAC"].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() =>
                      updateSettings((p) => ({
                        ...p,
                        subtitles: { ...p.subtitles, textColor: c },
                      }))
                    }
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: "50%",
                      background: c,
                      border:
                        subCfg.textColor.toUpperCase() === c
                          ? "2px solid var(--accent)"
                          : "1px solid var(--border-strong)",
                      cursor: "pointer",
                    }}
                  />
                ))}
                <input
                  type="color"
                  value={subCfg.textColor}
                  onChange={(e) =>
                    updateSettings((p) => ({
                      ...p,
                      subtitles: { ...p.subtitles, textColor: e.target.value },
                    }))
                  }
                />
              </div>
            </div>

            <SliderSetting
              label="Timing Offset (ms)"
              valueLabel={`${subCfg.timingOffsetMs > 0 ? "+" : ""}${
                subCfg.timingOffsetMs
              } ms`}
              min={-5000}
              max={5000}
              step={100}
              value={subCfg.timingOffsetMs}
              onChange={(v) =>
                updateSettings((p) => ({
                  ...p,
                  subtitles: { ...p.subtitles, timingOffsetMs: v },
                }))
              }
            />

            {/* Live Subtitle Preview */}
            <div
              style={{
                marginTop: 14,
                height: 110,
                borderRadius: "var(--radius)",
                background: "linear-gradient(135deg, #0b1329, #1e293b)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <span
                style={{
                  padding: "5px 14px",
                  borderRadius: 8,
                  background: `rgba(6, 9, 18, ${subCfg.backgroundOpacity / 100})`,
                  color: subCfg.textColor,
                  fontSize: `${subCfg.fontSizePx}px`,
                  fontWeight: 500,
                }}
              >
                Sample Subtitle Preview — 00:12.40
              </span>
            </div>
          </div>
        )}

        {tab === "shortcuts" && (
          <div
            className="surface-card"
            style={{ maxWidth: 720, padding: 20 }}
            data-shortcut-recorder={recordingAction ? "true" : undefined}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 14,
              }}
            >
              <div>
                <SectionTitle title="Customizable Keyboard Shortcuts" />
                <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: -8 }}>
                  Click any binding button and press a key combination. Shortcuts automatically
                  pause while typing inside text inputs.
                </div>
              </div>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  updateSettings((p) => ({
                    ...p,
                    shortcuts: { ...DEFAULT_SHORTCUTS },
                  }));
                  pushToast("success", "Shortcuts Restored");
                }}
              >
                Reset Shortcuts
              </button>
            </div>

            {(["Playback", "Navigation & Files", "Gamer Toolkit"] as const).map(
              (groupName) => (
                <div key={groupName} style={{ marginBottom: 18 }}>
                  <div
                    style={{
                      fontSize: 11.5,
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: "0.06em",
                      color: "var(--accent)",
                      marginBottom: 8,
                    }}
                  >
                    {groupName}
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {(
                      Object.entries(SHORTCUT_LABELS) as Array<
                        [ShortcutAction, { label: string; group: string }]
                      >
                    )
                      .filter(([, meta]) => meta.group === groupName)
                      .map(([action, meta]) => {
                        const isRec = recordingAction === action;
                        return (
                          <div
                            key={action}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              padding: "8px 12px",
                              borderRadius: "var(--radius-sm)",
                              background: "var(--input-bg)",
                              border: "1px solid var(--border-subtle)",
                            }}
                          >
                            <span style={{ fontSize: 13 }}>{meta.label}</span>
                            <button
                              type="button"
                              className={`btn ${isRec ? "btn-primary" : ""}`}
                              style={{
                                fontFamily: "var(--font-mono)",
                                fontSize: 12,
                                minWidth: 140,
                              }}
                              onClick={() =>
                                setRecordingAction(isRec ? null : action)
                              }
                            >
                              {isRec
                                ? "Press keys... (Esc)"
                                : formatShortcutCombo(settings.shortcuts[action])}
                            </button>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )
            )}
          </div>
        )}

        {tab === "storage" && (
          <div className="surface-card" style={{ maxWidth: 700, padding: 20 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 12,
              }}
            >
              <SectionTitle title="Database-less JSON Storage & Cache" />
              <button type="button" className="btn" onClick={loadStorageStats}>
                <RefreshCw size={14} />
                <span>Refresh</span>
              </button>
            </div>

            {storageSummary && (
              <>
                <div
                  style={{
                    padding: 12,
                    borderRadius: "var(--radius-sm)",
                    background: "var(--input-bg)",
                    border: "1px solid var(--border-subtle)",
                    marginBottom: 16,
                  }}
                >
                  <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                    OS Application Data Directory
                  </div>
                  <div
                    style={{
                      fontSize: 12.5,
                      fontFamily: "var(--font-mono)",
                      marginTop: 4,
                      wordBreak: "break-all",
                    }}
                  >
                    {storageSummary.appDataDir}
                  </div>
                  <button
                    type="button"
                    className="btn"
                    style={{ marginTop: 8, padding: "5px 10px", fontSize: 12 }}
                    onClick={() =>
                      revealInFolder(storageSummary.appDataDir).catch((e) =>
                        pushToast("error", "Error", extractErrorMessage(e).message)
                      )
                    }
                  >
                    <HardDrive size={13} />
                    <span>Open Storage Folder</span>
                  </button>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 18 }}>
                  {storageSummary.jsonFiles.map((jf) => (
                    <div
                      key={jf.name}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        padding: "7px 12px",
                        borderRadius: "var(--radius-sm)",
                        background: "var(--input-bg)",
                        fontSize: 12.5,
                      }}
                    >
                      <span style={{ fontFamily: "var(--font-mono)" }}>{jf.name}</span>
                      <span style={{ color: "var(--text-secondary)" }}>
                        {jf.exists ? formatBytes(jf.sizeBytes) : "Not created yet"}
                      </span>
                    </div>
                  ))}
                </div>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    paddingTop: 14,
                    borderTop: "1px solid var(--border-subtle)",
                    marginBottom: 14,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 600 }}>
                      Thumbnail Cache ({storageSummary.thumbnailCount} files •{" "}
                      {formatBytes(storageSummary.thumbnailBytes)})
                    </div>
                    <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                      Optional cached video preview thumbnails
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn"
                    onClick={async () => {
                      const freed = await clearThumbnailCache();
                      clearInMemoryThumbnails();
                      await loadStorageStats();
                      pushToast(
                        "success",
                        "Thumbnail Cache Cleared",
                        `Freed ${formatBytes(freed)}`
                      );
                    }}
                  >
                    <Trash2 size={14} />
                    <span>Clear Cache</span>
                  </button>
                </div>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    paddingTop: 14,
                    borderTop: "1px solid var(--border-subtle)",
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 600 }}>
                      Watch History & Recently Opened
                    </div>
                    <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                      Clears history.json and recent.json without touching playlists or markers
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => {
                      if (advCfg.confirmBeforeClearHistory) {
                        setConfirmClearHistOpen(true);
                      } else {
                        clearWatchHistory().then(loadStorageStats);
                      }
                    }}
                  >
                    <Trash2 size={14} />
                    <span>Clear History</span>
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {tab === "advanced" && (
          <div className="surface-card" style={{ maxWidth: 680, padding: 20 }}>
            <SectionTitle title="Advanced & Configurable Project Metadata" />
            <ToggleRow
              label="Detect Hardware Profile on Application Startup"
              checked={advCfg.hardwareAutoDetectOnStart}
              onChange={(c) =>
                updateSettings((p) => ({
                  ...p,
                  advanced: { ...p.advanced, hardwareAutoDetectOnStart: c },
                }))
              }
            />
            <ToggleRow
              label="Require Confirmation Before Clearing Watch History"
              checked={advCfg.confirmBeforeClearHistory}
              onChange={(c) =>
                updateSettings((p) => ({
                  ...p,
                  advanced: { ...p.advanced, confirmBeforeClearHistory: c },
                }))
              }
            />

            <div
              style={{
                marginTop: 18,
                paddingTop: 16,
                borderTop: "1px solid var(--border-subtle)",
                display: "flex",
                flexDirection: "column",
                gap: 10,
              }}
            >
              <div style={{ fontSize: 13, fontWeight: 650 }}>
                About Page Project Metadata (Configurable Placeholders)
              </div>
              <InputRow
                label="Developer / Credits Label"
                value={advCfg.aboutLinks.developerName}
                placeholder="Your Name or Studio"
                onChange={(v) =>
                  updateSettings((p) => ({
                    ...p,
                    advanced: {
                      ...p.advanced,
                      aboutLinks: { ...p.advanced.aboutLinks, developerName: v },
                    },
                  }))
                }
              />
              <InputRow
                label="GitHub Repository URL"
                value={advCfg.aboutLinks.githubUrl}
                placeholder="https://github.com/your-org/zai"
                onChange={(v) =>
                  updateSettings((p) => ({
                    ...p,
                    advanced: {
                      ...p.advanced,
                      aboutLinks: { ...p.advanced.aboutLinks, githubUrl: v },
                    },
                  }))
                }
              />
              <InputRow
                label="Website URL"
                value={advCfg.aboutLinks.websiteUrl}
                placeholder="https://example.com"
                onChange={(v) =>
                  updateSettings((p) => ({
                    ...p,
                    advanced: {
                      ...p.advanced,
                      aboutLinks: { ...p.advanced.aboutLinks, websiteUrl: v },
                    },
                  }))
                }
              />
              <InputRow
                label="License Information"
                value={advCfg.aboutLinks.licenseLabel}
                placeholder="e.g. MIT License / Proprietary"
                onChange={(v) =>
                  updateSettings((p) => ({
                    ...p,
                    advanced: {
                      ...p.advanced,
                      aboutLinks: { ...p.advanced.aboutLinks, licenseLabel: v },
                    },
                  }))
                }
              />
            </div>
          </div>
        )}
      </div>

      <ConfirmModal
        open={confirmResetOpen}
        title="Reset All Settings to Default?"
        description="Your appearance customizations, playback preferences, subtitle styling, and custom keyboard shortcuts will revert to factory defaults. Playlists and gameplay markers will remain untouched."
        confirmLabel="Reset Settings"
        danger
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={() => {
          setConfirmResetOpen(false);
          resetAllSettings();
        }}
      />

      <ConfirmModal
        open={confirmClearHistOpen}
        title="Clear Watch History?"
        description="This permanently clears history.json and recent.json, including saved resume positions and favorites."
        confirmLabel="Clear History"
        danger
        onCancel={() => setConfirmClearHistOpen(false)}
        onConfirm={() => {
          setConfirmClearHistOpen(false);
          clearWatchHistory().then(loadStorageStats);
        }}
      />
    </div>
  );
};

const SectionTitle: React.FC<{ title: string }> = ({ title }) => (
  <h3
    style={{
      margin: "0 0 12px",
      fontSize: 14,
      fontWeight: 650,
      letterSpacing: "-0.01em",
    }}
  >
    {title}
  </h3>
);

const SliderSetting: React.FC<{
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (val: number) => void;
}> = ({ label, valueLabel, min, max, step = 1, value, onChange }) => (
  <div style={{ marginBottom: 14 }}>
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        fontSize: 12.5,
        marginBottom: 6,
      }}
    >
      <span>{label}</span>
      <span style={{ fontFamily: "var(--font-mono)", color: "var(--text-secondary)" }}>
        {valueLabel}
      </span>
    </div>
    <input
      type="range"
      className="styled-slider"
      style={{ width: "100%" }}
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  </div>
);

const SelectRow: React.FC<{
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (val: string) => void;
}> = ({ label, value, options, onChange }) => (
  <div
    style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      marginBottom: 12,
    }}
  >
    <span style={{ fontSize: 13 }}>{label}</span>
    <select
      className="select-field"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  </div>
);

const ToggleRow: React.FC<{
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}> = ({ label, checked, onChange }) => (
  <label
    style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      padding: "7px 0",
      fontSize: 13,
      cursor: "pointer",
    }}
  >
    <span>{label}</span>
    <input
      type="checkbox"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      style={{ width: 17, height: 17, accentColor: "var(--accent)", cursor: "pointer" }}
    />
  </label>
);

const InputRow: React.FC<{
  label: string;
  value: string;
  placeholder?: string;
  onChange: (val: string) => void;
}> = ({ label, value, placeholder, onChange }) => (
  <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
    <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>{label}</span>
    <input
      className="input-field"
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
    />
  </div>
);
