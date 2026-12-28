# Teks listing Chrome Web Store

Teks siap tempel untuk Developer Dashboard setelah Board digabung ke Aistim Tool. Sumber kebenaran perilaku ekstensi: `manifest.json`, `privacy-policy.html` (poin 4 dan 5), dan `docs/board.md`. Bila perilaku berubah, ubah dokumen ini bersamaan.

Tempel di: Dashboard, item, **Store listing** (deskripsi, kategori), **Privacy** (single purpose, izin, kode jarak jauh, pengungkapan data).

## 1. Ringkasan singkat

Diambil Web Store dari `description` di `manifest.json` (maks. 132 karakter):

```
Alat kerja ERZAP: script bantu di ERZAP dan CRM Aistim, plus tab baru berisi jam, menu pintasan, dan jadwal sholat.
```

Kategori yang disarankan: **Produktivitas**. Bahasa: Indonesia.

## 2. Deskripsi lengkap

```
Aistim Tool adalah alat kerja untuk tim yang memakai ERZAP. Satu ekstensi, dua bagian.

1) SCRIPT BANTU ERZAP DAN CRM
Menjalankan script bantu di halaman ERZAP (*.erzap.com) dan, bila Anda mengizinkan, CRM Aistim (*.aistim.icu): koreksi stok, pemindahan barang, kelola servis, rekap, dan fitur kerja lainnya. Daftar script tersinkron dari repositori GitHub proyek ini dan dapat dinyalakan atau dimatikan satu per satu dari popup. Script hanya berjalan di halaman yang cocok.

2) BOARD (TAB BARU)
Halaman tab baru berisi jam dan tanggal, satu kata-kata per hari, menu pintasan ke situs yang sering dibuka (menu bersama dari tim dan menu pribadi Anda), jadwal sholat sesuai kota atau lokasi Anda (metode Kemenag RI), kalender libur Indonesia, latar yang bisa dipilih, dan pemutar radio. Board bisa dimatikan kapan saja dengan satu saklar di popup; saat mati, tab baru kosong dan tidak ada permintaan jaringan.

CARA MEMAKAI
- Klik ikon Aistim Tool untuk membuka popup.
- Untuk script: nyalakan "Izinkan skrip pengguna" pada halaman detail ekstensi di chrome://extensions, lalu tekan tombol sinkron di popup.
- Untuk Board: buka tab baru. Matikan lewat saklar "Board (tab baru)" di popup.

PRIVASI
- Tidak ada akun, tidak ada analitik, tidak ada iklan.
- Pengaturan, menu pribadi, dan pilihan latar hanya disimpan di browser Anda.
- Ekstensi tidak membaca atau mengirim kata sandi, token, atau cookie ERZAP.
- Lokasi perangkat hanya dipakai bila Anda mengizinkannya, dan hanya untuk jadwal sholat (koordinat dibulatkan ke sekitar 1 km). Anda bisa menolak dan memilih kota dari daftar.
- Rincian lengkap permintaan jaringan ada di Kebijakan Privasi.

CATATAN
- Script bantu dirancang untuk ERZAP dan CRM Aistim; di situs lain tidak berjalan.
- Kalender dan radio di Board dimuat dari layanan pihak ketiga (Google Calendar dan RadioTune).
```

> Periksa dua hal sebelum dipublikasikan: (a) daftar fitur script di paragraf 1 sesuai isi `scripts/index.json` saat rilis, dan (b) tidak ada klaim kerja sama resmi dengan ERZAP kecuali memang benar.

## 3. Single purpose (tujuan tunggal)

Tempel di kolom **Single purpose**:

```
Aistim Tool adalah alat kerja untuk pengguna ERZAP: ia menjalankan script bantu di halaman ERZAP dan CRM Aistim, dan menyediakan halaman beranda kerja (Board) di tab baru berisi pintasan ke sistem kerja, jam, dan jadwal sholat harian. Semua fitur melayani satu tujuan, yaitu mempermudah pekerjaan harian pengguna ERZAP di browser. Board dapat dimatikan pengguna dari popup.
```

**Risiko yang jujur:** Web Store menilai apakah satu ekstensi benar-benar punya satu tujuan sempit, dan pengganti tab baru termasuk yang diperiksa ketat. Pengelola script digabung dengan halaman tab baru bisa dianggap dua tujuan walau pernyataan di atas sudah dibingkai sebagai "alat kerja". Kalau ditolak: (1) perjelas hubungan keduanya di pernyataan ini, atau (2) pisahkan lagi menjadi dua ekstensi (opsi C di diskusi). Saklar Board di popup membantu, tetapi tidak menghapus override tab baru dari manifest.

## 4. Justifikasi izin

Tempel di kolom justifikasi masing-masing izin:

| Izin | Justifikasi |
|---|---|
| `storage` | Menyimpan daftar script dan status aktifnya, cache script, serta pengaturan Board (menu pribadi, latar, kota jadwal sholat, saklar Board) di browser pengguna. |
| `userScripts` | Mendaftarkan script bantu ERZAP dan CRM agar berjalan hanya di halaman yang cocok dengan aturan tiap script. Pengguna harus menyalakan "Izinkan skrip pengguna" sendiri. |
| `alarms` | Menjalankan sinkronisasi daftar script secara berkala (sekitar tiap 1 menit). |
| `https://*.erzap.com/*` | Script bantu dan content script bekerja di halaman ERZAP. Inilah fungsi utama ekstensi. |
| `https://partdistro.com/*` | Jembatan `x-fetch` mengambil data nota dari web untuk ditampilkan di ERZAP. |
| `https://track.lacakservis.com/*` | Jembatan `x-fetch` membaca status servis (Lacak Servis) untuk ditampilkan di daftar Kelola Servis ERZAP. Hanya `partdistro.com` dan host ini yang diizinkan. |
| `https://raw.githubusercontent.com/*` dan `https://api.github.com/*` | Mengambil daftar dan kode script dari repositori proyek, memeriksa rilis terbaru, dan membaca data Board (menu bersama dan kutipan) yang hanya ditampilkan sebagai teks. Permintaan hanya membaca, tanpa token. |
| `https://*.aistim.icu/*` (opsional) | Hanya diminta bila pengguna ingin memakai script CRM, lewat tombol Izinkan di popup. Bisa ditolak. |
| Penggantian tab baru (`chrome_url_overrides`) | Menampilkan Board sebagai tab baru. Pengguna dapat mematikannya dari popup; saat mati tab baru dialihkan ke halaman kosong. |

Lokasi perangkat bukan izin pemasangan: browser memintanya langsung ke pengguna saat Board memerlukannya, dan boleh ditolak.

## 5. Kode jarak jauh (remote code)

Pilih **Ya, ekstensi menggunakan kode jarak jauh**, lalu tempel:

```
Script bantu ERZAP/CRM disimpan di repositori GitHub proyek ini (Lab-sah/Aistim-dev, folder scripts/). Ekstensi mengambil teks script lalu mendaftarkannya lewat API chrome.userScripts, yang hanya aktif bila pengguna sendiri menyalakan "Izinkan skrip pengguna". Script tidak dijalankan lewat eval, new Function, atau tag script yang disisipkan. Script hanya berjalan di halaman yang cocok dengan aturannya (ERZAP dan CRM Aistim) dan dapat dimatikan satu per satu dari popup. Bagian Board tidak memuat kode dari luar: seluruh kode Board ada di dalam paket; dari GitHub hanya data (menu bersama dan kutipan) yang dibaca, divalidasi, dan ditampilkan sebagai teks.
```

Ini area yang paling berisiko terhadap kebijakan (lihat `.claude/skills/standar-extension/SKILL.md`, butir 4). Jangan menambah jalur kode jarak jauh baru tanpa membaca kebijakannya lebih dulu.

## 6. Pengungkapan data (tab Privacy practices)

Jawab sesuai perilaku sebenarnya, lalu cocokkan dengan `privacy-policy.html`. Perubahan dari Board:

| Pertanyaan dashboard | Jawaban yang disarankan | Alasan |
|---|---|---|
| Lokasi | **Ya** (opsional, atas izin pengguna) | Koordinat dibulatkan dikirim ke Aladhan dan OpenStreetMap Nominatim untuk jadwal sholat. Bukan untuk iklan. |
| Informasi pribadi yang dapat diidentifikasi, kesehatan, keuangan, autentikasi, komunikasi | Tidak | Tidak dikumpulkan ekstensi. |
| Aktivitas pengguna, riwayat web | Tidak | Tidak dicatat dan tidak dikirim. Fitur rekam hanya menyalin ke clipboard atas perintah pengguna. |
| Konten situs web | Ikuti jawaban yang sudah ada untuk script ERZAP | Tidak berubah oleh Board. |

Pernyataan sertifikasi (tiga kotak centang: tidak menjual data ke pihak ketiga di luar kasus yang diizinkan, tidak memakai data di luar tujuan fitur, tidak memakainya untuk menilai kelayakan kredit) sesuai dengan perilaku ekstensi.

URL Kebijakan Privasi: isi dengan alamat publik `privacy-policy.html` atau `privacy-policy.md` (kontak di poin 13 sudah diisi).

## 7. Aset listing

- Ikon 128×128: sudah ada (`icons/icon128.png`).
- Screenshot 1280×800, PNG 24-bit tanpa alpha, di `docs/store/` (unggah berurutan):
  1. `01-board.png`: Board di tab baru (jam, kata harian, jadwal sholat, menu pintasan).
  2. `02-board-atur.png`: sisi belakang kartu Atur (pilihan latar dan daftar menu).
  3. `03-popup.png`: popup Aistim Tool (saklar Board dan daftar script) dengan keterangan.
- Promo tile kecil 440×280, PNG 24-bit tanpa alpha: `docs/store/04-promo-tile-440x280.png` (ikon asli, nama, dan satu kalimat; tetap terbaca di setengah ukuran). Unggah di kolom **Small promo tile**.

Catatan screenshot: dibuat dari ekstensi yang berjalan di Chromium. Menu (Erzap, Trial Erzap, CRM Aistim, PartDistro, Email, Kalender) dan jadwal sholat Jakarta adalah **data contoh**, bukan data pengguna. Jam dan tanggal mengikuti waktu saat dibuat. Popup menampilkan keadaan setelah "Izinkan skrip pengguna" dinyalakan. Daftar script di popup adalah daftar bawaan paket. Buat ulang bila tampilan, nomor versi, atau daftar script berubah (nomor di popup: Tool `v2.11.1`, Board `v1.5.1`).
