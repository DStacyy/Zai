# Zai — Modern Adaptive Local Desktop Video Player (Tauri 2)

**Zai** adalah aplikasi pemutar video MP4 lokal untuk desktop yang modern, minimalis, ringan, dan berjalan **100% secara lokal tanpa database** (*database-less architecture*). Aplikasi ini dibangun menggunakan **Tauri 2**, **Rust**, **React 19**, **TypeScript**, dan **Vite**, dengan penyimpanan berbasis file **JSON atomik** di direktori data aplikasi sistem operasi.

---

## Fitur Utama

### 1. Pemutaran Video Lokal & Mini Player
- Pemutaran langsung file lokal (`.mp4`, `.m4v`, `.webm`, `.mov`, `.mkv`, `.ogv`, `.avi` sesuai dukungan codec WebView OS) tanpa menyalin atau mengimpor video ke dalam aplikasi.
- Kontrol lengkap: Play/Pause, Seek bar interaktif dengan pratinjau waktu, Volume & Mute, Kecepatan putar (`0.25x` – `2.0x`), Repeat (`Off` / `All` / `One`), Shuffle, Previous/Next, dan Fullscreen.
- **In-App Mini Player**: tetap menonton video secara mulus di pojok aplikasi saat menjelajahi *Library*, menyusun *Playlist*, atau mengatur kustomisasi tema.
- **Panel Informasi Video**: menampilkan nama file, lokasi, durasi, resolusi & rasio aspek, ukuran file, container/format, serta deteksi codec video/audio (`H.264`, `HEVC`, `AV1`, `AAC`, `Opus`, dll.) dan FPS langsung dari header MP4 tanpa ketergantungan FFmpeg.
- **Resume Playback & History**: menyimpan posisi terakhir secara efisien dan menampilkan pilihan **Resume** atau **Start from Beginning** ketika video dibuka kembali.

### 2. File Browser Tervirtualisasi (Pengganti Library Import)
- Buka folder mana pun secara instan tanpa indeks database permanen.
- Navigasi subfolder & folder induk, *Quick Access*, *Recently Played*, dan *Favorites*.
- **Virtualized Grid & List View**: tetap responsif saat membuka folder berisi ribuan file video karena hanya me-render kartu yang tampak di layar.
- Pencarian instan, filter ekstensi, pengurutan (*Name*, *Date Modified*, *File Size*, *Date Added*), pratinjau thumbnail bertahap (*concurrency-bounded*) dengan cache disk opsional, serta menu konteks aman (*Open in Folder*, *Remove from View* tanpa menghapus file asli).

### 3. Manajemen Playlist (JSON)
- Buat, ubah nama, dan hapus playlist dengan konfirmasi aman.
- Tambah banyak video sekaligus, hapus item, dan urutkan ulang melalui **Drag-and-Drop**.
- Hitung total video dan akumulasi durasi playlist secara otomatis.

### 4. Gamer Toolkit Terintegrasi
- **Gameplay Markers**: tandai momen penting (*Highlight*, *Clutch*, *Funny*, *Achievement*, *Strategy*, *Custom*) lengkap dengan titik warna interaktif di timeline, tooltip pratinjau, filter kategori, navigasi *Prev/Next Marker*, serta fitur ekspor/impor sidecar `<video>.markers.json`.
- **A–B Loop**: ulangi segmen latihan atau analisis gameplay secara presisi dengan indikator visual di timeline.
- **Frame-by-Frame Stepping**: maju/mundur per frame untuk analisis detail saat video dijeda.
- **Timeline Zoom (`1x` – `8x`)**: perbesar skala timeline di sekitar posisi putar untuk scrubbing yang akurat.
- **Timestamp Notes & Clip Range Bookmarks**: simpan catatan waktu atau rentang klip.
- **Frame Capture (Screenshot)**: tangkap frame resolusi asli ke file `.png` di folder pilihan pengguna.

### 5. Sistem Subtitle Lokal (`.srt` & `.vtt`)
- Deteksi otomatis subtitle sidecar dengan nama file yang sama atau muat manual file `.srt`/`.vtt`.
- Kustomisasi ukuran font, warna teks, opasitas latar belakang, posisi layar (*Top* / *Bottom*), dan *Timing Offset* (`+/- ms`) secara real-time.

### 6. Sistem Desain Adaptif & Kustomisasi Penuh
- Dua identitas visual utama: **Rounded Glass** (glassmorphism lembut terkendali) dan **Classic Solid** (permukaan solid tegas bebas blur).
- Mode warna **Dark**, **Light**, dan **Follow System**.
- 7 warna aksen bawaan (*Violet*, *Blue*, *Teal*, *Amber*, *Rose*, *Slate*, *Coral*) + pemilih warna heksadesimal kustom.
- Kustomisasi langsung berbasis CSS Variables: *Corner Radius*, *Transparency*, *Blur Strength*, *Shadow Intensity*, *Animation Intensity*, ukuran thumbnail, kerapatan grid, dan ukuran kontrol player.
- **Adaptive Performance Profiles**: *Balanced*, *Performance*, *Visual*, *Adaptive* (rekomendasi sekali jalan berdasarkan deteksi CPU & RAM tanpa *polling* latar belakang), dan *Custom*.

---

## Teknologi Inti

| Lapisan | Teknologi |
| :--- | :--- |
| Desktop Framework | Tauri 2 (`protocol-asset`, `tauri-plugin-dialog`, minimal capabilities) |
| Backend | Rust 2021 (`serde`, `serde_json`, `sysinfo`, custom ISO-BMFF MP4 header parser) |
| Frontend | React 19 + TypeScript 5 + Vite 6 |
| Styling | Modular CSS + Live CSS Variables Design Tokens |
| Icons | `lucide-react` |
| Persistence | Atomic JSON Files (`.tmp` write + `sync_all` + `.bak` recovery, tanpa database) |
| Testing | Cargo Rust Unit Tests + Vitest |

---

## Memulai Cepat (Development & Build)

### Prasyarat
- **Node.js** `>= 20` dan `npm`
- **Rust Toolchain** (`stable`, melalui `rustup`)
- Dependensi platform Tauri 2:
  - **Windows 10/11 x64**: Microsoft Visual Studio C++ Build Tools & WebView2 Runtime
  - **Ubuntu Linux 22.04+ x64**: `libwebkit2gtk-4.1-dev`, `build-essential`, `libssl-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`
  - **macOS (Intel x64 / Apple Silicon ARM64)**: Xcode Command Line Tools

### Instalasi & Menjalankan Mode Pengembangan
```bash
cd mp4-player
npm install
npm run tauri dev
```

### Menjalankan Pengujian Otomatis
```bash
# Uji unit frontend (Vitest)
npm run test

# Uji unit backend Rust (termasuk pemulihan JSON korup & pemindaian ribuan file)
cd src-tauri && cargo test
```

### Build Produksi Desktop
```bash
npm run tauri build
```
Untuk build lintas platform (*Windows x64*, *Ubuntu 22.04+ x64*, *macOS Intel x64*, dan *macOS Apple Silicon ARM64*), tersedia workflow CI siap pakai di [`.github/workflows/release.yml`](.github/workflows/release.yml).

---

## Dokumentasi Lengkap

- [Panduan Instalasi & Build Lintas Platform](docs/INSTALLATION.md)
- [Panduan Pengguna Lengkap](docs/USER_GUIDE.md)
- [Dokumentasi Arsitektur & Penyimpanan JSON](docs/ARCHITECTURE.md)
- [Daftar Pintasan Keyboard (Shortcuts)](docs/SHORTCUTS.md)
- [Keterbatasan Teknis yang Diketahui (Known Limitations)](docs/KNOWN_LIMITATIONS.md)
- [Laporan Pengujian (Testing Report)](docs/TESTING_REPORT.md)

---

## Kredit & Lisensi

- **Developer / Credits**: *Placeholder — dapat dikonfigurasi melalui `Settings → Advanced` atau diperbarui sebelum publikasi resmi.*
- **Lisensi**: *Placeholder — tentukan lisensi proyek (mis. MIT / Apache-2.0) sebelum rilis publik.*
