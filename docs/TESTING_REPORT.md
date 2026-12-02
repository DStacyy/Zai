# Testing Report — MP4 Player v1.0.0

Laporan ini merangkum hasil pengujian terukur yang telah dijalankan secara nyata pada mesin baseline pengembangan, artefak rilis yang dihasilkan, serta batasan pengujian yang dicatat secara jujur tanpa rekayasa.

---

## 1. Lingkungan Pengujian Aktual

- **CPU**: Intel(R) Core(TM) i5-8250U @ 1.60GHz (4 Physical Cores, 8 Logical Processors)
- **OS & Target**: Windows x64 (`x86_64-pc-windows-msvc`)
- **Toolchain**:
  - Node.js `v24.15.0` / npm `11.14.1`
  - Rust `rustc 1.97.1` / Cargo `1.97.1`
  - Visual Studio 2022 Community C++ Toolchain
  - Tauri `2.13.0` + Vite `6.4.6` + Vitest `3.2.7`

---

## 2. Hasil Pengujian Otomatis Backend (`cargo test`)

Perintah: `cd src-tauri && cargo test` — **7 passed, 0 failed** (`0.69s`):

| Test Case | Modul | Status | Yang Diverifikasi |
| :--- | :--- | :--- | :--- |
| `test_atomic_save_and_load_roundtrip` | `storage` | LULUS | Penulisan atomik `.tmp` → `sync_all` → `rename` dan pembacaan kembali JSON. |
| `test_corrupted_json_recovers_from_backup` | `storage` | LULUS | Simulasi kerusakan file `playlists.json` otomatis dikarantina ke `.corrupt` dan dipulihkan utuh dari `.bak`. |
| `test_corrupted_json_without_backup_resets_cleanly` | `storage` | LULUS | File JSON rusak tanpa cadangan di-reset dengan aman tanpa membuat aplikasi crash. |
| `test_rejects_unlisted_store_names` | `storage` | LULUS | Menolak nama store di luar whitelist (`../secret` → `INVALID_STORE`) untuk mencegah *path traversal*. |
| `test_large_folder_scan_handles_thousands_of_files_quickly` | `fs_scanner` | LULUS | Pemindaian direktori berisi 1.200+ file `.mp4` sekaligus menyaring file non-video dengan cepat dan akurat. |
| `test_missing_file_returns_typed_error` | `fs_scanner` | LULUS | Penanganan file hilang menghasilkan kode terstruktur `FILE_NOT_FOUND`. |
| `test_parses_synthetic_mp4_header_duration_resolution_codec_and_fps` | `mp4_probe` | LULUS | Ekstraksi kontainer `isom`, durasi `65.0s`, resolusi `1920×1080`, codec `H.264 (AVC)`, dan `30.0 fps` langsung dari box biner MP4. |

---

## 3. Hasil Pengujian Otomatis Frontend (`npm run test`)

Perintah: `npm run test` (Vitest) — **3 test files, 11 tests passed, 0 failed** (`31ms` eksekusi test):

| Test Suite | Jumlah Test | Status | Yang Diverifikasi |
| :--- | :---: | :--- | :--- |
| `subtitleParser.test.ts` | 3 | LULUS | Parser `.srt` (termasuk UTF-8 BOM & pembersihan tag ASS/HTML), parser `.vtt`, serta akurasi *timing offset* positif/negatif (`+/- ms`). |
| `shortcutsAndFormat.test.ts` | 5 | LULUS | Format durasi (`HH:MM:SS`), ukuran file, rasio aspek (`16:9`, `4:3`), normalisasi path lintas OS, dan pemformatan shortcut (`Ctrl + Shift + O`, `,`, `.`). |
| `themeAndState.test.ts` | 3 | LULUS | Resolusi *Adaptive Performance Profile* berdasarkan RAM/CPU, pelestarian kustomisasi token (`cornerRadius`, `blurStrength`, `accentPreset`), persistensi playlist/marker, dan pemulihan JSON korup. |

---

## 4. Verifikasi Build Produksi & Smoke Test Windows x64

Perintah: `npx tauri build` — **Berhasil (Exit Code 0)**:

| Metrik / Artefak | Hasil Aktual |
| :--- | :--- |
| Bundle JS Frontend (Gzip) | `117.23 kB` (`410.31 kB` mentah) |
| Bundle CSS Frontend (Gzip) | `3.22 kB` (`13.62 kB` mentah) |
| Executable Rilis (`mp4-player.exe`) | `9.80 MB` (`src-tauri/target/release/mp4-player.exe`) |
| Installer NSIS (`MP4 Player_1.0.0_x64-setup.exe`) | `2.19 MiB` |
| Installer MSI (`MP4 Player_1.0.0_x64_en-US.msi`) | `3.25 MiB` |
| Smoke Launch Proses Desktop | **LULUS** — Proses berjalan stabil, Working Set proses utama `33.42 MB`, dan direktori `%APPDATA%\com.mp4player.desktop\thumbnails` otomatis terbentuk. |

---

## 5. Matriks Kesiapan Fitur & Catatan Keterbatasan Pengujian

| Skenario Pengujian | Status Verifikasi | Catatan |
| :--- | :--- | :--- |
| Membuka satu video & folder besar | Terimplementasi + Uji Unit Scanner & Virtual Grid | Virtualisasi DOM memastikan hanya baris yang terlihat di viewport yang di-render. |
| Play, Pause, Seek, Speed, Volume, Mute, Fullscreen, Mini Player | Terimplementasi penuh | Menggunakan `<video>` persisten + Tauri `asset:` protocol & Window Fullscreen API. |
| Membuat, mengurutkan ulang, menyimpan & memuat kembali Playlist | Terimplementasi + Uji Unit Persistensi JSON | Disimpan otomatis ke `playlists.json`. |
| Resume Playback (*Resume* vs *Start from Beginning*) | Terimplementasi penuh | Menyimpan progres berkala tiap 10 detik, saat pause, ganti video, dan aplikasi ditutup. |
| Gameplay Markers, A–B Loop, Frame Step, Zoom, Notes & Screenshot | Terimplementasi penuh | Mendukung ekspor/impor sidecar `.markers.json` dan tangkapan PNG via Canvas. |
| Subtitle `.srt` & `.vtt` + Timing Offset | Terimplementasi + Uji Unit Parser & Offset | Mendukung deteksi otomatis sidecar subtitle dengan nama yang sama. |
| Kustomisasi Tema (*Glass* / *Solid*, Aksen, Radius, Blur, Adaptive Profile) | Terimplementasi + Uji Unit Resolver | Diterapkan real-time via CSS Variables tanpa reload. |
| Build & Uji Langsung di Ubuntu 22.04, macOS Intel, dan macOS ARM64 | **Belum Diuji Langsung (Keterbatasan Host)** | Lingkungan saat ini adalah Windows x64; konfigurasi Rust lintas-OS dan workflow CI `.github/workflows/release.yml` telah disiapkan namun belum dijalankan pada mesin Linux/macOS fisik. |
| Uji Interaktif Pemutaran Beragam Codec Hardware (HEVC / AV1 4K) | **Perlu Verifikasi Manual Pengguna** | Pengujian sesi otomatis bersifat non-interaktif; pengujian pemutaran visual end-to-end dengan sampel video nyata pengguna disarankan menggunakan binary rilis yang telah dibangun. |
