use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;

#[derive(Debug, Default, Clone)]
pub struct Mp4HeaderSummary {
    pub container_brand: Option<String>,
    pub duration_sec: Option<f64>,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub video_codec: Option<String>,
    pub audio_codec: Option<String>,
    pub fps: Option<f64>,
}

fn read_u32_be(buf: &[u8]) -> u32 {
    u32::from_be_bytes([buf[0], buf[1], buf[2], buf[3]])
}

fn read_u64_be(buf: &[u8]) -> u64 {
    u64::from_be_bytes([
        buf[0], buf[1], buf[2], buf[3], buf[4], buf[5], buf[6], buf[7],
    ])
}

fn map_video_fourcc(fourcc: &[u8; 4]) -> Option<&'static str> {
    match fourcc {
        b"avc1" | b"avc3" => Some("H.264 (AVC)"),
        b"hev1" | b"hvc1" => Some("H.265 (HEVC)"),
        b"av01" => Some("AV1"),
        b"vp09" => Some("VP9"),
        b"vp08" => Some("VP8"),
        b"mp4v" => Some("MPEG-4 Visual"),
        _ => None,
    }
}

fn map_audio_fourcc(fourcc: &[u8; 4]) -> Option<&'static str> {
    match fourcc {
        b"mp4a" => Some("AAC"),
        b"Opus" | b"opus" => Some("Opus"),
        b"ac-3" => Some("AC-3"),
        b"ec-3" => Some("E-AC-3"),
        b"fLaC" | b"flac" => Some("FLAC"),
        b".mp3" | b"mp3 " => Some("MP3"),
        b"alac" => Some("ALAC"),
        _ => None,
    }
}

#[derive(Default)]
struct TrackParseContext {
    handler_type: Option<[u8; 4]>,
    mdhd_timescale: Option<u32>,
    mdhd_duration: Option<u64>,
    sample_count: u64,
    total_sample_delta: u64,
    tkhd_width: Option<u32>,
    tkhd_height: Option<u32>,
}

pub fn parse_mp4_header(path: &Path) -> Option<Mp4HeaderSummary> {
    let mut file = File::open(path).ok()?;
    let file_len = file.metadata().ok()?.len();
    if file_len < 16 {
        return None;
    }

    let mut summary = Mp4HeaderSummary::default();
    parse_boxes(&mut file, 0, file_len, &mut summary, None, 0);

    if summary.duration_sec.is_none()
        && summary.video_codec.is_none()
        && summary.width.is_none()
        && summary.container_brand.is_none()
    {
        return None;
    }

    Some(summary)
}

fn parse_boxes(
    file: &mut File,
    start: u64,
    end: u64,
    summary: &mut Mp4HeaderSummary,
    mut track_ctx: Option<&mut TrackParseContext>,
    depth: u8,
) {
    if depth > 10 || start >= end {
        return;
    }

    let mut pos = start;
    while pos + 8 <= end {
        if file.seek(SeekFrom::Start(pos)).is_err() {
            break;
        }
        let mut header = [0u8; 8];
        if file.read_exact(&mut header).is_err() {
            break;
        }

        let size32 = read_u32_be(&header[0..4]) as u64;
        let box_type: [u8; 4] = [header[4], header[5], header[6], header[7]];
        let mut header_len = 8u64;

        let box_size = if size32 == 1 {
            if pos + 16 > end {
                break;
            }
            let mut ext = [0u8; 8];
            if file.read_exact(&mut ext).is_err() {
                break;
            }
            header_len = 16;
            read_u64_be(&ext)
        } else if size32 == 0 {
            end - pos
        } else {
            size32
        };

        if box_size < header_len || pos.saturating_add(box_size) > end {
            break;
        }

        let payload_start = pos + header_len;
        let box_end = pos + box_size;

        match &box_type {
            b"ftyp" => {
                if box_end - payload_start >= 4 {
                    let mut brand = [0u8; 4];
                    if file.read_exact(&mut brand).is_ok() {
                        let s = String::from_utf8_lossy(&brand).trim().to_string();
                        if !s.is_empty() {
                            summary.container_brand = Some(s);
                        }
                    }
                }
            }
            b"moov" | b"mdia" | b"minf" | b"stbl" => {
                parse_boxes(
                    file,
                    payload_start,
                    box_end,
                    summary,
                    track_ctx.as_deref_mut(),
                    depth + 1,
                );
            }
            b"trak" => {
                let mut local_track = TrackParseContext::default();
                parse_boxes(
                    file,
                    payload_start,
                    box_end,
                    summary,
                    Some(&mut local_track),
                    depth + 1,
                );
                if local_track.handler_type == Some(*b"vide") {
                    if summary.width.is_none() {
                        summary.width = local_track.tkhd_width;
                        summary.height = local_track.tkhd_height;
                    }
                    if summary.fps.is_none() {
                        if let Some(ts) = local_track.mdhd_timescale {
                            if ts > 0 && local_track.sample_count > 1 {
                                let dur = local_track
                                    .mdhd_duration
                                    .filter(|d| *d > 0)
                                    .unwrap_or(local_track.total_sample_delta);
                                if dur > 0 {
                                    let fps =
                                        (local_track.sample_count as f64 * ts as f64) / dur as f64;
                                    if fps > 1.0 && fps <= 480.0 {
                                        summary.fps = Some((fps * 100.0).round() / 100.0);
                                    }
                                }
                            }
                        }
                    }
                }
            }
            b"mvhd" => {
                parse_mvhd(file, box_end - payload_start, summary);
            }
            b"tkhd" => {
                if let Some(ctx) = track_ctx.as_deref_mut() {
                    parse_tkhd(file, box_end - payload_start, ctx);
                }
            }
            b"mdhd" => {
                if let Some(ctx) = track_ctx.as_deref_mut() {
                    parse_mdhd(file, box_end - payload_start, ctx);
                }
            }
            b"hdlr" => {
                if let Some(ctx) = track_ctx.as_deref_mut() {
                    if box_end - payload_start >= 12 {
                        let mut buf = [0u8; 12];
                        if file.read_exact(&mut buf).is_ok() {
                            ctx.handler_type = Some([buf[8], buf[9], buf[10], buf[11]]);
                        }
                    }
                }
            }
            b"stsd" => {
                parse_stsd(file, box_end - payload_start, summary, track_ctx.as_deref());
            }
            b"stts" => {
                if let Some(ctx) = track_ctx.as_deref_mut() {
                    parse_stts(file, box_end - payload_start, ctx);
                }
            }
            _ => {}
        }

        pos = box_end;
    }
}

fn parse_mvhd(file: &mut File, len: u64, summary: &mut Mp4HeaderSummary) {
    if len < 20 {
        return;
    }
    let mut ver_flags = [0u8; 4];
    if file.read_exact(&mut ver_flags).is_err() {
        return;
    }
    let version = ver_flags[0];
    if version == 0 && len >= 20 {
        let mut buf = [0u8; 16];
        if file.read_exact(&mut buf).is_ok() {
            let timescale = read_u32_be(&buf[8..12]);
            let duration = read_u32_be(&buf[12..16]) as u64;
            if timescale > 0 && duration > 0 {
                summary.duration_sec = Some(duration as f64 / timescale as f64);
            }
        }
    } else if version == 1 && len >= 32 {
        let mut buf = [0u8; 28];
        if file.read_exact(&mut buf).is_ok() {
            let timescale = read_u32_be(&buf[16..20]);
            let duration = read_u64_be(&buf[20..28]);
            if timescale > 0 && duration > 0 {
                summary.duration_sec = Some(duration as f64 / timescale as f64);
            }
        }
    }
}

fn parse_tkhd(file: &mut File, len: u64, ctx: &mut TrackParseContext) {
    if len < 84 {
        return;
    }
    let mut ver_flags = [0u8; 4];
    if file.read_exact(&mut ver_flags).is_err() {
        return;
    }
    let version = ver_flags[0];
    let skip = if version == 1 { 96 - 4 - 8 } else { 84 - 4 - 8 };
    if len < (skip + 12) as u64 {
        return;
    }
    if file.seek(SeekFrom::Current(skip as i64)).is_ok() {
        let mut dims = [0u8; 8];
        if file.read_exact(&mut dims).is_ok() {
            // 16.16 fixed-point
            let w = read_u32_be(&dims[0..4]) >> 16;
            let h = read_u32_be(&dims[4..8]) >> 16;
            if w > 0 && h > 0 {
                ctx.tkhd_width = Some(w);
                ctx.tkhd_height = Some(h);
            }
        }
    }
}

fn parse_mdhd(file: &mut File, len: u64, ctx: &mut TrackParseContext) {
    if len < 20 {
        return;
    }
    let mut ver_flags = [0u8; 4];
    if file.read_exact(&mut ver_flags).is_err() {
        return;
    }
    let version = ver_flags[0];
    if version == 0 && len >= 20 {
        let mut buf = [0u8; 16];
        if file.read_exact(&mut buf).is_ok() {
            ctx.mdhd_timescale = Some(read_u32_be(&buf[8..12]));
            ctx.mdhd_duration = Some(read_u32_be(&buf[12..16]) as u64);
        }
    } else if version == 1 && len >= 32 {
        let mut buf = [0u8; 28];
        if file.read_exact(&mut buf).is_ok() {
            ctx.mdhd_timescale = Some(read_u32_be(&buf[16..20]));
            ctx.mdhd_duration = Some(read_u64_be(&buf[20..28]));
        }
    }
}

fn parse_stsd(
    file: &mut File,
    len: u64,
    summary: &mut Mp4HeaderSummary,
    ctx: Option<&TrackParseContext>,
) {
    if len < 16 {
        return;
    }
    let mut header = [0u8; 16];
    if file.read_exact(&mut header).is_err() {
        return;
    }
    let entry_count = read_u32_be(&header[4..8]);
    if entry_count == 0 {
        return;
    }
    let sample_fourcc: [u8; 4] = [header[12], header[13], header[14], header[15]];
    let handler = ctx.and_then(|c| c.handler_type);

    if handler == Some(*b"vide") || map_video_fourcc(&sample_fourcc).is_some() {
        if summary.video_codec.is_none() {
            let label = map_video_fourcc(&sample_fourcc)
                .map(|s| s.to_string())
                .unwrap_or_else(|| String::from_utf8_lossy(&sample_fourcc).trim().to_string());
            if !label.is_empty() {
                summary.video_codec = Some(label);
            }
        }
        // VisualSampleEntry stores width/height at offset 24..28 bytes after the 8-byte sample entry header
        if len >= 16 + 28 {
            let mut rest = [0u8; 28];
            if file.read_exact(&mut rest).is_ok() {
                let w = u16::from_be_bytes([rest[24], rest[25]]) as u32;
                let h = u16::from_be_bytes([rest[26], rest[27]]) as u32;
                if w > 0 && h > 0 {
                    summary.width = Some(w);
                    summary.height = Some(h);
                }
            }
        }
    } else if handler == Some(*b"soun") || map_audio_fourcc(&sample_fourcc).is_some() {
        if summary.audio_codec.is_none() {
            let label = map_audio_fourcc(&sample_fourcc)
                .map(|s| s.to_string())
                .unwrap_or_else(|| String::from_utf8_lossy(&sample_fourcc).trim().to_string());
            if !label.is_empty() {
                summary.audio_codec = Some(label);
            }
        }
    }
}

fn parse_stts(file: &mut File, len: u64, ctx: &mut TrackParseContext) {
    if len < 8 {
        return;
    }
    let mut hdr = [0u8; 8];
    if file.read_exact(&mut hdr).is_err() {
        return;
    }
    let entry_count = read_u32_be(&hdr[4..8]).min(50_000);
    let max_entries = ((len - 8) / 8).min(entry_count as u64);
    let mut entry_buf = [0u8; 8];
    for _ in 0..max_entries {
        if file.read_exact(&mut entry_buf).is_err() {
            break;
        }
        let count = read_u32_be(&entry_buf[0..4]) as u64;
        let delta = read_u32_be(&entry_buf[4..8]) as u64;
        ctx.sample_count = ctx.sample_count.saturating_add(count);
        ctx.total_sample_delta = ctx
            .total_sample_delta
            .saturating_add(count.saturating_mul(delta));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use tempfile::NamedTempFile;

    fn make_box(fourcc: &[u8; 4], payload: &[u8]) -> Vec<u8> {
        let len = (8 + payload.len()) as u32;
        let mut out = Vec::with_capacity(len as usize);
        out.extend_from_slice(&len.to_be_bytes());
        out.extend_from_slice(fourcc);
        out.extend_from_slice(payload);
        out
    }

    #[test]
    fn test_parses_synthetic_mp4_header_duration_resolution_codec_and_fps() {
        // ftyp box: brand "isom"
        let mut ftyp_payload = Vec::new();
        ftyp_payload.extend_from_slice(b"isom");
        ftyp_payload.extend_from_slice(&0u32.to_be_bytes());
        let ftyp = make_box(b"ftyp", &ftyp_payload);

        // mvhd v0: timescale 1000, duration 65000 (65.0s)
        let mut mvhd_payload = vec![0u8; 20];
        mvhd_payload[12..16].copy_from_slice(&1000u32.to_be_bytes());
        mvhd_payload[16..20].copy_from_slice(&65000u32.to_be_bytes());
        let mvhd = make_box(b"mvhd", &mvhd_payload);

        // video trak: hdlr("vide") + mdhd(timescale 30000, dur 60000) + stsd("avc1", 1920x1080) + stts(60 samples, delta 1000 => 30 fps)
        let mut hdlr_payload = vec![0u8; 12];
        hdlr_payload[8..12].copy_from_slice(b"vide");
        let hdlr = make_box(b"hdlr", &hdlr_payload);

        let mut mdhd_payload = vec![0u8; 20];
        mdhd_payload[12..16].copy_from_slice(&30000u32.to_be_bytes());
        mdhd_payload[16..20].copy_from_slice(&60000u32.to_be_bytes());
        let mdhd = make_box(b"mdhd", &mdhd_payload);

        let mut stsd_payload = vec![0u8; 44];
        stsd_payload[4..8].copy_from_slice(&1u32.to_be_bytes()); // entry_count = 1
        stsd_payload[8..12].copy_from_slice(&36u32.to_be_bytes()); // sample entry size
        stsd_payload[12..16].copy_from_slice(b"avc1");
        stsd_payload[40..42].copy_from_slice(&1920u16.to_be_bytes());
        stsd_payload[42..44].copy_from_slice(&1080u16.to_be_bytes());
        let stsd = make_box(b"stsd", &stsd_payload);

        let mut stts_payload = Vec::new();
        stts_payload.extend_from_slice(&0u32.to_be_bytes()); // version+flags
        stts_payload.extend_from_slice(&1u32.to_be_bytes()); // 1 entry
        stts_payload.extend_from_slice(&60u32.to_be_bytes()); // 60 frames
        stts_payload.extend_from_slice(&1000u32.to_be_bytes()); // 1000 ticks/frame
        let stts = make_box(b"stts", &stts_payload);

        let mut stbl_payload = Vec::new();
        stbl_payload.extend_from_slice(&stsd);
        stbl_payload.extend_from_slice(&stts);
        let stbl = make_box(b"stbl", &stbl_payload);
        let minf = make_box(b"minf", &stbl);

        let mut mdia_payload = Vec::new();
        mdia_payload.extend_from_slice(&mdhd);
        mdia_payload.extend_from_slice(&hdlr);
        mdia_payload.extend_from_slice(&minf);
        let mdia = make_box(b"mdia", &mdia_payload);
        let trak = make_box(b"trak", &mdia);

        let mut moov_payload = Vec::new();
        moov_payload.extend_from_slice(&mvhd);
        moov_payload.extend_from_slice(&trak);
        let moov = make_box(b"moov", &moov_payload);

        let mut tmp = NamedTempFile::new().unwrap();
        tmp.write_all(&ftyp).unwrap();
        tmp.write_all(&moov).unwrap();
        tmp.flush().unwrap();

        let parsed = parse_mp4_header(tmp.path()).expect("should parse synthetic MP4");
        assert_eq!(parsed.container_brand.as_deref(), Some("isom"));
        assert_eq!(parsed.duration_sec, Some(65.0));
        assert_eq!(parsed.width, Some(1920));
        assert_eq!(parsed.height, Some(1080));
        assert_eq!(parsed.video_codec.as_deref(), Some("H.264 (AVC)"));
        assert_eq!(parsed.fps, Some(30.0));
    }
}

