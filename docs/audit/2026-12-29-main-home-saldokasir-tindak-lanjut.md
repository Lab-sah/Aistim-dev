# Tindak lanjut audit Main Home dan Saldo Kasir — 2026-12-29

- Repo: Lab-sah/Aistim-dev
- Commit saat audit: 9ab2334
- Versi: `@version` skrip `scripts/erzap_main_home.js` 1.33.0 dan `scripts/saldokasir.js` 1.10.2. Manifest N/A
- Auditor: Claude (Sonnet 5.5)
- Ruang lingkup: status temuan dari [2026-12-29-main-home-saldokasir.md](2026-12-29-main-home-saldokasir.md) setelah perbaikan di PR #218 (commit 9ab2334). Hanya temuan yang diperbaiki yang diuji ulang. Tidak diperiksa: tampilan di halaman ERZAP asli dan akun selain SENTOT.

## Metode dan pengujian

- Sintaks: `--check` pada kedua skrip (lulus). Node.js tidak terpasang, jadi dipakai Electron milik Visual Studio Code dengan `ELECTRON_RUN_AS_NODE=1`.
- Pengujian: `docs/audit/fixtures/2026-12-29-main-home-saldokasir-tindak-lanjut.js` (15 pemeriksaan, semua lulus pada 9ab2334) dengan DOM tiruan minimal.
- Batasan: tombol Detail hanya diuji sampai terpasang di kartu tiruan; alur klik dan pengambilan data tidak teruji tanpa sesi ERZAP asli. Jeda `saldokasir.js` diuji dengan `fetch` tiruan.
- Pengujian ulang: dari akar repo, `node docs/audit/fixtures/2026-12-29-main-home-saldokasir-tindak-lanjut.js` (atau perintah Electron di atas).
- Fixture audit sebelumnya (`2026-12-29-main-home-saldokasir.js`) menunjuk kode pada commit 3226534. Pada 9ab2334 pemeriksaan `TEMUAN ringkas(400)` dan `TEMUAN ringkas(499)` di dalamnya sengaja gagal karena temuan 8 sudah diperbaiki; fixture itu tidak diubah.

## Koreksi terhadap audit sebelumnya

- Temuan 11 pada audit sebelumnya ditulis sebagai kekurangan, tetapi setelah dibaca ulang dampaknya tidak ada: `angka()` di `scripts/saldokasir.js:280` hanya dipakai untuk uji nol (`!== 0` dan `=== 0`), sehingga tanda positif atau negatif tidak mengubah hasil. Status: Dikoreksi (tidak ada dampak fungsional; tidak diubah).

## Status temuan

| # | Tingkat | Lokasi | Temuan | Status |
|---|---------|--------|--------|--------|
| 1 | Sedang | `scripts/erzap_main_home.js` (guard awal) | Tombol Detail dibatasi alamat `/`. Sekarang `detailKartu` jalan di halaman mana pun yang punya kartunya; `tombolMenu` tetap hanya di beranda (`diBeranda`). Belum terbukti apakah ini penyebab laporan "selain SENTOT tidak bisa load data". | Diperbaiki (9ab2334) |
| 2 | Sedang | `scripts/erzap_main_home.js` (`ambilTeks`, `ambilTransaksi`) | Respons server per akun tidak teruji. | Perlu keputusan (butuh alamat halaman, pesan, dan kode HTTP dari akun yang gagal) |
| 3 | Sedang | `scripts/erzap_main_home.js` (`AKSES_JSON`) | Data keuangan `detailKartu` dan sebagian `tombolMenu` public. | Perlu keputusan |
| 4 | Sedang | `scripts/saldokasir.js` (`MAKS_BERSAMAAN`, `jalankanAntrean`) | Maks. 2 permintaan bersamaan (sebelumnya 4) dengan jeda 500 ms sebelum slot dipakai lagi. Diuji: 2 permintaan di awal, total 6, permintaan ke-3 menunggu ±500 ms. | Diperbaiki (9ab2334) |
| 5 | Rendah | `scripts/erzap_main_home.js` (tombol Stop di Grafik, `tombolSemuaOutlet`) | Stop di Grafik sekarang menaikkan `nomorSemua` dan mengosongkan `janji`; tombol di tab Per Outlet dikembalikan lewat `dihentikanLuar()`. Diuji pada tingkat teks kode, bukan alur klik. | Diperbaiki (9ab2334) |
| 6 | Rendah | `scripts/erzap_main_home.js` (akhir blok `detailKartu`) | Pengamat pemasang tombol Detail didebounce 300 ms. Diuji: pola debounce ada dan pengamat langsung hilang. | Diperbaiki (9ab2334) |
| 7 | Rendah | `scripts/erzap_main_home.js` (`ringkasanRiwayat`) | Observer tambahan di halaman jurnal; dampak pada jurnal ribuan baris tidak teruji. | Perlu keputusan |
| 8 | Rendah | `scripts/erzap_main_home.js` (`ringkas`) | Nilai di bawah Rp 1.000 tampil apa adanya. Diuji: 400 → "400", 499 → "499", 1500 → "2 rb", 1,5 juta → "1.5 jt", -400 → "-400". | Diperbaiki (9ab2334) |
| 9 | Rendah | `scripts/erzap_main_home.js` (`lapor` di `bukaJurnal`) | Target progres dari angka Rp pertama di kartu; belum bisa dibuktikan tanpa HTML kartu asli. | Terbuka |
| 10 | Rendah | `scripts/erzap_main_home.js` (`EXTRA`) | "Data PO" dan "Data Pesanan Pembelian" sama-sama ke `/pemesanans`. | Perlu keputusan (tujuan yang benar belum diketahui) |
| 11 | Rendah | `scripts/saldokasir.js:280` | Lihat bagian Koreksi. | Dikoreksi |
| 12 | Rendah | `scripts/erzap_main_home.js` (blok `detailKartu`) | Komentar kode hilang karena file Drive dipadatkan. | Terbuka |

## Langkah berikutnya

- Dari akun yang gagal: alamat halaman setelah login, apakah tombol Detail muncul, pesan yang tampil, dan kode HTTP di tab Network (temuan 2). Setelah temuan 1 diperbaiki, coba lagi dulu karena penyebabnya mungkin sudah hilang.
- Putuskan temuan 3 (pembatasan akses data keuangan), 7, dan 10.
