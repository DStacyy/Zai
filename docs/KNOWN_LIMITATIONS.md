# Known Limitations

Dokumen ini mencatat keterbatasan teknis secara transparan sesuai arsitektur *WebView-first* dan *database-less* pada tahap rilis v1.0.0.

---

## 1. Kompatibilitas Codec Bergantung pada OS WebView

Aplikasi menggunakan **HTML5 Video API** bawaan WebView sistem operasi tanpa membundel FFmpeg atau codec pihak ketiga berukuran besar:
- **Windows (`WebView2` / Chromium)**: mendukung sangat baik `MP4 (H.264/AVC + AAC, MP3, Opus)` serta `WebM (VP8/VP9/AV1)`. Dukungan `H.265 (HEVC)` bergantung pada apakah ekstensi *HEVC Video Extensions* terpasang di Windows dan dukungan GPU perangkat.
- **macOS (`WKWebView`)**: mendukung native `H.264` dan `HEVC` pada kontainer MP4/MOV, namun memiliki dukungan terbatas untuk kontainer `.mkv` atau `.avi`.
- **Linux (`WebKitGTK`)**: kompatibilitas codec bergantung pada paket plugin `GStreamer` (`gst-plugins-good`, `gst-plugins-bad`, `gst-libav`) yang terpasang pada distribusi pengguna.

Jika codec tidak didukung, aplikasi tidak akan hang melainkan menampilkan kode dan penjelasan error secara eksplisit (`UNSUPPORTED_CODEC` / `MEDIA_ERR_DECODE`).

---

## 2. Presisi Frame-by-Frame Stepping

HTML5 Video API tidak menyediakan API *frame-index* tingkat decoder melainkan berbasis properti `currentTime` (detik *floating-point*):
- Aplikasi menghitung durasi 1 frame menggunakan nilai `FPS` asli dari header MP4 (`stts`/`mdhd`), atau menggunakan fallback FPS yang dapat diatur pengguna (`24`/`25`/`30`/`60` fps) bila file bukan MP4 standar.
- Pada video dengan *Variable Frame Rate (VFR)* atau jarak *keyframe (GOP)* yang sangat panjang di beberapa WebView, loncatan satu frame dapat mengalami pembulatan ke frame terdekat.

---

## 3. Subtitle Eksternal vs Embedded Subtitle Tracks

- Sistem subtitle v1.0.0 mendukung penuh file subtitle lokal eksternal berformat **`.srt`** dan **`.vtt`** (baik muat otomatis bila bernama sama maupun muat manual), lengkap dengan *timing offset* dan kustomisasi visual.
- Trek subtitle yang tertanam di dalam kontainer `.mkv` atau `.mp4` (`mov_text` / `PGS` / `ASS` internal) belum diekstrak secara otomatis karena membutuhkan demuxer media khusus.

---

## 4. Cakupan Pengujian Lintas Platform

- Build dan pengujian eksekusi langsung pada tahap ini dilakukan dan diverifikasi secara nyata pada lingkungan **Windows x64** (`Intel Core i5-8250U`).
- Konfigurasi build untuk **Ubuntu Linux 22.04+ x64**, **macOS Intel x64**, dan **macOS Apple Silicon ARM64** telah disiapkan secara lengkap melalui kode Rust lintas-OS (`#[cfg(target_os = ...)]`) dan workflow GitHub Actions (`.github/workflows/release.yml`), namun belum dikompilasi dan diuji langsung pada mesin fisik Linux/macOS dari dalam lingkungan pengembangan Windows ini.
