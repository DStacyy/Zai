use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{Instant, UNIX_EPOCH};

use crate::models::{
    AppError, DirectoryScanResult, MediaProbeInfo, SubfolderEntry, VideoFileEntry,
};
use crate::mp4_probe::parse_mp4_header;

pub const DEFAULT_VIDEO_EXTENSIONS: [&str; 7] = [
    "mp4", "m4v", "webm", "mov", "mkv", "ogv", "avi",
];

const MAX_SCAN_FILES: usize = 25_000;
const MAX_SUBFOLDER_DEPTH: usize = 5;

fn system_time_to_ms(time: std::io::Result<std::time::SystemTime>) -> Option<u64> {
    time.ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
}

pub fn is_supported_video_extension(ext: &str, allowed_filter: Option<&[String]>) -> bool {
    let lower = ext.to_ascii_lowercase();
    if !DEFAULT_VIDEO_EXTENSIONS.contains(&lower.as_str()) {
        return false;
    }
    if let Some(filter) = allowed_filter {
        if !filter.is_empty() {
            return filter.iter().any(|f| f.trim_start_matches('.').eq_ignore_ascii_case(&lower));
        }
    }
    true
}

pub fn normalize_display_path(path: &Path) -> String {
    let raw = path.to_string_lossy().to_string();
    // Strip Windows extended-length prefix \\?\ if canonicalize produced one
    if let Some(stripped) = raw.strip_prefix(r"\\?\") {
        stripped.to_string()
    } else {
        raw
    }
}

pub fn scan_directory_entries(
    dir_path: &Path,
    include_subfolders: bool,
    allowed_extensions: Option<&[String]>,
) -> Result<DirectoryScanResult, AppError> {
    let started = Instant::now();

    if !dir_path.exists() {
        return Err(AppError::new(
            "DIR_NOT_FOUND",
            format!("Folder does not exist: {}", dir_path.display()),
        ));
    }
    if !dir_path.is_dir() {
        return Err(AppError::new(
            "NOT_A_DIRECTORY",
            format!("Path is not a directory: {}", dir_path.display()),
        ));
    }

    let canonical = fs::canonicalize(dir_path).unwrap_or_else(|_| dir_path.to_path_buf());
    let current_path = normalize_display_path(&canonical);
    let parent_path = canonical
        .parent()
        .map(normalize_display_path)
        .filter(|p| !p.is_empty() && p != &current_path);

    let mut subfolders = Vec::new();
    let mut files = Vec::new();
    let mut truncated = false;

    // Direct entries first (subfolders + top-level videos)
    let read_dir = fs::read_dir(&canonical).map_err(|e| {
        let code = if e.kind() == std::io::ErrorKind::PermissionDenied {
            "PERMISSION_DENIED"
        } else {
            "DIR_READ_ERROR"
        };
        AppError::new(code, format!("Cannot open directory '{}': {}", current_path, e))
    })?;

    for entry in read_dir.flatten() {
        let path = entry.path();
        let file_name = entry.file_name().to_string_lossy().to_string();
        if file_name.starts_with('.') {
            continue;
        }

        let meta = match entry.metadata() {
            Ok(m) => m,
            Err(_) => continue,
        };

        if meta.is_dir() {
            subfolders.push(SubfolderEntry {
                name: file_name,
                path: normalize_display_path(&path),
                modified_ms: system_time_to_ms(meta.modified()),
            });
            if include_subfolders && files.len() < MAX_SCAN_FILES {
                collect_recursive_videos(
                    &path,
                    1,
                    allowed_extensions,
                    &mut files,
                    &mut truncated,
                );
            }
        } else if meta.is_file() {
            if files.len() >= MAX_SCAN_FILES {
                truncated = true;
                continue;
            }
            if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
                if is_supported_video_extension(ext, allowed_extensions) {
                    files.push(VideoFileEntry {
                        name: file_name,
                        path: normalize_display_path(&path),
                        parent_dir: current_path.clone(),
                        extension: ext.to_ascii_lowercase(),
                        size_bytes: meta.len(),
                        modified_ms: system_time_to_ms(meta.modified()),
                        created_ms: system_time_to_ms(meta.created()),
                    });
                }
            }
        }
    }

    subfolders.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    files.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));

    let total_found = files.len();

    Ok(DirectoryScanResult {
        current_path,
        parent_path,
        subfolders,
        files,
        total_found,
        truncated,
        scan_duration_ms: started.elapsed().as_millis() as u64,
    })
}

fn collect_recursive_videos(
    dir: &Path,
    depth: usize,
    allowed_extensions: Option<&[String]>,
    out: &mut Vec<VideoFileEntry>,
    truncated: &mut bool,
) {
    if depth > MAX_SUBFOLDER_DEPTH || out.len() >= MAX_SCAN_FILES {
        return;
    }
    let entries = match fs::read_dir(dir) {
        Ok(rd) => rd,
        Err(_) => return,
    };
    let parent_str = normalize_display_path(dir);

    for entry in entries.flatten() {
        if out.len() >= MAX_SCAN_FILES {
            *truncated = true;
            return;
        }
        let name = entry.file_name().to_string_lossy().to_string();
        if name.starts_with('.') {
            continue;
        }
        let path = entry.path();
        let meta = match entry.metadata() {
            Ok(m) => m,
            Err(_) => continue,
        };
        if meta.is_dir() {
            collect_recursive_videos(&path, depth + 1, allowed_extensions, out, truncated);
        } else if meta.is_file() {
            if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
                if is_supported_video_extension(ext, allowed_extensions) {
                    out.push(VideoFileEntry {
                        name,
                        path: normalize_display_path(&path),
                        parent_dir: parent_str.clone(),
                        extension: ext.to_ascii_lowercase(),
                        size_bytes: meta.len(),
                        modified_ms: system_time_to_ms(meta.modified()),
                        created_ms: system_time_to_ms(meta.created()),
                    });
                }
            }
        }
    }
}

pub fn probe_media_file(path: &Path) -> Result<MediaProbeInfo, AppError> {
    if !path.exists() {
        return Err(AppError::new(
            "FILE_NOT_FOUND",
            format!("Video file could not be found: {}", path.display()),
        ));
    }
    let meta = fs::metadata(path).map_err(|e| {
        let code = if e.kind() == std::io::ErrorKind::PermissionDenied {
            "PERMISSION_DENIED"
        } else {
            "FILE_READ_ERROR"
        };
        AppError::new(code, format!("Unable to access file '{}': {}", path.display(), e))
    })?;

    if !meta.is_file() {
        return Err(AppError::new(
            "NOT_A_FILE",
            "Selected path is not a regular media file.",
        ));
    }

    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();

    if !DEFAULT_VIDEO_EXTENSIONS.contains(&ext.as_str()) {
        return Err(AppError::new(
            "UNSUPPORTED_FORMAT",
            format!(
                "Unsupported file extension '.{}'. Supported formats: MP4, M4V, WebM, MOV, MKV, OGV, AVI.",
                ext
            ),
        ));
    }

    let canonical = fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    let clean_path = normalize_display_path(&canonical);
    let file_name = canonical
        .file_name()
        .map(|f| f.to_string_lossy().to_string())
        .unwrap_or_default();

    let mut info = MediaProbeInfo {
        path: clean_path,
        file_name,
        extension: ext.clone(),
        size_bytes: meta.len(),
        modified_ms: system_time_to_ms(meta.modified()),
        ..Default::default()
    };

    if matches!(ext.as_str(), "mp4" | "m4v" | "mov") {
        if let Some(mp4) = parse_mp4_header(&canonical) {
            info.duration_sec = mp4.duration_sec;
            info.width = mp4.width;
            info.height = mp4.height;
            info.video_codec = mp4.video_codec;
            info.audio_codec = mp4.audio_codec;
            info.fps = mp4.fps;
            info.container_brand = mp4.container_brand;
        }
    }

    Ok(info)
}

pub fn read_subtitle_content(path: &Path) -> Result<String, AppError> {
    if !path.exists() {
        return Err(AppError::new(
            "SUBTITLE_NOT_FOUND",
            format!("Subtitle file not found: {}", path.display()),
        ));
    }
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    if ext != "srt" && ext != "vtt" {
        return Err(AppError::new(
            "UNSUPPORTED_SUBTITLE",
            "Only .srt and .vtt subtitle files are supported.",
        ));
    }
    let meta = fs::metadata(path).map_err(|e| {
        AppError::new(
            "SUBTITLE_READ_ERROR",
            format!("Unable to inspect subtitle file: {}", e),
        )
    })?;
    if meta.len() > 10 * 1024 * 1024 {
        return Err(AppError::new(
            "SUBTITLE_TOO_LARGE",
            "Subtitle file exceeds the 10 MB safety limit.",
        ));
    }
    let bytes = fs::read(path).map_err(|e| {
        AppError::new(
            "SUBTITLE_READ_ERROR",
            format!("Failed to read subtitle file: {}", e),
        )
    })?;

    // Strip UTF-8 BOM if present, fallback cleanly from Latin-1/Windows-1252 bytes if non-UTF8
    let slice = bytes.strip_prefix(&[0xEF, 0xBB, 0xBF]).unwrap_or(&bytes);
    match std::str::from_utf8(slice) {
        Ok(s) => Ok(s.to_string()),
        Err(_) => Ok(slice.iter().map(|&b| b as char).collect()),
    }
}

pub fn reveal_path_in_file_manager(target: &Path) -> Result<(), AppError> {
    if !target.exists() {
        return Err(AppError::new(
            "FILE_NOT_FOUND",
            format!("Path no longer exists on disk: {}", target.display()),
        ));
    }
    let canonical: PathBuf = fs::canonicalize(target).unwrap_or_else(|_| target.to_path_buf());
    let clean = normalize_display_path(&canonical);

    #[cfg(target_os = "windows")]
    {
        if canonical.is_file() {
            Command::new("explorer.exe")
                .arg(format!("/select,{}", clean))
                .spawn()
                .map_err(|e| {
                    AppError::new("REVEAL_ERROR", format!("Failed to open Explorer: {}", e))
                })?;
        } else {
            Command::new("explorer.exe")
                .arg(&clean)
                .spawn()
                .map_err(|e| {
                    AppError::new("REVEAL_ERROR", format!("Failed to open Explorer: {}", e))
                })?;
        }
    }

    #[cfg(target_os = "macos")]
    {
        let mut cmd = Command::new("open");
        if canonical.is_file() {
            cmd.arg("-R");
        }
        cmd.arg(&clean)
            .spawn()
            .map_err(|e| AppError::new("REVEAL_ERROR", format!("Failed to open Finder: {}", e)))?;
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let folder = if canonical.is_file() {
            canonical.parent().unwrap_or(&canonical)
        } else {
            &canonical
        };
        Command::new("xdg-open")
            .arg(folder)
            .spawn()
            .map_err(|e| {
                AppError::new(
                    "REVEAL_ERROR",
                    format!("Failed to open system file manager: {}", e),
                )
            })?;
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs::File;
    use tempfile::tempdir;

    #[test]
    fn test_large_folder_scan_handles_thousands_of_files_quickly() {
        let dir = tempdir().unwrap();
        // Create 1,200 video stubs + non-video files
        for i in 0..1200 {
            File::create(dir.path().join(format!("clip_{:04}.mp4", i))).unwrap();
        }
        File::create(dir.path().join("notes.txt")).unwrap();

        let res = scan_directory_entries(dir.path(), false, None).unwrap();
        assert_eq!(res.total_found, 1200);
        assert!(!res.truncated);
    }

    #[test]
    fn test_missing_file_returns_typed_error() {
        let dir = tempdir().unwrap();
        let err = probe_media_file(&dir.path().join("missing.mp4")).unwrap_err();
        assert_eq!(err.code, "FILE_NOT_FOUND");
    }
}
