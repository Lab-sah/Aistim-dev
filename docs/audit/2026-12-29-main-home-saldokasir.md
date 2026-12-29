# Audit Main Home dan Saldo Kasir — 2026-12-29

- Repo: Lab-sah/Aistim-dev
- Commit saat audit: 3226534
- Versi: `@version` skrip `scripts/erzap_main_home.js` 1.32.0 (1354 baris, memuat blok `detailKartu` dari `detailtransaksi.user.js` 1.68.0) dan `scripts/saldokasir.js` 1.10.1 (diperiksa 366 baris asal Drive 1.9.1 ditambah blok akses). Manifest N/A (ekstensi tidak diperiksa)
- Auditor: Claude (Sonnet 5.5)
- Ruang lingkup: hanya dua skrip di atas: hak akses, pengambilan data (`fetch`), titik `innerHTML`, penanganan Stop/batal, pemasangan tombol dan pengamat DOM, tombol menu beranda, serta pembacaan angka. Tidak diperiksa: skrip lain, build Store, privacy policy, tampilan di halaman ERZAP asli, respons server untuk akun selain SENTOT, dan kebenaran angka terhadap data nyata. Checklist Web Store hanya dipakai untuk poin yang menyangkut skrip (lihat tabel).

## Metode dan pengujian

- Sintaks: `--check` pada kedua skrip (lulus). Node.js tidak terpasang di mesin ini, jadi dipakai Electron milik Visual Studio Code dengan `ELECTRON_RUN_AS_NODE=1`.
- Pembacaan kode: seluruh blok `detailKartu` (baris 158–1353) dan seluruh `saldokasir.js`; pemindaian pola `eval|new Function|document.write|GM_|console|innerHTML|fetch|XMLHttpRequest`.
- Pengujian: `docs/audit/fixtures/2026-12-29-main-home-saldokasir.js` (fungsi murni `angkaRp`, `rinciBeban`, `rinciDana`, `ringkas`; akses `saldokasir.js` dengan DOM tiruan untuk SENTOT, Suryo, MANAJEMEN PUSAT, Budi, nama kosong; href ganda di `tombolMenu`; pembacaan angka bertanda kurung). Baris bertanda `TEMUAN` mencatat perilaku saat ini yang menjadi dasar temuan, bukan kondisi yang benar.
- Batasan: DOM tiruan hanya memeriksa bahwa skrip tidak error dan keputusan akses benar. Alur klik popup, pengambilan data, dan tampilan tidak teruji tanpa sesi ERZAP asli.
- Pengujian ulang: dari akar repo, `node docs/audit/fixtures/2026-12-29-main-home-saldokasir.js` (atau perintah Electron di atas). Hasil saat audit: semua lulus (17 pemeriksaan).

## Koreksi terhadap audit sebelumnya

- Tidak ada. Audit `2026-12-07-semua.md` mencakup `scripts/` pada commit lama dan tidak membahas blok `detailKartu` maupun `saldokasir.js`; tidak diubah.

## Hasil pemeriksaan

- Akses Home (`scripts/erzap_main_home.js:27`): `public` = `tombolMenu`, `detailKartu`; `private` kosong; role `pusat` (SURYO, SENTOT, PUGUH, DIMAS, MANAJEMEN PUSAT) berfitur `*`. Karena semua fitur public, role itu tidak berpengaruh. Tampilan saja, server tetap memeriksa.
- Akses Saldo Kasir (`scripts/saldokasir.js:19`): `public` kosong; `private` = `saldoKasir`; role `pusat` hanya SENTOT dan SURYO. Pencocokan nama potongan teks dari `#info_kasir`, sesuai README. Nama kosong menunggu maks. 30 detik, lalu skrip tidak jalan. JSON salah menutup akses.
- Tidak ada `eval`, `new Function`, `document.write`, atau `GM_*` di kedua skrip. `console.log` hanya mencetak versi dan path (`erzap_main_home.js:20`); `console.error` hanya pesan JSON akses (Home baris 52, Saldo Kasir baris 44).
- `innerHTML` di Home: 5 titik. Baris 320 dan 447 memasukkan balasan server ke elemen `template` (tidak dieksekusi) lalu hanya membaca `textContent`/`dataset`. Baris 777, 1143, dan 1305 berisi teks tetap, `VERSI`, dan `cfg.nama` (konstanta). Saldo Kasir tidak memakai `innerHTML`.
- Permintaan data: Home memakai `fetch` same-origin (baris 285) dengan satu permintaan sekali jalan dan jeda 1 detik (`JEDA_OUTLET`, baris 291) serta jeda 4 detik antar muatan jurnal (`JEDA_JURNAL`, baris 1115). Saldo Kasir memakai `fetch` (baris 85) dengan maks. 4 permintaan bersamaan, tanpa jeda.
- Tombol menu: 18 tombol, setiap titik sisip (`after`) ada saat dipasang, tidak ada titik sisip ganda, semua terdaftar di `ALL_TILES`.

## Temuan

| # | Tingkat | Lokasi | Temuan | Status |
|---|---------|--------|--------|--------|
| 1 | Sedang | `scripts/erzap_main_home.js:17` | Skrip hanya jalan bila `location.pathname === '/'`. `detailtransaksi.user.js` asli tidak punya batasan ini dan memasang tombol di halaman mana pun yang punya kartunya. Setelah digabung, tombol Detail hilang untuk akun yang dashboard-nya bukan di `/`. Belum terbukti: alamat dashboard akun lain belum diketahui. Mungkin terkait laporan "selain SENTOT tidak bisa load data". | Perlu keputusan |
| 2 | Sedang | `scripts/erzap_main_home.js:285`, `:1115` | Pengambilan data bergantung pada respons server per akun (`/main/table_data_transaksi_hari_ini/new`, `/outlets/list_nama_outlet/new`). Akun tanpa izin menerima 403 atau halaman kosong; skrip hanya menampilkan "Gagal mengambil data" atau "Daftar outlet gagal dimuat (HTTP …)". Tidak teruji dengan akun selain SENTOT. | Perlu keputusan |
| 3 | Sedang | `scripts/erzap_main_home.js:27-29` | Fitur `detailKartu` (data Penjualan, Beban, Dana Masuk, Dana Keluar) dan `tombolMenu` (Lihat Saldo, Data Hutang, Data Piutang, Transaksi Kas) public; tidak ada pembatasan akses untuk data keuangan. | Perlu keputusan |
| 4 | Sedang | `scripts/saldokasir.js:163`, `:194` | Satu permintaan per baris outlet, maks. 4 bersamaan, tanpa jeda. Tombol Refresh (baris 161) mengosongkan cache dan mengambil ulang semuanya. Dengan banyak outlet ini menekan server; di Home pola yang sama sudah diberi jeda karena ada pembatasan request. | Terbuka |
| 5 | Rendah | `scripts/erzap_main_home.js:478` vs `:654` | Tombol Stop di tab Grafik hanya menaikkan `urutan`, sedangkan pengambilan "Semua outlet" yang dimulai dari tombol di tab Per Outlet dibatalkan lewat `nomorSemua`. Dalam kasus itu Stop tidak membatalkan pengambilan; permintaan berlanjut di latar belakang, satu per detik. Jalur dari Grafik sendiri berfungsi. | Terbuka |
| 6 | Rendah | `scripts/erzap_main_home.js:1352` | `MutationObserver(pasang)` pada `document.body` tanpa debounce; `pasang()` terpanggil di setiap perubahan DOM, termasuk saat bar progres popup diperbarui. Observer `tombolMenu` di Home memakai debounce 400 ms. | Terbuka |
| 7 | Rendah | `scripts/erzap_main_home.js:955` | Observer tambahan di halaman jurnal dalam popup memantau `childList`, `characterData`, dan `attributes` pada `body`. Dampak performa pada jurnal ribuan baris tidak teruji. | Perlu keputusan |
| 8 | Rendah | `scripts/erzap_main_home.js:469` | `ringkas()` membulatkan nilai di bawah Rp 500 menjadi "0 rb" (diuji: 400 dan 499). Hanya tampilan di tabel dan label grafik per jam. | Terbuka |
| 9 | Rendah | `scripts/erzap_main_home.js:1176` | Target progres dibaca dari angka Rp pertama di teks kartu; bila ada angka Rp lain sebelum total, persen progres salah. Tidak dapat dibuktikan tanpa HTML kartu asli. | Terbuka |
| 10 | Rendah | `scripts/erzap_main_home.js:82`, `:97` | Tombol "Data PO" dan "Data Pesanan Pembelian" sama-sama mengarah ke `/pemesanans`. | Perlu keputusan |
| 11 | Rendah | `scripts/saldokasir.js:128` vs `:280` | Penanda merah mengenali saldo negatif bertanda kurung `(5,000)`, tetapi `angka()` membuang kurung sehingga kartu ringkasan membacanya positif (diuji). Belum diketahui apakah ERZAP memakai format kurung. | Terbuka |
| 12 | Rendah | `scripts/erzap_main_home.js:158-1353` | Komentar dan indentasi blok `detailKartu` hilang karena file Drive 1.68.0 dipadatkan; indentasi dirapikan semampunya (isi kode identik dengan Drive, dicek baris per baris). Menyulitkan pembacaan dan audit berikutnya. | Terbuka |

## Checklist Web Store (poin yang berlaku untuk skrip)

| Poin | Status |
|------|--------|
| Tidak ada `eval`, `new Function`, `document.write` | lulus (kedua skrip) |
| Data dari halaman/server di `innerHTML` sudah aman | lulus untuk Saldo Kasir (tidak ada); Home 5 titik, dua berisi balasan server ke `template` yang hanya dibaca teksnya, tiga berisi teks tetap (temuan tidak ada) |
| Tidak ada kredensial atau token di kode | lulus |
| Tidak ada `console.log` yang mencetak data sensitif | lulus |
| Ada cara menguji perubahan | lulus untuk fungsi murni dan keputusan akses (`fixtures/2026-12-29-main-home-saldokasir.js`); alur UI belum teruji |
| File tidak terduplikasi tanpa alasan | lulus; `home.js` adalah stub 99.0.0 yang disengaja, tombol Detail tidak lagi ada di skrip terpisah |
| Poin manifest, build Store, proses rilis, privasi | N/A: ruang lingkup hanya dua skrip |

## Langkah berikutnya

- Dapatkan dari akun yang gagal: alamat halaman setelah login, apakah tombol Detail muncul, pesan yang tampil, dan kode HTTP di tab Network. Dengan itu temuan 1 dan 2 bisa dipastikan atau ditutup.
- Putuskan: apakah `detailKartu` dilepas dari batasan `/` (temuan 1), dan apakah `detailKartu`/sebagian `tombolMenu` dijadikan private (temuan 3).
- Perbaikan temuan 4–6, 8, 10 dibuat sebagai PR terpisah setelah ada persetujuan.
