import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  DirectoryScanResult,
  HardwareProfile,
  MediaProbeInfo,
  StorageSummary,
} from "../types/app";

export type StoreName =
  | "settings"
  | "history"
  | "playlists"
  | "recent"
  | "markers"
  | "notes";

export interface LoadJsonResponse<T = unknown> {
  store: StoreName;
  data: T | null;
  status: "ok" | "empty" | "recovered_from_backup" | "corrupted_reset";
  message?: string | null;
}

export interface BackendAppError {
  code: string;
  message: string;
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function toAssetUrl(filePath: string): string {
  if (!filePath) return "";
  if (
    filePath.startsWith("blob:") ||
    filePath.startsWith("data:") ||
    filePath.startsWith("http://") ||
    filePath.startsWith("https://") ||
    filePath.startsWith("asset:")
  ) {
    return filePath;
  }
  if (isTauriRuntime()) {
    return convertFileSrc(filePath);
  }
  return filePath;
}

export function extractErrorMessage(err: unknown): BackendAppError {
  if (err && typeof err === "object") {
    const maybe = err as Record<string, unknown>;
    if (typeof maybe.code === "string" && typeof maybe.message === "string") {
      return { code: maybe.code, message: maybe.message };
    }
    if (typeof maybe.message === "string") {
      return { code: "UNKNOWN_ERROR", message: maybe.message };
    }
  }
  if (typeof err === "string") {
    return { code: "BACKEND_ERROR", message: err };
  }
  return { code: "UNKNOWN_ERROR", message: "An unexpected error occurred." };
}

export async function loadJsonStore<T>(store: StoreName): Promise<LoadJsonResponse<T>> {
  if (!isTauriRuntime()) {
    const raw = localStorage.getItem(`mp4player_${store}`);
    if (!raw) return { store, data: null, status: "empty" };
    try {
      return { store, data: JSON.parse(raw) as T, status: "ok" };
    } catch {
      localStorage.removeItem(`mp4player_${store}`);
      return {
        store,
        data: null,
        status: "corrupted_reset",
        message: `${store}.json in browser fallback was corrupted and reset.`,
      };
    }
  }
  return invoke<LoadJsonResponse<T>>("load_json_store", { store });
}

export async function saveJsonStore<T>(store: StoreName, data: T): Promise<void> {
  if (!isTauriRuntime()) {
    localStorage.setItem(`mp4player_${store}`, JSON.stringify(data));
    return;
  }
  await invoke("save_json_store", { store, data });
}

export async function resetJsonStore(store: StoreName | "all"): Promise<void> {
  if (!isTauriRuntime()) {
    if (store === "all") {
      (["settings", "history", "playlists", "recent", "markers", "notes"] as StoreName[]).forEach(
        (s) => localStorage.removeItem(`mp4player_${s}`)
      );
    } else {
      localStorage.removeItem(`mp4player_${store}`);
    }
    return;
  }
  await invoke("reset_json_store", { store });
}

export async function getStorageSummary(): Promise<StorageSummary> {
  if (!isTauriRuntime()) {
    return {
      appDataDir: "Browser LocalStorage (Dev Preview)",
      thumbnailsDir: "In-Memory Cache",
      jsonFiles: ["settings", "history", "playlists", "recent", "markers", "notes"].map((n) => {
        const val = localStorage.getItem(`mp4player_${n}`);
        return {
          name: `${n}.json`,
          exists: Boolean(val),
          sizeBytes: val ? new Blob([val]).size : 0,
        };
      }),
      thumbnailCount: 0,
      thumbnailBytes: 0,
    };
  }
  return invoke<StorageSummary>("get_storage_summary");
}

export async function scanDirectory(
  path: string,
  includeSubfolders = false,
  extensions?: string[]
): Promise<DirectoryScanResult> {
  return invoke<DirectoryScanResult>("scan_directory", {
    path,
    includeSubfolders,
    extensions: extensions && extensions.length > 0 ? extensions : null,
  });
}

export async function prepareMediaFile(path: string): Promise<MediaProbeInfo> {
  return invoke<MediaProbeInfo>("prepare_media_file", { path });
}

export async function probeBatchMetadata(paths: string[]): Promise<MediaProbeInfo[]> {
  if (!isTauriRuntime() || paths.length === 0) return [];
  return invoke<MediaProbeInfo[]>("probe_batch_metadata", { paths });
}

export async function loadSubtitleText(path: string): Promise<string> {
  return invoke<string>("load_subtitle_text", { path });
}

export async function revealInFolder(path: string): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("reveal_in_folder", { path });
}

export async function getCachedThumbnail(cacheKey: string): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  return invoke<string | null>("get_cached_thumbnail", { cacheKey });
}

export async function saveCachedThumbnail(
  cacheKey: string,
  dataUrl: string
): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  return invoke<string>("save_cached_thumbnail", { cacheKey, dataUrl });
}

export async function clearThumbnailCache(): Promise<number> {
  if (!isTauriRuntime()) return 0;
  return invoke<number>("clear_thumbnail_cache");
}

export async function saveScreenshotFile(
  targetDir: string,
  suggestedName: string,
  dataUrl: string
): Promise<string> {
  return invoke<string>("save_screenshot", {
    targetDir,
    suggestedName,
    dataUrl,
  });
}

export async function exportMarkersSidecar(
  sidecarPath: string,
  data: unknown
): Promise<string> {
  return invoke<string>("export_markers_sidecar", { sidecarPath, data });
}

export async function importMarkersSidecar(sidecarPath: string): Promise<unknown> {
  return invoke<unknown>("import_markers_sidecar", { sidecarPath });
}

export async function getHardwareProfile(): Promise<HardwareProfile> {
  let gpuRenderer: string | undefined;
  try {
    const canvas = document.createElement("canvas");
    const gl =
      (canvas.getContext("webgl") as WebGLRenderingContext | null) ||
      (canvas.getContext("experimental-webgl") as WebGLRenderingContext | null);
    if (gl) {
      const debugInfo = gl.getExtension("WEBGL_debug_renderer_info");
      if (debugInfo) {
        const raw = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
        if (typeof raw === "string") {
          // Clean up ANGLE wrapper string if present, e.g. "ANGLE (Intel, Intel(R) UHD Graphics 620 ...)"
          const angleMatch = raw.match(/ANGLE \([^,]+,\s*([^,(]+)/i);
          gpuRenderer = angleMatch ? angleMatch[1].trim() : raw.trim();
        }
      }
    }
  } catch {
    // Ignore WebGL probe errors
  }

  if (!isTauriRuntime()) {
    return {
      cpuBrand: "Desktop Processor",
      physicalCores: navigator.hardwareConcurrency ? Math.max(2, navigator.hardwareConcurrency / 2) : 4,
      logicalCores: navigator.hardwareConcurrency || 8,
      totalRamBytes: 8 * 1024 * 1024 * 1024,
      totalRamGb: 8,
      osName: "windows",
      arch: "x86_64",
      recommendedProfile: "balanced",
      reason: "Balanced visual quality and playback efficiency recommended for your device.",
      gpuRenderer,
    };
  }

  const hw = await invoke<HardwareProfile>("get_hardware_profile");
  return { ...hw, gpuRenderer };
}

export async function pickVideoFiles(multiple = false): Promise<string[]> {
  if (!isTauriRuntime()) return [];
  const selected = await open({
    multiple,
    directory: false,
    title: multiple ? "Select Video Files" : "Open Video File",
    filters: [
      {
        name: "Video Files",
        extensions: ["mp4", "m4v", "webm", "mov", "mkv", "ogv", "avi"],
      },
    ],
  });
  if (!selected) return [];
  return Array.isArray(selected) ? selected : [selected];
}

export async function pickFolder(title = "Open Video Folder"): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const selected = await open({
    directory: true,
    multiple: false,
    title,
  });
  if (!selected || Array.isArray(selected)) return null;
  return selected;
}

export async function pickSubtitleFile(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const selected = await open({
    directory: false,
    multiple: false,
    title: "Load Subtitle (.srt, .vtt)",
    filters: [{ name: "Subtitles", extensions: ["srt", "vtt"] }],
  });
  if (!selected || Array.isArray(selected)) return null;
  return selected;
}

export async function pickSaveJsonPath(defaultFileName: string): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  return save({
    title: "Export Markers Sidecar JSON",
    defaultPath: defaultFileName,
    filters: [{ name: "JSON File", extensions: ["json"] }],
  });
}

export async function pickOpenJsonPath(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const selected = await open({
    directory: false,
    multiple: false,
    title: "Import Markers Sidecar JSON",
    filters: [{ name: "JSON File", extensions: ["json"] }],
  });
  if (!selected || Array.isArray(selected)) return null;
  return selected;
}

export async function toggleAppFullscreen(): Promise<boolean> {
  if (!isTauriRuntime()) {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
      return true;
    } else {
      await document.exitFullscreen();
      return false;
    }
  }
  const win = getCurrentWindow();
  const current = await win.isFullscreen();
  await win.setFullscreen(!current);
  return !current;
}

export async function isAppFullscreen(): Promise<boolean> {
  if (!isTauriRuntime()) {
    return Boolean(document.fullscreenElement);
  }
  return getCurrentWindow().isFullscreen();
}
