# Architecture Documentation

Dokumen ini menjelaskan keputusan arsitektur perangkat lunak, aliran data antara frontend dan backend Rust, mekanisme keamanan filesystem, serta desain penyimpanan JSON tanpa database pada **Zai**.

---

## 1. Prinsip Arsitektur Utama

1. **100% Lokal & Database-less**: tidak menggunakan SQLite, IndexedDB permanen, maupun server eksternal. Seluruh konfigurasi dan data pengguna disimpan dalam 6 file JSON terstruktur di direktori data aplikasi OS.
2. **Zero-Import Media Access**: aplikasi tidak menyalin file video dan tidak membangun indeks katalog global di latar belakang. Pemindaian folder terjadi hanya ketika pengguna membuka atau menyegarkan folder.
3. **Minimal Privilege & Explicit Path Authorization**: konfigurasi `tauri.conf.json` memulai `assetProtocol.scope` dalam keadaan kosong (`[]`). Backend Rust hanya mengizinkan path file/folder ke `asset_protocol_scope` setelah divalidasi atau dipilih secara eksplisit oleh pengguna.
4. **Efisiensi Perangkat Kelas Menengah**: dirancang agar ringan pada perangkat sekelas Intel Core i5-8250U + RAM 8 GB + Intel UHD Graphics 620 — tanpa *polling* berkala di latar belakang, konversi FFmpeg berat, atau perenderan ribuan node DOM sekaligus.

---

## 2. Diagram Lapisan Sistem

```mermaid
flowchart TB
    subgraph UI["React 19 + TypeScript Frontend (src/)"]
        Shell["App.tsx + Sidebar + ToastContainer"]
        Ctx["AppContext (In-Memory State + Debounced/Throttled Persistence)"]
        Stage["PlayerStage (Persistent HTML5 Video + TimelineBar + SubtitleOverlay)"]
        Browser["LibraryPage (Viewport-Virtualized Grid & List)"]
        PL["PlaylistPage (Drag-and-Drop Reorder)"]
        Cfg["SettingsPage + useThemeSync (Live CSS Variables)"]
    end

    subgraph Bridge["Tauri 2 IPC & Asset Streaming"]
        Invoke["Typed invoke() Commands"]
        AssetProto["Tauri Asset Protocol (HTTP 206 Range Streaming)"]
    end

    subgraph Rust["Rust Backend (src-tauri/src/)"]
        Lib["lib.rs (Command Handlers & Dynamic Scope Gate)"]
        Store["storage.rs (Atomic .tmp -> rename + .bak Recovery)"]
        Scan["fs_scanner.rs (Bounded Directory Reader & Safe Explorer Reveal)"]
        Probe["mp4_probe.rs (Zero-Copy ISO-BMFF Header Box Reader)"]
        HW["system_info.rs (One-Shot CPU/RAM Capability Probe)"]
    end

    Shell --> Ctx
    Ctx --> Stage
    Ctx --> Browser
    Ctx --> PL
    Ctx --> Cfg
    Stage --> AssetProto
    Ctx --> Invoke
    Browser --> Invoke
    Invoke --> Lib
    Lib --> Store
    Lib --> Scan
    Scan --> Probe
    Lib --> HW
```

---

## 3. Skema Penyimpanan JSON & Penulisan Atomik

Lokasi direktori penyimpanan ditentukan menggunakan `app.path().app_data_dir()` milik Tauri 2:
- **Windows**: `%APPDATA%\com.zai.player\`
- **Linux**: `~/.local/share/com.zai.player/`
- **macOS**: `~/Library/Application Support/com.zai.player/`

### Daftar File Data
| File | Tanggung Jawab | Frekuensi Tulis |
| :--- | :--- | :--- |
| `settings.json` | Preferensi tema, kustomisasi UI, profil performa, pengaturan subtitle, dan peta shortcut. | *Debounced* 400 ms saat berubah. |
| `history.json` | Posisi terakhir, durasi, persentase progres, status selesai, jumlah putar, dan tanda *Favorite* per path video. | Interval 10 detik saat aktif memutar, langsung saat *pause*, ganti video, atau tutup aplikasi. |
| `recent.json` | Riwayat terurut video (maks. 40) dan folder (maks. 25) yang terakhir dibuka. | *Debounced* 500 ms saat membuka item baru. |
| `playlists.json` | Daftar playlist dan urutan item video di dalamnya. | *Debounced* 400 ms saat playlist diubah. |
| `markers.json` | Gameplay markers per video (juga mendukung ekspor/impor file sidecar `<video>.markers.json`). | *Debounced* 400 ms saat marker ditambah/diedit/dihapus. |
| `notes.json` | Catatan waktu (*Timestamp Notes*) dan *Clip Range Bookmarks* per video. | *Debounced* 400 ms saat berubah. |
| `thumbnails/` | Cache opsional gambar JPEG kecil (`thumb_<fnv1a64>.jpg`) agar pembukaan ulang folder terasa instan. | Saat thumbnail pertama kali dibuat (jika opsi cache aktif); dapat dibersihkan kapan saja. |

### Protokol Ketahanan Korupsi File (`storage.rs`)
1. Nama store divalidasi terhadap *whitelist* ketat (`ALLOWED_STORES`) sehingga bebas dari celah *path traversal*.
2. Saat menulis:
   - Data diserialisasi ke `<store>.json.tmp` lalu dipanggil `File::sync_all()` untuk memastikan byte benar-benar tertulis ke media penyimpanan.
   - Jika `<store>.json` sebelumnya ada dan valid, salinannya disimpan ke `<store>.json.bak`.
   - `<store>.json.tmp` dipindahkan secara atomik ke `<store>.json` menggunakan `std::fs::rename`.
3. Saat membaca:
   - Jika `<store>.json` rusak/terpotong (mis. akibat mati listrik mendadak), file rusak dikarantina ke `<store>.json.corrupt`.
   - Backend otomatis memulihkan data dari `<store>.json.bak` bila tersedia, atau mereset store terkait ke kondisi awal tanpa menghentikan aplikasi, lalu menampilkan notifikasi pemulihan ke pengguna.

---

## 4. Parser Header MP4 Native (`mp4_probe.rs`)

Tanpa menyertakan binary FFmpeg berukuran puluhan megabyte, modul `mp4_probe.rs` membaca struktur kontainer ISO Base Media File Format (`ftyp`, `moov`, `mvhd`, `trak`, `tkhd`, `mdhd`, `hdlr`, `stsd`, `stts`) hanya dengan melakukan `Seek` melewati blok data video besar (`mdat`) dalam waktu kurang dari 1 milidetik per file. Dari header tersebut aplikasi mengekstrak:
- Durasi akurat (`mvhd`),
- Resolusi dimensi (`stsd` / `tkhd`),
- Nama codec video (`avc1`/`H.264`, `hev1`/`H.265`, `av01`/`AV1`, `vp09`/`VP9`) dan codec audio (`mp4a`/`AAC`, `Opus`, `AC-3`, `FLAC`, `MP3`),
- Estimasi frame rate (`FPS`) dari tabel sampel `stts` dan `mdhd`.

---

## 5. Strategi Performa UI

- **Persistent `<video>` Surface**: satu elemen `<video>` dipertahankan hidup lintas perpindahan halaman sehingga transisi antara *Now Playing* dan *Mini Player* tidak memicu dekode ulang atau jeda audio.
- **Viewport Virtualization (`LibraryPage.tsx`)**: menggunakan perhitungan baris dan `ResizeObserver` sehingga folder berisi ribuan file hanya me-mount ~20–30 kartu DOM yang sedang terlihat di viewport.
- **Bounded Thumbnail Queue (`thumbnailQueue.ts`)**: membatasi ekstraksi thumbnail maksimal 2 worker paralel, menyimpan LRU terbatas di memori (maks. 180 entri), dan segera melepas sumber `<video>` sementara setelah frame berhasil digambar ke `<canvas>`.
