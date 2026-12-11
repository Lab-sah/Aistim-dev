# Audit pelanggan.js (Tombol Profil dan Data Poin) — 2026-12-11

- Repo: Lab-sah/Aistim-dev
- Commit saat audit: 8aec477
- Versi: `@version` skrip 2.8.0 (`scripts/pelanggan.js`, 749 baris); manifest N/A (tidak diperiksa)
- Auditor: Claude (Sonnet 5.5)
- Ruang lingkup: hanya `scripts/pelanggan.js`: hak akses, titik `innerHTML`, `new Function`, `fetch`, pemformat angka yang dijalankan `MutationObserver`, dan laporan pengguna bahwa tampilan halaman Lihat berubah saat tab Data Poin diklik. Tidak diperiksa: skrip lain, build Store, privacy policy, logika perhitungan statistik poin. Checklist Web Store hanya dipakai untuk poin yang menyangkut satu skrip (lihat tabel).

## Metode dan pengujian

- Sintaks: `ELECTRON_RUN_AS_NODE=1 <Electron VS Code> --check scripts/pelanggan.js` (lulus). Node.js tidak terpasang; hanya sintaks yang teruji, bukan perilaku.
- Pembacaan kode: seluruh bagian akses, pemformat, popup Data Poin, dan pemasangan tombol dibaca langsung; pemindaian pola `new Function|eval|innerHTML|fetch|console`.
- Tidak ada pengujian di browser dan tidak ada data uji buatan, jadi tidak ada berkas di `docs/audit/fixtures/`. Temuan 2 adalah dugaan dari kode, belum direproduksi di halaman Erzap.
- Pengujian ulang: jalankan perintah sintaks di atas dan baca baris yang dirujuk pada commit 8aec477.

## Koreksi terhadap audit sebelumnya

- Tidak ada. `2026-12-07-semua.md` tidak diubah; temuan 1 di bawah adalah temuan 1 audit tersebut, dengan rincian tambahan.

## Hasil pemeriksaan

- Akses (`AKSES_JSON`, baris 27-35): `profilKartu` dan `dataPoin` keduanya `public`; role `pusat` (SURYO, SENTOT, PUGUH, DIMAS, MANAJEMEN PUSAT) tidak berpengaruh selama keduanya public. Pencocokan nama berupa potongan teks (`indexOf`, baris 70), bukan kata utuh. JSON salah menutup akses.
- Tombol Data Poin hanya dipasang di Kartu Pelanggan (`.ic-foot`, baris 701); bukan di halaman Lihat.
- Data server ke `innerHTML` (baris 445-479, 551): nilai dari tabel respons memakai `esc()` (baris 409), termasuk `k`, `o`, sel riwayat, dan `rows[0][0]`. `esc` tidak mengubah tanda `'`, tetapi semua atribut yang diisi berkutip ganda. Angka lewat `fmt()`. Tidak ditemukan data mentah tanpa escape.
- Respons halaman (baris 533) dibaca dengan `DOMParser`, tidak dieksekusi. Respons `aktifitas_point` (baris 594) dieksekusi lewat `new Function` (temuan 1).
- Antrean permintaan: jarak minimal 4 detik per `fetch` data poin (`JEDA_MS`, baris 500).
- QR dibuat lokal (pustaka MIT Kazuhiko Arase); tidak ada permintaan ke layanan luar.
- `console`: hanya `console.error` untuk galat (baris 49, 731, 732); tidak mencetak data pelanggan.

## Checklist Web Store (poin yang berlaku untuk skrip)

| Poin | Status |
|------|--------|
| Tidak ada `eval`, `new Function`, `document.write` | belum: `new Function` di baris 490 (temuan 1) |
| Kode diunduh lalu dijalankan | belum: respons `aktifitas_point` dijalankan (temuan 1) |
| Data ke `innerHTML` sudah di-escape | lulus pada semua titik yang berisi data server |
| Tidak ada kredensial/token di kode | lulus (token CSRF dibaca dari halaman saat dipakai, tidak disimpan) |
| Tidak ada `console.log` data sensitif | lulus |
| Poin manifest, build, rilis, privasi | N/A: audit hanya satu skrip |
| Ada cara menguji perubahan | belum: tidak ada tes otomatis; uji manual di halaman Erzap |

## Temuan

| # | Tingkat | Lokasi | Temuan | Status |
|---|---------|--------|--------|--------|
| 1 | Sedang | scripts/pelanggan.js:490 | `parseRows` menjalankan `new Function('$','jQuery',js)` pada respons server. Hanya `$` dan `jQuery` diganti stub; `window`, `document`, `fetch` tetap terjangkau. Sumbernya domain Erzap sendiri. Alternatif: ambil string HTML `before('<tr>...')` dengan pola teks tanpa eksekusi. | Perlu keputusan |
| 2 | Sedang | scripts/pelanggan.js:289, 299, 322, 727-740 | `@match` `/pelanggans*` mencakup halaman Lihat, dan `MutationObserver` pada `document.body` menjalankan `formatAngka`, `formatPoinAwal`, `formatFilter` di sana. Tabel "Riwayat Poin" (`#tab_aktifitas_poin`) di halaman Lihat punya kolom "Poin Awal"; `formatPoinAwal` menimpa isi sel dengan `textContent` (angka berkoma, elemen anak hilang). `formatAngka` juga mengubah kolom ke-7 pada `tr.odd/even` di mana pun. Diduga penyebab tampilan berubah saat tab Data Poin diklik (laporan pengguna). Belum direproduksi. | Terbuka (perbaikan yang disarankan: batasi pemformat ke `location.pathname === '/pelanggans'`) |
| 3 | Rendah | scripts/pelanggan.js:27-35 | Kedua fitur `public`, sehingga Kartu dan Data Poin (riwayat poin pelanggan) terlihat semua kasir; role `pusat` tidak berpengaruh. Tampaknya disengaja (komentar baris 24). | Perlu keputusan |
| 4 | Rendah | scripts/pelanggan.js:70 | Nama dicocokkan sebagai potongan teks, bukan kata utuh seperti `auditsaldo.js`; "SURYO" cocok dengan "SURYOWATI". | Terbuka |
| 5 | Rendah | scripts/pelanggan.js:500-509 | Jeda 4 detik per permintaan membuat "Muat semua" lama untuk pelanggan dengan ribuan baris. Disengaja untuk meringankan server. | Terbuka (informasi) |
| 6 | Rendah | scripts/pelanggan.js:409 | `esc` tidak mengubah `'`. Aman selama atribut berkutip ganda; berisiko bila ada atribut berkutip tunggal kelak. | Terbuka (informasi) |

## Langkah berikutnya

- Keputusan pemilik: apakah `new Function` (temuan 1) diganti parsing teks.
- PR terpisah untuk temuan 2 (batasi pemformat ke halaman daftar, versi 2.8.1) setelah pemilik menyetujui; mintalah pengguna memastikan perubahan yang terlihat agar dugaan terkonfirmasi.
- Putuskan apakah `dataPoin` dipindah ke `private` (temuan 3) dan samakan pencocokan nama (temuan 4).
