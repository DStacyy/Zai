use std::fs::{self, File};
use std::io::Write;
use std::path::{Path, PathBuf};

use base64::Engine;
use serde_json::Value;

use crate::models::{AppError, LoadJsonResponse, StorageFileStat, StorageSummary};

pub const ALLOWED_STORES: [&str; 6] = [
    "settings",
    "history",
    "playlists",
    "recent",
    "markers",
    "notes",
];

pub fn validate_store_name(store: &str) -> Result<&'static str, AppError> {
    ALLOWED_STORES
        .iter()
        .copied()
        .find(|allowed| *allowed == store)
        .ok_or_else(|| {
            AppError::new(
                "INVALID_STORE",
                format!("Unsupported JSON store name: '{}'", store),
            )
        })
}

pub fn ensure_storage_dirs(base_dir: &Path) -> Result<PathBuf, AppError> {
    fs::create_dir_all(base_dir).map_err(|e| {
        AppError::new(
            "STORAGE_DIR_ERROR",
            format!("Failed to create app data directory: {}", e),
        )
    })?;
    let thumbs = base_dir.join("thumbnails");
    fs::create_dir_all(&thumbs).map_err(|e| {
        AppError::new(
            "THUMBNAIL_DIR_ERROR",
            format!("Failed to create thumbnails cache directory: {}", e),
        )
    })?;
    Ok(thumbs)
}

fn store_paths(base_dir: &Path, store: &str) -> (PathBuf, PathBuf, PathBuf) {
    let main_path = base_dir.join(format!("{}.json", store));
    let tmp_path = base_dir.join(format!("{}.json.tmp", store));
    let bak_path = base_dir.join(format!("{}.json.bak", store));
    (main_path, tmp_path, bak_path)
}

pub fn load_store_from_dir(base_dir: &Path, store: &str) -> Result<LoadJsonResponse, AppError> {
    let valid_store = validate_store_name(store)?;
    ensure_storage_dirs(base_dir)?;
    let (main_path, _tmp_path, bak_path) = store_paths(base_dir, valid_store);

    if !main_path.exists() {
        if bak_path.exists() {
            if let Ok(raw_bak) = fs::read_to_string(&bak_path) {
                if let Ok(parsed_bak) = serde_json::from_str::<Value>(&raw_bak) {
                    let _ = fs::copy(&bak_path, &main_path);
                    return Ok(LoadJsonResponse {
                        store: valid_store.to_string(),
                        data: parsed_bak,
                        status: "recovered_from_backup".to_string(),
                        message: Some(format!(
                            "Recovered {}.json from backup copy.",
                            valid_store
                        )),
                    });
                }
            }
        }

        return Ok(LoadJsonResponse {
            store: valid_store.to_string(),
            data: Value::Null,
            status: "empty".to_string(),
            message: None,
        });
    }

    match fs::read_to_string(&main_path) {
        Ok(raw) => match serde_json::from_str::<Value>(&raw) {
            Ok(parsed) => Ok(LoadJsonResponse {
                store: valid_store.to_string(),
                data: parsed,
                status: "ok".to_string(),
                message: None,
            }),
            Err(parse_err) => {
                // Quarantine corrupted file
                let corrupt_path = base_dir.join(format!("{}.json.corrupt", valid_store));
                let _ = fs::copy(&main_path, &corrupt_path);

                // Attempt recovery from .bak
                if bak_path.exists() {
                    if let Ok(raw_bak) = fs::read_to_string(&bak_path) {
                        if let Ok(parsed_bak) = serde_json::from_str::<Value>(&raw_bak) {
                            let _ = fs::copy(&bak_path, &main_path);
                            return Ok(LoadJsonResponse {
                                store: valid_store.to_string(),
                                data: parsed_bak,
                                status: "recovered_from_backup".to_string(),
                                message: Some(format!(
                                    "{}.json was corrupted ({}) and restored from backup.",
                                    valid_store, parse_err
                                )),
                            });
                        }
                    }
                }

                // Reset safely to default so app stays functional
                let _ = fs::remove_file(&main_path);
                Ok(LoadJsonResponse {
                    store: valid_store.to_string(),
                    data: Value::Null,
                    status: "corrupted_reset".to_string(),
                    message: Some(format!(
                        "{}.json was corrupted and has been safely reset (quarantined as {}.json.corrupt).",
                        valid_store, valid_store
                    )),
                })
            }
        },
        Err(io_err) => Err(AppError::new(
            "STORAGE_READ_ERROR",
            format!("Unable to read {}.json: {}", valid_store, io_err),
        )),
    }
}

pub fn save_store_to_dir(base_dir: &Path, store: &str, data: &Value) -> Result<(), AppError> {
    let valid_store = validate_store_name(store)?;
    if !(data.is_object() || data.is_array()) {
        return Err(AppError::new(
            "INVALID_JSON_ROOT",
            "Root JSON payload must be an object or array.",
        ));
    }

    ensure_storage_dirs(base_dir)?;
    let (main_path, tmp_path, bak_path) = store_paths(base_dir, valid_store);

    let serialized = serde_json::to_vec_pretty(data).map_err(|e| {
        AppError::new(
            "SERIALIZE_ERROR",
            format!("Failed to serialize {}.json: {}", valid_store, e),
        )
    })?;

    {
        let mut tmp_file = File::create(&tmp_path).map_err(|e| {
            AppError::new(
                "STORAGE_WRITE_ERROR",
                format!("Failed to create temporary file for {}.json: {}", valid_store, e),
            )
        })?;
        tmp_file.write_all(&serialized).map_err(|e| {
            AppError::new(
                "STORAGE_WRITE_ERROR",
                format!("Failed to write temporary data for {}.json: {}", valid_store, e),
            )
        })?;
        tmp_file.sync_all().map_err(|e| {
            AppError::new(
                "STORAGE_SYNC_ERROR",
                format!("Failed to flush {}.json to disk: {}", valid_store, e),
            )
        })?;
    }

    // Preserve previous valid file as backup before atomic replacement
    if main_path.exists() {
        if let Ok(existing_raw) = fs::read_to_string(&main_path) {
            if serde_json::from_str::<Value>(&existing_raw).is_ok() {
                let _ = fs::copy(&main_path, &bak_path);
            }
        }
    }

    fs::rename(&tmp_path, &main_path).map_err(|e| {
        AppError::new(
            "STORAGE_RENAME_ERROR",
            format!("Failed to finalize {}.json atomically: {}", valid_store, e),
        )
    })?;

    Ok(())
}

pub fn reset_store_in_dir(base_dir: &Path, store: &str) -> Result<(), AppError> {
    if store == "all" {
        for s in ALLOWED_STORES {
            let (main_path, tmp_path, bak_path) = store_paths(base_dir, s);
            let _ = fs::remove_file(main_path);
            let _ = fs::remove_file(tmp_path);
            let _ = fs::remove_file(bak_path);
        }
        return Ok(());
    }

    let valid_store = validate_store_name(store)?;
    let (main_path, tmp_path, bak_path) = store_paths(base_dir, valid_store);
    let _ = fs::remove_file(main_path);
    let _ = fs::remove_file(tmp_path);
    let _ = fs::remove_file(bak_path);
    Ok(())
}

pub fn compute_storage_summary(base_dir: &Path) -> Result<StorageSummary, AppError> {
    let thumbs_dir = ensure_storage_dirs(base_dir)?;
    let mut json_files = Vec::with_capacity(ALLOWED_STORES.len());

    for store in ALLOWED_STORES {
        let path = base_dir.join(format!("{}.json", store));
        let (exists, size_bytes) = match fs::metadata(&path) {
            Ok(meta) => (true, meta.len()),
            Err(_) => (false, 0),
        };
        json_files.push(StorageFileStat {
            name: format!("{}.json", store),
            size_bytes,
            exists,
        });
    }

    let mut thumbnail_count = 0usize;
    let mut thumbnail_bytes = 0u64;
    if let Ok(entries) = fs::read_dir(&thumbs_dir) {
        for entry in entries.flatten() {
            if let Ok(meta) = entry.metadata() {
                if meta.is_file() {
                    thumbnail_count += 1;
                    thumbnail_bytes += meta.len();
                }
            }
        }
    }

    Ok(StorageSummary {
        app_data_dir: base_dir.to_string_lossy().to_string(),
        thumbnails_dir: thumbs_dir.to_string_lossy().to_string(),
        json_files,
        thumbnail_count,
        thumbnail_bytes,
    })
}

pub fn sanitize_cache_key(raw: &str) -> String {
    // Deterministic FNV-1a 64-bit hash so any path length/characters map safely to a short hex filename
    let mut hash: u64 = 0xcbf29ce484222325;
    for b in raw.as_bytes() {
        hash ^= *b as u64;
        hash = hash.wrapping_mul(0x100000001b3);
    }
    format!("thumb_{:016x}.jpg", hash)
}

pub fn get_thumbnail_path(base_dir: &Path, cache_key: &str) -> Result<Option<PathBuf>, AppError> {
    let thumbs_dir = ensure_storage_dirs(base_dir)?;
    let file_name = sanitize_cache_key(cache_key);
    let full = thumbs_dir.join(file_name);
    if full.exists() {
        Ok(Some(full))
    } else {
        Ok(None)
    }
}

pub fn decode_data_url_bytes(data_url: &str) -> Result<Vec<u8>, AppError> {
    let encoded = match data_url.find(',') {
        Some(idx) => &data_url[idx + 1..],
        None => data_url,
    };
    base64::engine::general_purpose::STANDARD
        .decode(encoded.trim())
        .map_err(|e| AppError::new("BASE64_DECODE_ERROR", format!("Invalid image payload: {}", e)))
}

pub fn save_thumbnail_bytes(
    base_dir: &Path,
    cache_key: &str,
    data_url: &str,
) -> Result<PathBuf, AppError> {
    let thumbs_dir = ensure_storage_dirs(base_dir)?;
    let bytes = decode_data_url_bytes(data_url)?;
    if bytes.is_empty() || bytes.len() > 5 * 1024 * 1024 {
        return Err(AppError::new(
            "THUMBNAIL_SIZE_ERROR",
            "Thumbnail payload is empty or exceeds 5 MB limit.",
        ));
    }
    let file_name = sanitize_cache_key(cache_key);
    let target = thumbs_dir.join(&file_name);
    let tmp = thumbs_dir.join(format!("{}.tmp", file_name));
    fs::write(&tmp, &bytes).map_err(|e| {
        AppError::new(
            "THUMBNAIL_WRITE_ERROR",
            format!("Failed writing thumbnail cache: {}", e),
        )
    })?;
    fs::rename(&tmp, &target).map_err(|e| {
        AppError::new(
            "THUMBNAIL_WRITE_ERROR",
            format!("Failed finalizing thumbnail cache: {}", e),
        )
    })?;
    Ok(target)
}

pub fn clear_thumbnails_in_dir(base_dir: &Path) -> Result<u64, AppError> {
    let thumbs_dir = ensure_storage_dirs(base_dir)?;
    let mut freed = 0u64;
    if let Ok(entries) = fs::read_dir(&thumbs_dir) {
        for entry in entries.flatten() {
            if let Ok(meta) = entry.metadata() {
                if meta.is_file() {
                    let len = meta.len();
                    if fs::remove_file(entry.path()).is_ok() {
                        freed += len;
                    }
                }
            }
        }
    }
    Ok(freed)
}

pub fn save_screenshot_to_dir(
    target_dir: &Path,
    suggested_name: &str,
    data_url: &str,
) -> Result<PathBuf, AppError> {
    if !target_dir.exists() || !target_dir.is_dir() {
        return Err(AppError::new(
            "INVALID_TARGET_DIR",
            "Selected screenshot destination folder does not exist.",
        ));
    }
    let bytes = decode_data_url_bytes(data_url)?;
    if bytes.is_empty() || bytes.len() > 35 * 1024 * 1024 {
        return Err(AppError::new(
            "SCREENSHOT_SIZE_ERROR",
            "Screenshot image payload is invalid or exceeds 35 MB.",
        ));
    }

    // Sanitize filename carefully (prevent directory traversal)
    let clean_stem: String = suggested_name
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || c == '-' || c == '_' || c == '.' || c == ' ' {
                c
            } else {
                '_'
            }
        })
        .collect::<String>()
        .trim()
        .trim_matches('.')
        .to_string();

    let base_name = if clean_stem.is_empty() {
        "frame_capture.png".to_string()
    } else if clean_stem.to_lowercase().ends_with(".png")
        || clean_stem.to_lowercase().ends_with(".jpg")
    {
        clean_stem
    } else {
        format!("{}.png", clean_stem)
    };

    let mut candidate = target_dir.join(&base_name);
    if candidate.exists() {
        let stem = Path::new(&base_name)
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("capture");
        let ext = Path::new(&base_name)
            .extension()
            .and_then(|s| s.to_str())
            .unwrap_or("png");
        for i in 1..1000 {
            let next = target_dir.join(format!("{}_{}.{}", stem, i, ext));
            if !next.exists() {
                candidate = next;
                break;
            }
        }
    }

    fs::write(&candidate, &bytes).map_err(|e| {
        AppError::new(
            "SCREENSHOT_WRITE_ERROR",
            format!("Failed to write screenshot file: {}", e),
        )
    })?;

    Ok(candidate)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use tempfile::tempdir;

    #[test]
    fn test_atomic_save_and_load_roundtrip() {
        let dir = tempdir().unwrap();
        let payload = json!({ "theme": "dark", "volume": 0.85 });
        save_store_to_dir(dir.path(), "settings", &payload).unwrap();

        let loaded = load_store_from_dir(dir.path(), "settings").unwrap();
        assert_eq!(loaded.status, "ok");
        assert_eq!(loaded.data["theme"], "dark");
    }

    #[test]
    fn test_corrupted_json_recovers_from_backup() {
        let dir = tempdir().unwrap();
        let v1 = json!({ "playlists": [{ "id": "p1", "name": "Favorites" }] });
        let v2 = json!({ "playlists": [{ "id": "p1", "name": "Favorites" }, { "id": "p2", "name": "Clips" }] });

        // First save creates playlists.json; second save creates playlists.json.bak with v1
        save_store_to_dir(dir.path(), "playlists", &v1).unwrap();
        save_store_to_dir(dir.path(), "playlists", &v2).unwrap();

        // Corrupt the main file manually
        fs::write(dir.path().join("playlists.json"), b"{ broken json !!!").unwrap();

        let recovered = load_store_from_dir(dir.path(), "playlists").unwrap();
        assert_eq!(recovered.status, "recovered_from_backup");
        assert_eq!(recovered.data["playlists"][0]["name"], "Favorites");
        assert!(dir.path().join("playlists.json.corrupt").exists());
    }

    #[test]
    fn test_corrupted_json_without_backup_resets_cleanly() {
        let dir = tempdir().unwrap();
        fs::write(dir.path().join("markers.json"), b"not-valid-json").unwrap();

        let res = load_store_from_dir(dir.path(), "markers").unwrap();
        assert_eq!(res.status, "corrupted_reset");
        assert!(res.data.is_null());
    }

    #[test]
    fn test_rejects_unlisted_store_names() {
        let dir = tempdir().unwrap();
        let err = load_store_from_dir(dir.path(), "../secret").unwrap_err();
        assert_eq!(err.code, "INVALID_STORE");
    }
}
