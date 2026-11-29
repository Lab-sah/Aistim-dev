# Audit searchable-select — 2026-11-29

- Repo: Lab-sah/Aistim-dev
- Commit saat audit: c29e855779d48c047db6b246ee4d80cc55f6f033
- Versi: `@version` 1.0.0 (`scripts/searchable_select.js`). Versi `manifest.json` 2.11.1 tidak dinaikkan dan tidak diubah audit ini.
- Auditor: Agen Claude Code
- Ruang lingkup: satu skrip, `scripts/searchable_select.js` (188 baris): hak akses (`AKSES_JSON`), popup pencarian pengganti `<select>`, penanganan mouse dan keyboard, serta kaitannya dengan skrip lain yang memakai class `.trk5-pop`. Checklist Web Store (`checklist-web-store.md`) tidak diperiksa poin demi poin karena audit ini hanya menyentuh satu userscript, bukan ekstensi. Bagian yang relevan dicatat di "Hasil checklist". Tidak diperiksa: perilaku di halaman ERZAP sungguhan, isi `transpembelian.js` dan `piutang.js` selain baris yang merujuk `.trk5-pop`.

## Metode dan pengujian

- Pembacaan kode penuh (static review), tanpa menjalankan skrip di browser.
- `node --check scripts/searchable_select.js`: lulus.
- `grep` untuk `__trkV5`, `trk5-`, dan `searchable_select` di seluruh repo (`*.js`, `*.json`, `docs/`).
- Tidak ada fixture. Pengujian perilaku di Chromium (Playwright) tidak dilakukan, sehingga temuan 2 sampai 6 berasal dari pembacaan kode dan belum dibuktikan di halaman nyata.
- Menjalankan ulang: `node --check scripts/searchable_select.js`, lalu `grep -rn "__trkV5\|trk5-" --include=*.js .`

## Koreksi terhadap audit sebelumnya

- Tidak ada. `2026-11-20-auto-reload-fetch.md:60` menyebut skrip ini hanya memantau DOM lewat interval atau MutationObserver. Pada commit ini skrip tidak memakai interval maupun MutationObserver; ia memakai listener `pointerdown`, `keydown`, `scroll`, dan `resize` (baris 154 sampai 187). Kesimpulan audit itu (tidak ada auto-reload fetch) tidak terpengaruh.

## Hasil checklist

Hanya poin yang menyentuh skrip ini.

- [x] Tidak ada `eval`, `new Function`, `document.write`.
- [x] Tidak ada `createElement('script')`. Hanya `style`, `div`, `input`, `ul`, `li`.
- [x] `innerHTML` hanya dipakai untuk mengosongkan daftar (`ul.innerHTML = ''`, baris 127). Teks opsi masuk lewat `textContent` (baris 131, 140).
- [x] Tidak ada kredensial, token, atau `console.log`. `console.error` (baris 49) hanya mencetak pesan galat parse JSON.
- [x] `@match` dipersempit ke `*.erzap.com` dan `erzap.com`. Tidak ada `<all_urls>`.
- [x] Skrip terdaftar di `scripts/index.json:47`.
- N/A Poin manifest, build Store, privasi, dan rilis: tidak berlaku untuk satu userscript.
- [ ] Ada cara menguji: belum. Tidak ada fixture untuk skrip ini (temuan 8).

## Temuan

| # | Tingkat | Lokasi | Temuan | Status |
|---|---------|--------|--------|--------|
| 1 | Sedang | scripts/searchable_select.js:75 | Class `.trk5-pop` dipakai bersama skrip lain: `transpembelian.js:77,103` dan `piutang.js:96,117,247,282` membaca dan menimpa tampilan `.trk5-pop li`. Mengganti nama class atau struktur popup di skrip ini merusak keduanya. Tidak ada komentar di skrip ini yang menyebut ketergantungan itu. | Terbuka |
| 2 | Rendah | scripts/searchable_select.js:70 | Flag `window.__trkV5` bernama bersama gaya "Transfer Kas". Di repo ini tidak ada skrip lain yang memakainya. Jika skrip Transfer Kas di luar repo memakai flag yang sama dan berjalan lebih dulu, skrip ini berhenti tanpa pesan. Belum dibuktikan. | Terbuka |
| 3 | Rendah | scripts/searchable_select.js:116 | `choose` hanya memicu `change`, tidak `input`. Halaman yang mendengarkan `input` tidak bereaksi. | Terbuka |
| 4 | Rendah | scripts/searchable_select.js:154 | `<select multiple>` tetap dicegat `pointerdown`, padahal popup hanya bisa memilih satu nilai. Opsi `disabled` dan `<optgroup>` juga tidak ditangani: opsi nonaktif tampil dan bisa dipilih (kecuali ditimpa `transpembelian.js`). | Terbuka |
| 5 | Rendah | scripts/searchable_select.js:97 | `cur` menunjuk elemen `<select>` yang bisa diganti AJAX saat popup terbuka. Pilihan lalu ditulis ke elemen yang sudah lepas dari halaman. `<select>` di dalam iframe juga tidak dijangkau. | Terbuka |
| 6 | Rendah | scripts/searchable_select.js:86 | Popup tanpa `role="combobox"`/`listbox` dan `aria-activedescendant`, jadi tidak terbaca pembaca layar. Spasi pada `<select>` selalu membuka popup (baris 167) dan menggantikan perilaku ketik-untuk-lompat bawaan. | Terbuka |
| 7 | Info | scripts/searchable_select.js:59 | Nama kasir dicocokkan dengan `indexOf` (substring). Tidak berdampak karena `searchableSelect` bersifat publik; baru relevan jika ada fitur private. Komentar baris 20 sudah menyatakan ini bukan pengamanan. | Dikoreksi (tidak perlu tindakan sekarang) |
| 8 | Rendah | docs/audit/fixtures/ | Tidak ada fixture pengujian untuk skrip ini. | Terbuka |

## Langkah berikutnya

- Beri komentar di skrip ini yang menyebut `.trk5-pop` dipakai `transpembelian.js` dan `piutang.js` (temuan 1).
- Putuskan apakah temuan 3 sampai 6 diperbaiki. Perbaikan lewat PR terpisah, dan menaikkan `@version` skrip memicu rilis, jadi perlu persetujuan pemilik.
- Buat fixture Playwright (`docs/audit/fixtures/2026-11-29-searchable-select.js`) untuk membuktikan temuan 3 sampai 5 sebelum memperbaikinya.
