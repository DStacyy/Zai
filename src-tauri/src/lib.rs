pub mod fs_scanner;
pub mod models;
pub mod mp4_probe;
pub mod storage;
pub mod system_info;

use std::fs;
use std::path::{Path, PathBuf};

use serde_json::Value;
use tauri::{AppHandle, Manager};

use crate::fs_scanner::{
    normalize_display_path, probe_media_file, read_subtitle_content, reveal_path_in_file_manager,
    scan_directory_entries,
};
use crate::models::{
    AppError, DirectoryScanResult, HardwareProfile, LoadJsonResponse, MediaProbeInfo,
    StorageSummary,
};
use crate::storage::{
    clear_thumbnails_in_dir, compute_storage_summary, ensure_storage_dirs, get_thumbnail_path,
    load_store_from_dir, reset_store_in_dir, save_screenshot_to_dir, save_store_to_dir,
    save_thumbnail_bytes,
};
use crate::system_info::detect_hardware_profile;

fn resolve_app_data_root(app: &AppHandle) -> Result<PathBuf, AppError> {
    let dir = app.path().app_data_dir().map_err(|e| {
        AppError::new(
            "APP_DATA_PATH_ERROR",
            format!("Unable to resolve OS application data directory: {}", e),
        )
    })?;
    let thumbs = ensure_storage_dirs(&dir)?;
    let _ = app.asset_protocol_scope().allow_directory(&thumbs, false);
    Ok(dir)
}

#[tauri::command]
fn load_json_store(app: AppHandle, store: String) -> Result<LoadJsonResponse, AppError> {
    let base = resolve_app_data_root(&app)?;
    load_store_from_dir(&base, &store)
}

#[tauri::command]
fn save_json_store(app: AppHandle, store: String, data: Value) -> Result<(), AppError> {
    let base = resolve_app_data_root(&app)?;
    save_store_to_dir(&base, &store, &data)
}

#[tauri::command]
fn reset_json_store(app: AppHandle, store: String) -> Result<(), AppError> {
    let base = resolve_app_data_root(&app)?;
    reset_store_in_dir(&base, &store)
}

#[tauri::command]
fn get_storage_summary(app: AppHandle) -> Result<StorageSummary, AppError> {
    let base = resolve_app_data_root(&app)?;
    compute_storage_summary(&base)
}

#[tauri::command]
fn scan_directory(
    app: AppHandle,
    path: String,
    include_subfolders: bool,
    extensions: Option<Vec<String>>,
) -> Result<DirectoryScanResult, AppError> {
    let dir_path = Path::new(&path);
    let result = scan_directory_entries(dir_path, include_subfolders, extensions.as_deref())?;
    let _ = app
        .asset_protocol_scope()
        .allow_directory(Path::new(&result.current_path), include_subfolders);
    Ok(result)
}

#[tauri::command]
fn prepare_media_file(app: AppHandle, path: String) -> Result<MediaProbeInfo, AppError> {
    let file_path = Path::new(&path);
    let info = probe_media_file(file_path)?;
    let _ = app
        .asset_protocol_scope()
        .allow_file(Path::new(&info.path));
    Ok(info)
}

#[tauri::command]
fn probe_batch_metadata(app: AppHandle, paths: Vec<String>) -> Vec<MediaProbeInfo> {
    paths
        .into_iter()
        .take(64)
        .filter_map(|p| {
            let path = Path::new(&p);
            let info = probe_media_file(path).ok()?;
            let _ = app.asset_protocol_scope().allow_file(Path::new(&info.path));
            Some(info)
        })
        .collect()
}

#[tauri::command]
fn load_subtitle_text(path: String) -> Result<String, AppError> {
    read_subtitle_content(Path::new(&path))
}

#[tauri::command]
fn reveal_in_folder(path: String) -> Result<(), AppError> {
    reveal_path_in_file_manager(Path::new(&path))
}

#[tauri::command]
fn get_cached_thumbnail(app: AppHandle, cache_key: String) -> Result<Option<String>, AppError> {
    let base = resolve_app_data_root(&app)?;
    let maybe_path = get_thumbnail_path(&base, &cache_key)?;
    if let Some(p) = maybe_path {
        let _ = app.asset_protocol_scope().allow_file(&p);
        Ok(Some(normalize_display_path(&p)))
    } else {
        Ok(None)
    }
}

#[tauri::command]
fn save_cached_thumbnail(
    app: AppHandle,
    cache_key: String,
    data_url: String,
) -> Result<String, AppError> {
    let base = resolve_app_data_root(&app)?;
    let saved = save_thumbnail_bytes(&base, &cache_key, &data_url)?;
    let _ = app.asset_protocol_scope().allow_file(&saved);
    Ok(normalize_display_path(&saved))
}

#[tauri::command]
fn clear_thumbnail_cache(app: AppHandle) -> Result<u64, AppError> {
    let base = resolve_app_data_root(&app)?;
    clear_thumbnails_in_dir(&base)
}

#[tauri::command]
fn save_screenshot(
    target_dir: String,
    suggested_name: String,
    data_url: String,
) -> Result<String, AppError> {
    let saved = save_screenshot_to_dir(Path::new(&target_dir), &suggested_name, &data_url)?;
    Ok(normalize_display_path(&saved))
}

#[tauri::command]
fn export_markers_sidecar(sidecar_path: String, data: Value) -> Result<String, AppError> {
    let target = Path::new(&sidecar_path);
    let ext_ok = sidecar_path.to_ascii_lowercase().ends_with(".json");
    if !ext_ok {
        return Err(AppError::new(
            "INVALID_SIDECAR_PATH",
            "Sidecar marker export file must have a .json extension.",
        ));
    }
    let payload = serde_json::to_vec_pretty(&data).map_err(|e| {
        AppError::new("SERIALIZE_ERROR", format!("Failed to encode markers JSON: {}", e))
    })?;
    fs::write(target, payload).map_err(|e| {
        AppError::new(
            "SIDECAR_WRITE_ERROR",
            format!("Failed to write sidecar markers file: {}", e),
        )
    })?;
    Ok(normalize_display_path(target))
}

#[tauri::command]
fn import_markers_sidecar(sidecar_path: String) -> Result<Value, AppError> {
    let target = Path::new(&sidecar_path);
    if !target.exists() {
        return Err(AppError::new(
            "SIDECAR_NOT_FOUND",
            "Sidecar markers JSON file could not be found.",
        ));
    }
    let raw = fs::read_to_string(target).map_err(|e| {
        AppError::new(
            "SIDECAR_READ_ERROR",
            format!("Failed to read sidecar markers file: {}", e),
        )
    })?;
    serde_json::from_str::<Value>(&raw).map_err(|e| {
        AppError::new(
            "SIDECAR_PARSE_ERROR",
            format!("Invalid sidecar markers JSON format: {}", e),
        )
    })
}

#[tauri::command]
fn get_hardware_profile() -> HardwareProfile {
    detect_hardware_profile()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let handle = app.handle().clone();
            let _ = resolve_app_data_root(&handle);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load_json_store,
            save_json_store,
            reset_json_store,
            get_storage_summary,
            scan_directory,
            prepare_media_file,
            probe_batch_metadata,
            load_subtitle_text,
            reveal_in_folder,
            get_cached_thumbnail,
            save_cached_thumbnail,
            clear_thumbnail_cache,
            save_screenshot,
            export_markers_sidecar,
            import_markers_sidecar,
            get_hardware_profile
        ])
        .run(tauri::generate_context!())
        .expect("error while running Zai application");
}
