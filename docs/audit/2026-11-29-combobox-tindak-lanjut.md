# Audit combobox tindak lanjut — 2026-11-29

- Repo: Lab-sah/Aistim-dev
- Commit saat audit: 55e74c9 (branch `ccr-ecd63331-wpf0a8`, belum di-merge ke `main`)
- Versi: `erzap_kelola_servis.js` 1.0.1, `rakstok.js` 1.27.23, `auditlaporan.js` 1.1.2. `manifest.json` 2.11.1 tidak berubah.
- Auditor: Agen Claude Code
- Ruang lingkup: status temuan 1 sampai 9 dari [2026-11-29-combobox.md](2026-11-29-combobox.md). Temuan 2 sudah diperbaiki di PR #145 (`e86f431`). Checklist Web Store tidak diperiksa ulang: perubahan hanya di `scripts/`, tanpa `eval`, `innerHTML` baru, atau kredensial.

## Metode dan pengujian

- `node --check` untuk ketiga skrip: lulus.
- `python3 tools/cek_pr.py origin/main`: `@version` ketiga skrip naik, tidak ada kesalahan.
- `node docs/audit/fixtures/2026-11-29-combobox.js` (temuan 2) tetap berlaku dan tidak diubah.
- Batasan: perbaikan temuan 4, 5, 7, 8, 9 hanya diperiksa lewat pembacaan kode. Skrip-skrip ini bergantung pada halaman ERZAP yang butuh login (dan `rakstok.js` berjalan di dalam iframe Penentuan Rak), jadi tidak ada fixture perilaku untuk perbaikan ini. Pembaca layar tidak diuji.

## Koreksi terhadap audit sebelumnya

- Temuan 6 tidak dianggap cacat: pemilik memutuskan perilaku chip "N outlet dipilih" (× menghapus semua pilihan) dan Backspace sudah sesuai.

## Temuan

| # | Tingkat | Lokasi | Temuan | Status |
|---|---------|--------|--------|--------|
| 1 | Sedang | popup/popup.js:311 | Enter memilih item yang salah di combobox Cari script. | Perlu keputusan (pemilik): perbaikan siap, tetapi menyentuh `popup/` sehingga butuh kenaikan versi ekstensi dan upload ulang Web Store, yang belum disetujui |
| 2 | Sedang | scripts/rakstok.js:2131, scripts/auditlaporan.js:342 | Daftar tertutup saat scrollbar diklik. | Diperbaiki (e86f431) |
| 3 | Rendah | popup/popup.js:284 | Saran popup hanya menyaring nama. | Terbuka (menyentuh `popup/`, ikut rilis ekstensi berikutnya) |
| 4 | Rendah | scripts/erzap_kelola_servis.js:663 | Listener `scroll`/`resize` menumpuk. | Diperbaiki (55e74c9): dipasang sekali dan memanggil combobox yang aktif |
| 5 | Rendah | scripts/rakstok.js:2125 | Log dan chip dibangun ulang di setiap ketikan. | Diperbaiki (55e74c9): hanya saat daftar dibuka dari keadaan tertutup |
| 6 | Rendah | scripts/auditlaporan.js:264 | × pada chip ringkasan menghapus semua pilihan. | Dikoreksi (keputusan pemilik: perilaku dibiarkan) |
| 7 | Rendah | scripts/auditlaporan.js:202 | Galat muat outlet tampil sebagai "Outlet tidak ditemukan". | Diperbaiki (55e74c9): HTTP gagal atau daftar kosong tampil "Gagal memuat outlet" |
| 8 | Rendah | scripts/erzap_kelola_servis.js:560 | Daftar teknisi bisa keluar dari layar bawah. | Diperbaiki (55e74c9): dibuka ke atas bila ruang bawah < 128 px dan ruang atas lebih lega |
| 9 | Rendah | beberapa | Aksesibilitas combobox. | Diperbaiki sebagian (55e74c9): ARIA combobox/listbox/option dan `aria-activedescendant` di ketiga skrip, × chip rak bisa dipakai dengan keyboard. Bagian `popup/popup.js` Terbuka (ikut rilis ekstensi berikutnya) |

## Langkah berikutnya

- Setelah merge, cek di ERZAP: filter Teknisi di Kelola Servis (termasuk saat kotak di dekat bawah layar), daftar rak di Penentuan Rak, dan daftar outlet di Audit Akun/Neraca.
- Temuan 1, 3, dan bagian popup temuan 9 digabung dengan rilis ekstensi berikutnya.
