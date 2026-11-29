# Audit board tindak lanjut — 2026-11-29

- Repo: Lab-sah/Aistim-dev
- Commit saat audit: 1f0b27d (branch `Aistim-board`, belum di-merge ke `main`)
- Versi: 2.10.8 (`manifest.json`, belum dinaikkan). Board: 1.4.87 (`board/versi.json`)
- Auditor: Agen Claude Code
- Ruang lingkup: status temuan 1 sampai 8 dari [2026-11-29-board.md](2026-11-29-board.md) setelah perbaikan. Checklist `docs/audit/checklist-web-store.md` tidak diperiksa ulang seluruhnya; poin yang berubah karena perbaikan ini disebut di bawah. Temuan 9 sampai 13 sudah berstatus Diperbaiki di audit sebelumnya dan tidak diulang.

## Metode dan pengujian

- `node --check board/script.js`: lulus.
- Uji tindak lanjut: `node docs/audit/fixtures/2026-11-29-board-tindak-lanjut.js` (5 dari 5 lulus). Isinya: kalender tidak diminta saat tab baru dibuka dan dimuat setelah "Lihat semua", dua permintaan Nominatim berjarak 1100 ms, nama lokasi akhir benar, dan laju gambar jam analog 17,7 per detik saat fokus.
- Uji audit sebelumnya dijalankan ulang tanpa diubah: `node docs/audit/fixtures/2026-11-29-board.js` (20 dari 20 lulus).
- Batasan: `document.hasFocus()` di Chromium headless bernilai benar, jadi cabang "jendela tidak fokus" (sekali per detik) hanya diperiksa lewat kode, tidak lewat uji.

## Koreksi terhadap audit sebelumnya

- Tidak ada.

## Perubahan pada checklist

- **Kebijakan privasi:** baris `calendar.google.com` di `privacy-policy.html` poin 5 kini berbunyi "Hanya setelah Anda menekan Lihat semua pada kartu Kalender libur", sesuai perilaku baru. Poin checklist ini tetap `belum`, karena kontak masih kosong (temuan 2).
- Poin lain tidak berubah dari audit sebelumnya.

## Temuan

| # | Tingkat | Lokasi | Temuan | Status |
|---|---------|--------|--------|--------|
| 1 | Tinggi | manifest.json:4 | `version` masih 2.10.8. Upaya menaikkan ke 2.11.0 (beserta `VERSION` di `background/background.js:1` dan `content/content.js:4`) ditahan pengaman sesi, karena aturan repo meminta persetujuan pemilik yang tegas untuk kenaikan versi. | Perlu keputusan (pemilik) |
| 2 | Tinggi | privacy-policy.html:119 | Kontak `[NAMA PENGEMBANG]` dan `[ALAMAT KONTAK]` belum diisi. Datanya harus dari pemilik dan tidak boleh dikarang. | Terbuka |
| 3 | Sedang | manifest.json:46 | Risiko tujuan tunggal karena `chrome_url_overrides`. Tidak bisa diselesaikan di kode tanpa memisah ekstensi lagi. | Perlu keputusan |
| 4 | Sedang | board/newtab.html:120 | Google Calendar kini memakai `data-src` dan baru dimuat setelah "Lihat semua" (`board/script.js:350`). | Diperbaiki (1f0b27d) |
| 5a | Rendah | board/script.js:1853 | Laju Nominatim dibatasi paling banyak 1 permintaan per detik untuk seluruh Board (`giliranNominatim`). | Diperbaiki (1f0b27d) |
| 5b | Rendah | board/script.js:1871 | Identitas aplikasi untuk Nominatim belum ada. Browser tidak mengizinkan halaman mengubah `User-Agent`, dan `Referer` hanya bisa berisi asal ekstensi sendiri. Pilihannya: parameter `email=` berisi alamat kontak proyek, atau server perantara milik sendiri. | Perlu keputusan |
| 6 | Rendah | board/versi.json:1 | Versi Board tetap 1.4.87. Kenaikan ke 1.5.0 ditahan bersama temuan 1. | Perlu keputusan (pemilik) |
| 7 | Rendah | board/script.js:964 | Jam analog turun dari sekitar 30 ke sekitar 20 gambar per detik saat jendela fokus, dan sekali per detik saat tidak fokus. Tetap berhenti saat tab tersembunyi. | Diperbaiki (1f0b27d) |
| 8 | Sedang | docs/board.md:27 | Kode Board masih ada di dua repo sampai `Lab-sah/Aistim.board` dipensiunkan setelah rilis Store disetujui. | Perlu keputusan |

## Langkah berikutnya

- Pemilik menyetujui nomor versi secara tegas (usulan: Tool 2.11.0, Board 1.5.0), lalu versi dinaikkan dan `docs/store/03-popup.png` dibuat ulang.
- Pemilik memberikan nama dan alamat kontak untuk `privacy-policy.html` poin 13, dan memutuskan apakah alamat itu juga dipakai sebagai `email=` Nominatim (temuan 5b).
- Setelah dua hal di atas: PR `Aistim-board` ke `main`, dengan check `cek` lulus.
