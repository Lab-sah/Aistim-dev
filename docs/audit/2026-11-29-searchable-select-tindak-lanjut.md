# Audit searchable-select tindak lanjut — 2026-11-29

- Repo: Lab-sah/Aistim-dev
- Commit saat audit: 68e253d (branch `ccr-ecd63331-wpf0a8`, belum di-merge ke `main`)
- Versi: `@version` 1.0.1 (`scripts/searchable_select.js`, naik dari 1.0.0). `manifest.json` tidak berubah.
- Auditor: Agen Claude Code
- Ruang lingkup: status temuan 1 sampai 8 dari [2026-11-29-searchable-select.md](2026-11-29-searchable-select.md) setelah perbaikan di `67685e2`. Checklist Web Store tidak diperiksa ulang: perbaikan hanya menyentuh satu userscript, dan poin kode (`eval`, `innerHTML`, kredensial) tetap berlaku seperti audit sebelumnya karena tidak ada kode baru yang memakainya.

## Metode dan pengujian

- `node --check scripts/searchable_select.js`: lulus.
- `node docs/audit/fixtures/2026-11-29-searchable-select.js`: 8 dari 8 lulus (popup terbuka, ARIA, opsi disabled tidak terpilih, event `input` lalu `change`, select multiple tidak dicegat, popup menutup bila select diganti).
- `python3 tools/cek_pr.py origin/main`: `@version` naik 1.0.0 → 1.0.1, tidak ada kesalahan.
- Batasan: uji memakai halaman buatan di Chromium (Playwright), bukan halaman ERZAP sungguhan, dan `transpembelian.js` serta `piutang.js` tidak dijalankan bersama skrip ini. Kecocokan dengan keduanya hanya dijaga dengan tidak mengubah class `.trk5-pop` dan struktur `li[data-value]`.
- Menjalankan ulang: dari root repo, perintah di atas (butuh Node.js dan Playwright dengan Chromium).

## Koreksi terhadap audit sebelumnya

- Tidak ada.

## Temuan

| # | Tingkat | Lokasi | Temuan | Status |
|---|---------|--------|--------|--------|
| 1 | Sedang | scripts/searchable_select.js:75 | Ketergantungan `.trk5-pop` dari `transpembelian.js` dan `piutang.js`. | Diperbaiki (67685e2): komentar ketergantungan ditambahkan, class dan struktur tidak diubah |
| 2 | Rendah | scripts/searchable_select.js:70 | Flag `window.__trkV5` bisa bentrok dengan skrip Transfer Kas di luar repo. | Terbuka (belum terbukti, nama flag sengaja tidak diubah) |
| 3 | Rendah | scripts/searchable_select.js:116 | Hanya `change` yang dipicu. | Diperbaiki (67685e2): `input` dipicu lebih dulu, lalu `change` |
| 4 | Rendah | scripts/searchable_select.js:154 | `select multiple`, opsi `disabled`. | Diperbaiki (67685e2): select `multiple` atau `size` > 1 dibiarkan bawaan browser; opsi disabled tampil redup dan tidak bisa dipilih. `<optgroup>` tidak diberi tampilan khusus |
| 5 | Rendah | scripts/searchable_select.js:97 | Select diganti AJAX saat popup terbuka. | Diperbaiki (67685e2) untuk select yang diganti. `<select>` di dalam iframe tetap tidak dijangkau (Terbuka) |
| 6 | Rendah | scripts/searchable_select.js:86 | Popup tanpa ARIA; spasi selalu membuka popup. | Diperbaiki sebagian (67685e2): ARIA combobox/listbox/option ditambahkan. Perilaku tombol spasi tidak diubah (Terbuka) |
| 7 | Info | scripts/searchable_select.js:59 | Pencocokan nama kasir memakai substring. | Dikoreksi (tidak perlu tindakan, `searchableSelect` bersifat publik) |
| 8 | Rendah | docs/audit/fixtures/ | Tidak ada fixture uji. | Diperbaiki (68e253d): `fixtures/2026-11-29-searchable-select.js` |

## Langkah berikutnya

- Keputusan pemilik untuk temuan 2 dan 6 (spasi), serta iframe pada temuan 5: apakah perlu ditangani.
- Setelah merge, cek di halaman ERZAP sungguhan bahwa `transpembelian.js` (termin KONSINASI/Tempo Marketplace) dan `piutang.js` (Jenis Potongan/Penyesuaian) tetap memblokir opsinya.
