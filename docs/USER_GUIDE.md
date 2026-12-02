# User Guide — Zai

Panduan penggunaan lengkap seluruh fitur aplikasi **Zai**.

---

## 1. Membuka & Memutar Video

1. **Membuka Satu File**: klik tombol **Open File** di Sidebar / halaman *Now Playing*, atau tekan `Ctrl + O`.
2. **Membuka Folder Video**: klik **Folder** di Sidebar atau buka halaman **Library** lalu klik **Open Folder** (`Ctrl + Shift + O`).
3. **Resume Playback**: jika Anda membuka kembali video yang belum selesai ditonton, banner di sudut kanan atas player akan menawarkan dua opsi:
   - **Resume** — melanjutkan dari posisi terakhir.
   - **Start from Beginning** — memulai ulang dari `00:00`.
   Perilaku default ini dapat diubah di **Settings → Playback**.
4. **In-App Mini Player**: klik ikon *Mini Player* di kanan atas halaman *Now Playing* (atau tekan `I`), atau cukup berpindah ke halaman *Library / Playlist / Settings* saat video sedang diputar. Video akan tetap berjalan di panel melayang kanan bawah.

---

## 2. Menggunakan File Browser (Library)

- **Tab Scope**: beralih cepat antara **Folder Browser**, **Recently Played**, dan **Favorites**.
- **Navigasi Subfolder**: klik chip subfolder di bagian atas daftar untuk masuk ke dalamnya, atau tombol panah kiri-atas untuk naik ke folder induk. Aktifkan **Include Subfolders** bila ingin menampilkan seluruh video di subdirektori sekaligus.
- **Pin Folder**: klik ikon *Pin* di bilah alamat folder agar folder tersimpan permanen pada bagian *Quick Access* di Sidebar.
- **Pencarian, Pengurutan & Tampilan**:
  - Ketik kata kunci pada kotak *Search videos...* untuk memfilter nama file secara lokal.
  - Filter berdasarkan ekstensi (`.MP4`, `.WEBM`, `.MOV`, `.MKV`, dll.).
  - Urutkan berdasarkan *Name*, *Date Modified*, *File Size*, atau *Date Added*, serta beralih antara **Grid View** dan **List View**.
- **Menu Konteks (Klik Kanan / Tombol `⋮`)**:
  - *Play Now*, *Play Next in Queue*, *Toggle Favorite*, *Add to Playlist*, *Open in Folder*, dan *Remove from View* (menyembunyikan file dari tampilan tanpa pernah menghapus file asli di hard disk; dapat dipulihkan di **Settings → Library**).

---

## 3. Mengelola Playlist

1. Buka halaman **Playlist** dari Sidebar.
2. Ketik nama playlist baru di kolom kiri lalu klik **`+`**.
3. Klik **Add Video** untuk memilih beberapa file video sekaligus, atau tambahkan video melalui klik kanan di *Library* maupun panel *Info* pada *Now Playing*.
4. **Mengurutkan Ulang**: seret baris video menggunakan ikon grip di sebelah kiri (*Drag-and-Drop*) atau gunakan tombol panah atas/bawah.
5. Gunakan **Play All**, **Shuffle Play**, dan **Repeat** di bagian bawah playlist.

---

## 4. Menggunakan Gamer Toolkit

Pada halaman **Now Playing**, bilah **Gamer Toolkit** berada tepat di bawah kontrol pemutaran utama (dapat disembunyikan/ditampilkan melalui ikon gamepad di header):

- **Gameplay Markers (`G`)**:
  - Tekan `G` atau klik **Marker** untuk menandai timestamp saat ini.
  - Pilih satu dari 6 kategori berwarna (*Highlight*, *Clutch*, *Funny*, *Achievement*, *Strategy*, *Custom*) dan tambahkan catatan opsional.
  - Titik berwarna akan muncul langsung di atas timeline. Arahkan kursor untuk membaca ringkasan atau klik titik untuk melompat ke momen tersebut.
  - Buka tab **Markers** di panel kanan untuk memfilter per kategori, mengedit, menghapus, atau melakukan **Export / Import sidecar `.markers.json`** agar penanda dapat dipindahkan bersama file video.
- **A–B Loop (`A` / `B` / `L`)**:
  - Tekan `A` pada awal segmen dan `B` pada akhir segmen. Player akan terus mengulang bagian tersebut hingga Anda menekan `L` (*Clear*).
- **Frame-by-Frame (`,` dan `.`)**:
  - Menjeda video secara otomatis dan menggeser satu frame ke belakang (`,`) atau ke depan (`.`).
- **Timeline Zoom**:
  - Klik tombol **Zoom (`1x` / `2x` / `4x` / `8x`)** atau tahan `Ctrl`/`Shift` sambil memutar roda mouse di atas timeline untuk memperbesar area sekitar posisi putar.
- **Screenshot (`S`)**:
  - Menyimpan tangkapan frame resolusi asli (`.png`) ke folder tangkapan layar pilihan Anda.
- **Timestamp Notes (`T`)**:
  - Menyimpan catatan waktu atau *Clip Range Bookmark* (jika rentang A–B Loop sedang aktif) di tab **Notes**.

---

## 5. Subtitle Lokal (`.srt` & `.vtt`)

- Jika terdapat file `<nama_video>.srt` atau `<nama_video>.vtt` di folder yang sama, aplikasi memuatnya secara otomatis.
- Untuk memuat manual, klik ikon **Subtitles (CC)** di kanan bawah player → **Load SRT/VTT**.
- Atur ukuran teks, warna, opasitas kotak latar, posisi layar (*Bottom* / *Top*), dan sinkronisasi waktu (*Timing Offset* `+/- 100 ms`) melalui popover subtitle atau di **Settings → Subtitles**.

---

## 6. Kustomisasi Tema & Profil Performa

Buka **Settings → Appearance**:
- Pilih antara gaya **Rounded Glass** atau **Classic Solid**, mode **Dark / Light / System**, serta 7 warna aksen atau warna kustom.
- Sesuaikan *Corner Radius*, *Surface Transparency*, *Blur Strength*, *Shadow Intensity*, dan *Animation Intensity* secara langsung tanpa me-reload aplikasi.
- Gunakan **Adaptive Performance Profile** (*Balanced*, *Performance*, *Visual*, *Adaptive*, atau *Custom*) untuk menyesuaikan beban efek visual dengan kemampuan perangkat Anda.
