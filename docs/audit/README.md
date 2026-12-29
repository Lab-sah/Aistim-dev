# Audit

Setiap audit repo ini disimpan di folder ini, supaya bisa dijadikan acuan audit berikutnya dan untuk menyamakan standar sebelum unggah ke Chrome Web Store.

## Aturan wajib

1. **Nama file** `YYYY-MM-DD-<ruang-lingkup>.md`. Ruang lingkup ditulis singkat dan tidak mengulang kata "audit". Contoh: `2026-11-06-auditanalisa.md`, bukan `2026-11-06-audit-auditanalisa.md`.
2. **Field wajib di header**: Repo, Commit saat audit (hash penuh atau 7 karakter, bukan nama branch), Versi (versi `manifest.json` untuk audit ekstensi, atau `@version` skrip untuk audit skrip), dan Ruang lingkup. Field yang tidak berlaku ditulis `N/A` dengan alasan singkat.
3. **Bagian "Koreksi terhadap audit sebelumnya" wajib ada.** Kalau tidak ada koreksi, tulis "Tidak ada".
4. **Checklist**: setiap poin di [checklist-web-store.md](checklist-web-store.md) harus ditandai `lulus`, `belum`, atau `N/A` (dengan alasan). Audit yang tidak memeriksa checklist harus menyebutkan itu di Ruang lingkup.
5. **Setiap temuan** punya lokasi `path:baris` yang bisa dicek ulang, serta status: `Diperbaiki` (dengan hash commit), `Terbuka`, `Perlu keputusan`, atau `Dikoreksi` (dengan alasan).
6. **Hasil pengujian harus bisa diulang**. Data uji buatan disimpan di `docs/audit/fixtures/` dengan nama yang menunjuk ke audit terkait. Kalau alat tidak tersedia (misalnya Node.js), tulis alat yang dipakai sebagai gantinya dan batasan pengujiannya.
7. **Tidak mengubah kode** dalam audit. Perbaikan dibuat sebagai PR terpisah dan dirujuk di status temuan.
8. **Audit yang sudah dibuat tidak diubah lagi.** Audit baru dibuat sebagai file baru dan merujuk audit sebelumnya.
9. **Disimpan lewat Pull Request**, karena `main` diproteksi (check `cek` wajib).

## Template

```markdown
# Audit <ruang lingkup> — YYYY-MM-DD

- Repo: Lab-sah/Aistim-dev
- Commit saat audit: <hash>
- Versi: <versi manifest, atau @version skrip; N/A jika tidak berlaku>
- Auditor: <nama agen atau orang>
- Ruang lingkup: <apa yang diperiksa dan apa yang tidak, termasuk checklist yang dipakai>

## Metode dan pengujian

- <alat yang dipakai, dan alat yang tidak tersedia beserta gantinya>
- <data uji di docs/audit/fixtures/ jika ada>
- <cara menjalankan ulang pengujian>

## Koreksi terhadap audit sebelumnya

- Tidak ada / <uraian>

## Temuan

| # | Tingkat | Lokasi | Temuan | Status |
|---|---------|--------|--------|--------|
| 1 | Tinggi/Sedang/Rendah | path:baris | ... | Diperbaiki (hash) / Terbuka / Perlu keputusan / Dikoreksi |

## Langkah berikutnya
- ...
```

## Daftar audit

- [2026-11-06-audit.md](2026-11-06-audit.md): audit awal (keamanan, build Web Store, struktur repo).
- [2026-11-06-auditanalisa.md](2026-11-06-auditanalisa.md): audit skrip `scripts/auditanalisa.js` 1.1.0 (perhitungan angka, Laba Rugi dan Neraca).
- [2026-11-06-userscripts.md](2026-11-06-userscripts.md): audit semua skrip di `scripts/` (parsing, HTML dinamis, rekaman, aksi yang mengubah data).
- [2026-11-29-board.md](2026-11-29-board.md): penggabungan Aistim Board ke Aistim Tool (tab baru, saklar Board, jam, lokasi sholat, build dan privasi), dengan uji ulang `fixtures/2026-11-29-board.js`.
- [2026-11-29-board-tindak-lanjut.md](2026-11-29-board-tindak-lanjut.md): status temuan audit board setelah perbaikan (kalender, Nominatim, laju jam), dengan uji ulang `fixtures/2026-11-29-board-tindak-lanjut.js`.
- [2026-11-29-searchable-select.md](2026-11-29-searchable-select.md): audit skrip `scripts/searchable_select.js` 1.0.0 (combobox pengganti `<select>`, hak akses, ketergantungan `.trk5-pop`).
- [2026-11-29-searchable-select-tindak-lanjut.md](2026-11-29-searchable-select-tindak-lanjut.md): status temuan audit searchable-select setelah perbaikan (1.0.1), dengan uji ulang `fixtures/2026-11-29-searchable-select.js`.
- [2026-11-29-combobox.md](2026-11-29-combobox.md): audit combobox di `popup/popup.js`, `erzap_kelola_servis.js`, `rakstok.js`, dan `auditlaporan.js` (keyboard, fokus, siklus hidup, aksesibilitas), dengan uji `fixtures/2026-11-29-combobox.js`.
- [2026-12-07-semua.md](2026-12-07-semua.md): audit semua skrip di `scripts/` pada commit 8f7865e (konsistensi indeks, build Store, `innerHTML`, `new Function` di Data Poin), tanpa fixture.
- [2026-12-11-pelanggan.md](2026-12-11-pelanggan.md): audit skrip `scripts/pelanggan.js` 2.8.0 (Tombol Profil dan Data Poin: akses, `innerHTML`, `new Function`, pemformat angka di halaman Lihat), tanpa fixture.
- [2026-12-13-auditneracasaldo.md](2026-12-13-auditneracasaldo.md): audit skrip `scripts/auditneracasaldo.js` 1.6.6 (akses, logika audit, popup Buku Besar, pengisian otomatis, `innerHTML`), tanpa fixture.
- [2026-12-29-main-home-saldokasir.md](2026-12-29-main-home-saldokasir.md): audit skrip `scripts/erzap_main_home.js` 1.32.0 (tombol menu, blok Detail dari detailtransaksi 1.68.0) dan `scripts/saldokasir.js` 1.10.1 (akses, pengambilan data, Stop, pengamat DOM), dengan uji `fixtures/2026-12-29-main-home-saldokasir.js`.
- [2026-12-29-main-home-saldokasir-tindak-lanjut.md](2026-12-29-main-home-saldokasir-tindak-lanjut.md): status temuan audit Main Home dan Saldo Kasir setelah perbaikan (Home 1.33.0, saldokasir 1.10.2), dengan uji ulang `fixtures/2026-12-29-main-home-saldokasir-tindak-lanjut.js`.
