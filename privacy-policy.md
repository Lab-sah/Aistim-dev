<!-- Versi Markdown dari privacy-policy.html. Isi keduanya harus sama: ubah bersamaan. -->

# Kebijakan Privasi Aistim Tool

*Berlaku untuk ekstensi Aistim Tool (Chrome, Edge, dan browser berbasis Chromium). Terakhir diperbarui: 29 November 2026.*

## 1. Ringkasan

Aistim Tool adalah ekstensi browser dengan dua bagian: (a) menjalankan script bantu di halaman ERZAP (`*.erzap.com`) dan CRM Aistim (`*.aistim.icu`), dan (b) **Board**, halaman tab baru berisi jam, kata-kata harian, menu pintasan, dan jadwal sholat (lihat poin 5). Ekstensi ini **tidak mengumpulkan, menjual, atau membagikan data pribadi Anda** ke server pengembang. Semua pengaturan disimpan di browser Anda sendiri.

## 2. Data yang disimpan di perangkat Anda

Ekstensi menyimpan data berikut di penyimpanan lokal browser (`chrome.storage.local`). Data ini tidak dikirim ke pengembang:

| Data | Untuk apa |
|---|---|
| Daftar script dan status aktif/nonaktif | Menampilkan dan menyimpan pilihan Anda di popup. |
| Salinan kode script dan ETag dari GitHub | Supaya script tidak diunduh ulang setiap menit, dan tetap berjalan saat offline. |
| Daftar file dan daftar hapus | Mengetahui script mana yang harus dijalankan atau dihapus. |
| Waktu dan hasil sinkronisasi terakhir | Ditampilkan di popup. |
| Waktu pemeriksaan versi ekstensi terbaru | Agar pemeriksaan tidak berulang terlalu sering. |
| Board: menu pintasan pribadi (nama, link, ikon emoji atau huruf, dan gambar ikon yang Anda unggah sendiri, diperkecil ke 96 px) | Menampilkan menu Anda di Board. Gambar ikon hanya disimpan di browser. |
| Board: pilihan latar (termasuk link gambar latar bila Anda menambahkannya), gaya jam, dan status saklar Board | Mengingat tampilan yang Anda pilih. |
| Board: kota atau lokasi jadwal sholat (koordinat bila Anda memilih Lokasi saya), jadwal sholat bulanan yang sudah diambil, dan nama lokasinya | Menampilkan jadwal sholat tanpa meminta ulang dalam bulan yang sama. |
| Board: salinan terakhir menu bersama dan kutipan harian | Dipakai saat offline. |

Script yang Anda jalankan di halaman ERZAP atau CRM dapat menyimpan data sendiri di browser (misalnya di `sessionStorage`) untuk kebutuhan halaman itu. Data tersebut tetap berada di browser Anda.

## 3. Data yang tidak kami kumpulkan

- Nama, alamat email, nomor telepon, atau identitas lain yang dikumpulkan ekstensi untuk pengembang.
- Kata sandi, token, atau cookie ERZAP. Ekstensi tidak membacanya untuk dikirim ke mana pun.
- Riwayat penjelajahan di luar halaman ERZAP dan CRM Aistim.
- Data analitik atau pelacakan. Ekstensi tidak memuat layanan analitik.

## 4. Koneksi jaringan yang dilakukan ekstensi

Ekstensi melakukan permintaan jaringan berikut:

| Tujuan | Isi permintaan | Alasan |
|---|---|---|
| `raw.githubusercontent.com` dan `api.github.com` (repositori Aistim-dev) | Permintaan untuk mengambil daftar dan kode script, serta pemeriksaan versi rilis. Permintaan ini membawa alamat IP dan data standar browser, seperti pada setiap kunjungan web. | Sinkronisasi script dan pemeriksaan pembaruan. |
| Halaman `*.erzap.com` yang sedang Anda buka | Permintaan yang dibuat script di halaman itu, dengan sesi login Anda sendiri, sama seperti jika Anda melakukannya secara manual. | Fitur kerja di ERZAP, misalnya mengisi atau menyimpan koreksi stok. |
| `partdistro.com` | Hanya permintaan dari halaman ERZAP yang lewat jembatan `x-fetch`. Jembatan ini hanya melayani `partdistro.com` dan `track.lacakservis.com`. | Mengambil data nota dari web untuk ditampilkan di ERZAP. |
| `track.lacakservis.com` | Hanya permintaan dari halaman Kelola Servis ERZAP yang lewat jembatan `x-fetch`, berisi kode servis dan tanggal terima. | Membaca status servis untuk ditampilkan di daftar Kelola Servis. |
| `*.aistim.icu` (CRM Aistim) | Permintaan yang dibuat script CRM saat Anda memakai halamannya. | Fitur di situs CRM. Izin ke situs ini diminta secara terpisah lewat popup dan bersifat opsional. |

Ekstensi tidak membawa data pribadi Anda dalam permintaan ke layanan pengembang selain yang Anda kirim sendiri lewat halaman tersebut. Fitur Board melakukan permintaan tambahan yang dirinci di poin 5.

## 5. Board (tab baru)

Board menggantikan halaman tab baru browser. Anda dapat mematikannya dengan saklar **Board (tab baru)** di popup Aistim Tool: saat mati, tab baru langsung dialihkan ke halaman kosong dan Board tidak memuat apa pun dari jaringan. Menu pintasan, latar, dan pengaturan Board disimpan hanya di browser Anda (poin 2). Board tidak memakai akun, tidak mengirim data pribadi Anda ke pengembang, dan tidak memuat analitik atau iklan.

Saat Board aktif, ia melakukan permintaan jaringan berikut. Semua tanpa token dan tanpa cookie milik Anda. Seperti setiap kunjungan web, tiap layanan dapat mencatat alamat IP dan informasi browser sesuai kebijakannya sendiri.

| Tujuan | Isi permintaan | Kapan |
|---|---|---|
| `raw.githubusercontent.com` (repositori Aistim-dev, folder `data/board/`) | Membaca dua berkas publik: `main.json` (menu bersama) dan `quotes.json` (kata-kata harian). Isinya divalidasi (hanya link `http`/`https`), hanya ditampilkan sebagai teks dan tautan, dan tidak pernah dijalankan sebagai kode. | Menu bersama: saat tab dibuka, paling sering sekali tiap 5 menit, dan saat Anda menekan Segarkan. Kutipan: paling sering sekali sehari. |
| `api.aladhan.com` | Nama kota pilihan Anda (default Jakarta) atau, bila memilih **Lokasi saya**, koordinat perangkat yang dibulatkan ke 2 desimal (sekitar 1 km), beserta metode hitung Kemenag RI, bulan, dan tahun. | Saat tab dibuka dan saat kota diganti; hasilnya disimpan per bulan. |
| `nominatim.openstreetmap.org` | Koordinat yang sama, untuk menampilkan nama lokasi (mis. "Jakarta Selatan"). | Hanya bila Anda memakai Lokasi saya; hasilnya disimpan di browser. |
| `www.google.com/s2/favicons` | Hanya **nama domain induk** menu (`trial.erzap.com` menjadi `erzap.com`), tanpa subdomain, path, atau query, dan tanpa header Referer. Host pribadi (tanpa titik, alamat IP, `localhost`, `.local`, `.lan`) tidak pernah dikirim. | Untuk menu yang tidak punya ikon sendiri. Pada form tambah menu, baru setelah kolom link selesai diisi. |
| `calendar.google.com` | Memuat tampilan publik kalender libur Indonesia dalam iframe, tanpa header Referer. Kalender pribadi Anda tidak ditampilkan. Google dapat menyimpan cookie atau data miliknya sendiri di dalam iframe itu. | Hanya setelah Anda menekan Lihat semua pada kartu Kalender libur. |
| `www.radiotune.fm` | Memuat pemutar radio publik dalam iframe, tanpa header Referer. Pihak ketiga itu dapat menyimpan cookie atau data miliknya sendiri di dalam iframe, dan kontennya tidak dikendalikan ekstensi ini. | Hanya setelah Anda menekan Lihat semua pada kartu Radio. |
| Situs gambar latar pilihan Anda | Mengambil gambar dari link yang Anda tulis sendiri. | Hanya bila Anda menambahkan latar dari link, setiap kali latar itu dipakai. |

Lokasi perangkat hanya diminta lewat izin lokasi dari browser (dicoba saat Board pertama kali dibuka, saat Anda menekan Deteksi, atau saat memilih Lokasi saya); bila ditolak, dipakai kota dari daftar. Selama Anda memakai Lokasi saya dan izinnya masih diberikan, posisi diperbarui otomatis saat Board dibuka, paling sering sekali per jam, tanpa meminta izin lagi. Koordinat yang sudah dibulatkan, perkiraan akurasinya, dan waktu deteksi terakhir disimpan di browser Anda.

## 6. Fitur rekam (devtool)

Script *devtool* (`rekam.js`) tidak aktif secara default. Fitur ini hanya menyala jika Anda membuka halaman ERZAP dengan parameter `?rekam=1`, dan dimatikan dengan `?rekam=0`.

Saat aktif, fitur ini mencatat klik dan permintaan jaringan di halaman ERZAP untuk membantu analisis masalah. Token, cookie, dan kolom kata sandi disamarkan atau tidak ikut dicatat. Hasil rekaman **hanya disalin ke clipboard** oleh Anda sendiri. Ekstensi tidak mengirimkannya secara otomatis ke pengembang. Anda yang memutuskan apakah akan membagikannya, dan sebelum membagikan, periksa isinya terlebih dahulu.

## 7. Izin yang diminta ekstensi

| Izin | Alasan |
|---|---|
| `storage` | Menyimpan pengaturan dan cache script di browser Anda. |
| `userScripts` | Menjalankan script bantu di halaman yang cocok dengan aturan masing-masing script. |
| `alarms` | Menjalankan sinkronisasi script secara berkala (sekitar 1 menit). |
| Akses ke `*.erzap.com` | Script bantu bekerja di halaman ERZAP. |
| Akses ke `*.aistim.icu` (opsional) | Hanya diminta jika Anda ingin memakai fitur CRM. Anda bisa menolak. |
| Penggantian halaman tab baru | Menampilkan Board sebagai tab baru. Dapat dimatikan dari popup (poin 5). |
| Lokasi perangkat (izin dari browser, bukan izin pemasangan) | Opsional, untuk jadwal sholat sesuai lokasi. Anda bisa menolak dan memilih kota dari daftar. |

## 8. Kode dari luar paket

Ekstensi mengambil kode script dari repositori GitHub proyek ini dan menjalankannya di halaman yang cocok. Kode itu dapat berubah tanpa rilis ulang ekstensi. Script yang dijalankan dapat dilihat di repositori, dan dapat dinonaktifkan satu per satu dari popup.

Board tidak memuat kode dari luar paket: seluruh kode Board ada di dalam ekstensi. Dari GitHub hanya data (menu bersama dan kutipan) yang dibaca, dan data itu hanya ditampilkan, tidak dijalankan.

## 9. Berbagi data dengan pihak lain

Kami tidak menjual, menyewakan, atau membagikan data pengguna kepada pihak ketiga untuk tujuan iklan atau pelacakan. Layanan yang menerima permintaan jaringan di poin 4 dan 5 (GitHub, situs ERZAP, partdistro.com, situs CRM, Google, Aladhan, OpenStreetMap, dan RadioTune) memproses permintaan itu menurut kebijakan mereka sendiri.

## 10. Anak-anak

Ekstensi ini ditujukan untuk pengguna dewasa yang bekerja di ERZAP. Kami tidak sengaja mengumpulkan data dari anak di bawah 13 tahun.

## 11. Menghapus data

Anda dapat menghapus semua data ekstensi dengan menghapus Aistim Tool dari `chrome://extensions`, atau menghapus data situs ERZAP dan CRM dari pengaturan browser. Menghapus ekstensi juga menghapus menu pintasan dan pengaturan Board.

## 12. Perubahan kebijakan

Jika kebijakan ini berubah, tanggal "terakhir diperbarui" di atas akan diganti dan versi terbaru akan dipublikasikan di halaman ini.

## 13. Kontak

Pertanyaan tentang kebijakan ini dapat diajukan lewat halaman Issues repositori proyek: [github.com/Lab-sah/Aistim-dev/issues](https://github.com/Lab-sah/Aistim-dev/issues). Pertanyaan di sana dapat dilihat publik, jadi jangan menulis data pribadi.
