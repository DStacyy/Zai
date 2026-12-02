# Installation & Build Guide

Dokumen ini menjelaskan cara menyiapkan lingkungan pengembangan, menjalankan aplikasi, dan membangun installer/binary untuk target platform desktop.

---

## 1. Persyaratan Sistem Pengguna Akhir

- **Baseline Perangkat Keras Minimum yang Disarankan**:
  - CPU: Dual-core / Quad-core x64 atau ARM64 (dirancang dan dioptimalkan pada kelas Intel Core i5-8250U)
  - RAM: 4 GB minimum (8 GB direkomendasikan)
  - GPU: GPU terintegrasi (mis. Intel UHD Graphics 620) dengan dukungan WebView modern
- **Sistem Operasi Target**:
  - Windows 10 / 11 (x64) — menggunakan Microsoft Edge WebView2
  - Ubuntu Linux 22.04 LTS atau lebih baru (x64) — menggunakan WebKitGTK 4.1
  - macOS 12+ Intel (x64) & Apple Silicon (ARM64) — menggunakan WKWebView

---

## 2. Persyaratan Lingkungan Pengembangan (Build from Source)

1. **Node.js** `v20+` (diuji dengan `v24.15.0`) dan `npm`.
2. **Rust** `1.77+` (diuji dengan `rustc 1.97.1`).
3. **Dependensi Native per OS**:
   - **Windows**:
     - Visual Studio 2022 Community / Build Tools dengan workload *Desktop development with C++*
     - WebView2 Runtime (sudah terpasang secara bawaan di Windows 10 terbaru & Windows 11)
   - **Ubuntu 22.04+**:
     ```bash
     sudo apt update
     sudo apt install -y libwebkit2gtk-4.1-dev build-essential curl wget file \
       libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev patchelf
     ```
   - **macOS**:
     ```bash
     xcode-select --install
     ```

---

## 3. Menjalankan Mode Pengembangan

```bash
cd mp4-player
npm install
npm run tauri dev
```

Untuk memeriksa kompilasi TypeScript dan bundel frontend saja:
```bash
npm run build
```

---

## 4. Membangun Binary & Installer Produksi

### A. Windows x64 (Lokal)
```bash
npm run tauri build -- --target x86_64-pc-windows-msvc
```
Hasil build tersedia pada:
- Executable mandiri: `src-tauri/target/x86_64-pc-windows-msvc/release/zai.exe` (atau `src-tauri/target/release/zai.exe` bila dibangun menggunakan host default)
- Installer NSIS / MSI: `src-tauri/target/.../release/bundle/`

### B. Ubuntu Linux 22.04+ x64 (Harus dijalankan di host/runner Linux)
```bash
npm run tauri build -- --target x86_64-unknown-linux-gnu
```
Menghasilkan `.deb`, `.rpm`, dan `.AppImage` di dalam `src-tauri/target/x86_64-unknown-linux-gnu/release/bundle/`.

### C. macOS Intel x64 & Apple Silicon ARM64 (Harus dijalankan di host/runner macOS)
```bash
# Apple Silicon (ARM64)
rustup target add aarch64-apple-darwin
npm run tauri build -- --target aarch64-apple-darwin

# Intel (x64)
rustup target add x86_64-apple-darwin
npm run tauri build -- --target x86_64-apple-darwin
```

> [!NOTE]
> Tauri 2 memerlukan toolchain native masing-masing OS untuk memaketkan bundle desktop (NSIS/MSI di Windows, AppImage/DEB di Linux, APP/DMG di macOS). Proyek ini menyertakan konfigurasi GitHub Actions otomatis di `.github/workflows/release.yml` untuk membangun keempat target tersebut secara paralel.
