# Lunar Island

Dynamic Island dan bar atas bergaya Mac untuk Windows 10/11.

- **Dynamic Island** di tengah atas layar. Menampilkan lagu yang sedang diputar (Spotify, YouTube/YouTube Music di browser, Apple Music, dan aplikasi lain yang tampil di kontrol media Windows).
  - Kecil: sampul album, lirik baris saat ini (atau judul), dan animasi equalizer.
  - Arahkan kursor ke island: membesar, menampilkan judul, artis, lirik, progres lagu, dan tombol sebelumnya / putar-jeda / berikutnya.
  - Saat lagu berganti, island membesar sendiri beberapa detik.
- **Lirik otomatis** dari lrclib.net (gratis, tanpa API key). Lirik bergerak sesuai waktu lagu.
- **Bar atas gaya Mac**: logo, teks kiri, baterai, tanggal, dan jam. Bar tidak menghalangi klik.
- **Wallpaper interaktif** di belakang ikon desktop:
  - Partikel bercahaya yang berkumpul dan berputar di sekitar kursor, dan gelombang kejut saat Anda mengklik bagian desktop yang kosong.
  - Ikut irama musik: partikel dan latar berdenyut, plus gelombang suara di bagian bawah. Suara dibaca dari audio sistem (tidak direkam, hanya dianalisis).
  - Warna latar berubah mengikuti warna sampul album lagu yang diputar.
  - Widget: jam besar, tanggal, cuaca (Open-Meteo, gratis), kartu lagu, dan lirik besar di tengah.
  - Animasi berhenti otomatis saat desktop tertutup jendela yang dimaksimalkan atau layar penuh, supaya hemat baterai.
- **Dock menyatu dengan taskbar (gaya Mac)**: menggantikan taskbar Windows.
  - Tombol **Start** di paling kiri.
  - Aplikasi yang disematkan, lalu garis pemisah, lalu aplikasi lain yang sedang terbuka (muncul otomatis).
  - Klik ikon: buka aplikasi, pindah ke jendelanya, atau minimize kalau sudah aktif. Kalau ada beberapa jendela, klik lagi untuk pindah ke jendela berikutnya.
  - Klik kanan ikon: daftar jendela, buka jendela baru, sematkan/lepas dari dock, tutup jendela.
  - Titik di bawah ikon = aplikasi sedang terbuka. Titik lebar = jendela yang sedang aktif.
  - Ikon membesar saat disentuh kursor dan memantul saat diklik.
  - Taskbar asli disembunyikan, dan layar menyisakan ruang untuk dock supaya jendela yang dimaksimalkan tidak tertutup.
- **Bar atas bisa diklik**: logo = Start, Wi-Fi/baterai = pengaturan cepat (Win+A), tanggal/jam = notifikasi dan kalender (Win+N).
- **Ikon di system tray** (pojok kanan bawah) untuk menyalakan/mematikan island dan bar, menjalankan saat Windows menyala, membuka pengaturan, dan keluar.

## Cara menjalankan

1. Pasang **Node.js** (versi LTS) dari https://nodejs.org kalau belum ada.
2. Ekstrak zip ini, lalu buka PowerShell di folder `lunar-island`.
3. Pasang dependensi (sekali saja):
   ```
   npm install
   ```
4. Jalankan:
   ```
   npm start
   ```
5. Putar lagu di Spotify atau YouTube. Island akan muncul di atas layar.

## Membuat file .exe

```
npm run dist
```

Hasilnya ada di folder `dist`, berupa satu file `.exe` portable (bisa langsung dijalankan tanpa instal).

## Pengaturan

Buka jendela **Pengaturan** dengan salah satu cara ini:
- Klik kanan tombol Start di dock, lalu **Pengaturan…**
- Klik dua kali ikon Lunar Island di tray
- Jalankan aplikasinya lagi saat sudah berjalan

Jendela ini juga terbuka sendiri saat aplikasi pertama kali dijalankan.

Semua perubahan langsung terlihat tanpa perlu membuka ulang aplikasi. Setiap bagian punya tombol **Kembalikan ke bawaan**.

Yang bisa diatur:
- **Wallpaper:** gambar latar sendiri, sumber warna (ikut sampul album atau pilih 3 warna sendiri), jumlah/ukuran/kecepatan partikel, garis antar partikel, kekuatan efek kursor, kepekaan musik, gelombang suara, ukuran jam, cuaca dan kotanya, kartu lagu, ukuran lirik.
- **Dynamic Island:** nyala/mati, lirik, lama membesar saat lagu berganti.
- **Bar atas:** teks kiri, tinggi, kegelapan, format jam.
- **Dock:** gabung dengan taskbar, taskbar transparan, ukuran ikon, efek membesar, daftar aplikasi (tambah, ganti nama, ubah urutan, hapus).
- **Umum:** jalankan saat Windows menyala.

Untuk pengguna lanjutan, semua nilai juga tersimpan di file `config.json` (menu **Buka file pengaturan (lanjutan)**). Kalau mengedit file ini langsung, keluar dan buka aplikasinya lagi setelahnya.

| Pengaturan | Arti |
|---|---|
| `island.enabled` | Tampilkan Dynamic Island |
| `island.autoExpandSeconds` | Lama island membesar saat lagu berganti (0 = mati) |
| `island.lyrics` | Tampilkan lirik |
| `bar.enabled` | Tampilkan bar atas |
| `bar.leftText` | Teks di kiri bar |
| `bar.height` | Tinggi bar (piksel) |
| `bar.opacity` | Kegelapan latar bar (0 sampai 1) |
| `bar.use24h` | Jam format 24 jam |
| `wallpaper.enabled` | Nyalakan wallpaper interaktif |
| `wallpaper.city` | Kota untuk cuaca (misalnya `"Batam"`, `"Jakarta"`) |
| `wallpaper.particles` | Jumlah partikel (lebih sedikit = lebih ringan) |
| `wallpaper.cursor` | Efek ikut kursor dan klik |
| `wallpaper.music` | Efek ikut irama musik |
| `wallpaper.clock` / `wallpaper.weather` / `wallpaper.lyrics` | Tampilkan jam, cuaca, lirik |
| `wallpaper.image` | Gambar latar sendiri (lokasi file .jpg/.png), efek tetap tampil di atasnya |
| `dock.enabled` | Tampilkan dock bawah |
| `dock.iconSize` | Ukuran ikon dock (piksel) |
| `dock.magnification` | Seberapa besar ikon membesar (1,6 = 160%) |
| `dock.mergeTaskbar` | Gabungkan dock dengan taskbar (taskbar asli disembunyikan) |
| `dock.transparentTaskbar` | Taskbar Windows transparan (hanya kalau tidak digabung) |
| `dock.apps` | Daftar aplikasi di dock. Tiap item: `name` dan `path` (lokasi file .exe). Tambah `"separatorBefore": true` untuk garis pemisah |
| `startWithWindows` | Jalankan otomatis saat Windows menyala |

## Batasan yang perlu diketahui

- Bar atas menumpuk di atas judul jendela yang dimaksimalkan (bar hanya tampilan, klik tetap tembus ke jendela di bawahnya). Kalau terganggu, matikan lewat tray atau turunkan `bar.opacity`.
- Info lagu dibaca lewat PowerShell setiap 0,7 detik. Tombol kontrol bisa terasa sedikit tertunda (kurang dari 1 detik).
- Beberapa aplikasi tidak mengirim posisi lagu ke Windows. Pada aplikasi itu, lirik bisa tidak pas waktunya.
- Lirik hanya muncul kalau lagunya ada di database lrclib.net.
- Hanya tampil di monitor utama.
- Dock transparan tapi belum blur penuh seperti Mac (Windows tidak mengizinkan blur di jendela berbentuk bulat dengan cara yang sederhana).
- Ikon aplikasi diambil dari Windows dalam ukuran 32 piksel, jadi bisa sedikit buram saat membesar.
- Wallpaper ditaruh di belakang ikon desktop memakai cara yang sama dengan aplikasi Lively Wallpaper. Di beberapa versi Windows 11 terbaru, posisinya bisa tidak pas (misalnya menutupi ikon). Kalau terjadi, matikan "Wallpaper interaktif" dari menu dan kabari saya.
- Wallpaper hanya tampil di monitor utama.
- Kalau Windows tidak mengizinkan membaca audio sistem, efek musik memakai denyut perkiraan (tetap bergerak, tapi tidak persis sesuai irama).
- Wallpaper memakai kartu grafis terus-menerus saat desktop terlihat. Kalau laptop terasa panas, kurangi `wallpaper.particles` (misalnya 80).
- **Kalau taskbar Windows hilang** setelah aplikasi tertutup tidak normal (misalnya crash atau dimatikan paksa), klik dua kali file `pulihkan-taskbar.cmd` di folder `%APPDATA%\lunar-island` (atau `%APPDATA%\Lunar Island` kalau memakai versi .exe). Bisa juga buka aplikasinya lagi, lalu klik kanan tombol Start di dock dan pilih **Pulihkan taskbar Windows**.
- Saat keluar, taskbar dikembalikan ke mode selalu tampil. Kalau sebelumnya Anda memakai mode sembunyi otomatis bawaan Windows, aktifkan lagi lewat pengaturan taskbar.
- Ikon tray (pojok kanan bawah) ikut tersembunyi bersama taskbar. Menu Lunar Island tetap bisa dibuka dengan **klik kanan tombol Start di dock** atau **klik kanan logo di bar atas**. Ikon tray aplikasi lain (misalnya WhatsApp, antivirus) belum tampil di dock; matikan sementara "Gabungkan dock dengan taskbar" untuk melihatnya.
- Aplikasi dari Microsoft Store tampil di dock saat terbuka, tapi ikonnya bisa jadi ikon umum dan belum bisa disematkan.
- Taskbar transparan memakai cara yang sama dengan aplikasi TranslucentTB. Di beberapa versi Windows 11, taskbar bisa sesekali berkedip kembali ke warna asli.
- Contoh menambah aplikasi ke dock:
  ```json
  { "name": "WhatsApp", "path": "C:\\Users\\ASUS\\AppData\\Local\\WhatsApp\\WhatsApp.exe" }
  ```
