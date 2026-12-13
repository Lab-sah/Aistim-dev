# Audit auditneracasaldo.js (Audit Neraca Saldo) — 2026-12-13

- Repo: Lab-sah/Aistim-dev
- Commit saat audit: 60f532f
- Versi: `@version` skrip 1.6.6 (`scripts/auditneracasaldo.js`, 1088 baris); temuan 8 ditambahkan setelah laporan pengguna dan diperbaiki di 1.6.7; cek akses Buku Besar (temuan 1) dikembalikan di 1.6.8. Manifest N/A (tidak diperiksa)
- Auditor: Claude (Sonnet 5.5)
- Ruang lingkup: hanya `scripts/auditneracasaldo.js`: hak akses, logika `audit()`, popup Buku Besar (pengambilan data, siklus hidup, tampilan mobile/desktop), pengisian otomatis halaman Buku Besar dari tautan, titik `innerHTML`, `fetch`. Tidak diperiksa: skrip lain, build Store, privacy policy, kebenaran angka terhadap data ERZAP asli. Checklist Web Store hanya dipakai untuk poin yang menyangkut satu skrip (lihat tabel).

## Metode dan pengujian

- Sintaks: `node --check scripts/auditneracasaldo.js` (lulus).
- Pembacaan kode: bagian akses, `audit()`, `bbHalaman`/`bbSemua`/`muatBB`, `renderBB`/`tutupBB`, `bukuBesar()`, dan semua titik `innerHTML`; pemindaian pola `new Function|eval|document.write|console|innerHTML|fetch|submit`.
- Tampilan popup: CSS diambil dari skrip, dirender dengan data contoh di Chromium (Playwright) pada lebar 390px dan 1280px; diperiksa tidak ada overflow halaman dan tabel dapat digeser. Data contoh dibuat ad hoc, tidak disimpan di `docs/audit/fixtures/`.
- Tidak ada pengujian dengan sesi ERZAP asli, jadi alur klik lalu tutup popup saat memuat dan perhitungan terhadap data nyata belum teruji.
- Pengujian ulang: jalankan perintah sintaks di atas dan baca baris yang dirujuk pada commit 60f532f.

## Koreksi terhadap audit sebelumnya

- Tidak ada. Audit sebelumnya (`2026-12-07-semua.md`, `2026-11-06-userscripts.md`) tidak membahas skrip ini secara khusus dan tidak diubah.

## Hasil pemeriksaan

- Akses (`AKSES_JSON`, baris 1017): fitur `auditNeracaSaldo` private; role `pusat` (SURYO, SENTOT) berfitur `*`. Pencocokan nama potongan teks dari `#info_kasir` (baris 1053), sesuai README. JSON salah menutup akses (baris 1043). Tampilan saja, server tetap memeriksa.
- Panel di halaman Neraca Saldo melewati `bolehFitur('auditNeracaSaldo')`. Pengisian otomatis di halaman Buku Besar (`bukuBesar()`) tidak melewati cek akses sejak 1.6.8 (dikembalikan seperti 1.6.4, lihat temuan 1).
- `audit()` memeriksa: keseimbangan total debit/kredit (awal, pergerakan, akhir), jumlah akun terhadap baris total, Awal + Pergerakan = Akhir, saldo tidak normal per grup, Saldo Awal = Saldo Akhir bulan lalu (hanya akun neraca; persediaan hanya peringatan), dan akun yang hilang dari bulan lalu. Toleransi 0,5.
- Data server ke `innerHTML` (baris 439, 654, 665, 902): nilai dari laporan, outlet, dan Buku Besar lewat `esc()`; sisanya string tetap atau angka. Tidak ditemukan data mentah tanpa escape. `bukuBesar()` memakai `textContent` untuk teks dari hash (baris ~985-1010).
- Tidak ada `eval`, `new Function`, atau `document.write`. `console` hanya `console.error` untuk AKSES_JSON tidak valid.
- `fetch` selalu `same-origin` ke endpoint ERZAP yang sama dengan halaman; tidak ada layanan luar.
- Popup Buku Besar: maksimal 10 halaman, pelebaran rentang sampai 12 bulan jika bulan kosong, pembatalan lewat `bbSeq`.

## Temuan

| # | Tingkat | Lokasi | Temuan | Status |
|---|---------|--------|--------|--------|
| 1 | Rendah | `scripts/auditneracasaldo.js:973-1006` (`bukuBesar()`) | Pengisian otomatis Buku Besar dari tautan `#ans=...` berjalan untuk semua user tanpa cek akses fitur private `auditNeracaSaldo`. Dampak kecil (hanya mengisi dan mengirim form yang memang bisa dibuka user itu). | Diperbaiki di 2f7f2d3 (PR #194, 1.6.5), lalu dikembalikan seperti 1.6.4 atas keputusan pemilik di 1.6.8 (PR #196). Saat ini terbuka dan diterima: pengisian otomatis Buku Besar berjalan untuk semua user |
| 2 | Rendah | `scripts/auditneracasaldo.js:909-914` (`tutupBB`), `muatBB` | Popup yang ditutup saat data masih dimuat muncul lagi setelah pemuatan selesai, karena `tutupBB()` tidak membatalkan `bbSeq` dan tidak mengosongkan `S.bb`. | Diperbaiki (60f532f, PR #195, 1.6.6); belum diuji di ERZAP asli |
| 3 | Rendah | `scripts/auditneracasaldo.js:155-170` (CSS popup) | Popup tidak responsif di HP: lebar tetap `min(1200px,96vw)`, tinggi `94vh`, tabel tanpa lebar minimum. | Diperbaiki (60f532f, PR #195, 1.6.6); diuji dengan data contoh di 390px dan 1280px |
| 4 | Rendah | `scripts/auditneracasaldo.js:48`, `:789` | `num()` membaca tanda `-` atau `(` di mana pun sebagai negatif, sedangkan `pn()` hanya membaca `-`. Aman untuk format `Rp 1,000.00`, rapuh jika format ERZAP berubah. | Terbuka |
| 5 | Rendah | `scripts/auditneracasaldo.js:777-788` | Token CSRF Buku Besar (`bbToken`) di-cache seumur halaman; jika sesi habis popup menampilkan "Gagal: ..." dan perlu muat ulang halaman. | Terbuka |
| 6 | Rendah | `scripts/auditneracasaldo.js:387` | `window.__ans = S` membuka seluruh hasil audit (angka per outlet) ke konsol dan skrip lain di halaman yang sama. Tampaknya untuk debugging. | Perlu keputusan |
| 7 | Info | `scripts/auditneracasaldo.js:224-228` | Gagal memuat daftar outlet ditelan (`S.daftar = []`); pengguna hanya melihat pesan "Daftar outlet gagal dimuat" tanpa sebab. | Terbuka |
| 8 | Rendah | `scripts/auditneracasaldo.js:128-129` (CSS `.ans-akun`, dipakai `tabelAkun()` di tab Rincian Outlet dan Gabungan) | Tabel akun kurang responsif di HP: kolom "Daftar Akun" selalu 300px sehingga hampir seluruh lebar layar habis dan kolom angka sulit dilihat. Dilaporkan pengguna setelah audit selesai. | Diperbaiki (95fb1b6 di branch PR #196, 1.6.7; hash final setelah squash merge berbeda); diuji dengan data contoh di 390px dan 1280px, belum di ERZAP asli |

## Checklist Web Store (poin yang berlaku untuk skrip)

| Poin | Status |
|------|--------|
| Tidak ada `eval`, `new Function`, `document.write` | lulus |
| Kode diunduh lalu dijalankan | lulus (hanya HTML laporan yang dibaca dengan `DOMParser`) |
| Data ke `innerHTML` sudah di-escape | lulus pada semua titik |
| Tidak ada kredensial/token di kode | lulus (token CSRF dibaca saat dipakai, hanya di memori) |
| Tidak ada `console.log` data sensitif | lulus |
| Poin manifest, build, rilis, privasi | N/A: audit hanya satu skrip |
| Ada cara menguji perubahan | belum: tidak ada tes otomatis; uji manual di halaman Erzap |

## Langkah berikutnya

- Uji manual di ERZAP: klik badge temuan, tutup popup sebelum selesai, ulangi di HP.
- Putuskan temuan 6 (`window.__ans`) dan perbaiki temuan 4, 5, 7 bila dianggap perlu, sebagai PR terpisah.
