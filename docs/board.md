# Board (tab baru)

Board adalah halaman tab baru di dalam Aistim Tool (`board/`): jam, kata harian, menu pintasan, jadwal sholat, latar, kalender, dan radio.
Dulu extension terpisah (repo `Lab-sah/Aistim.board`); sejak digabung, **repo ini satu-satunya sumber** dan repo lama dipensiunkan.

## Struktur

| Lokasi | Isi | Ikut zip store |
|---|---|---|
| `board/newtab.html`, `script.js`, `style.css`, `bg/` | kode dan latar Board | ya |
| `board/gerbang.js` | membaca saklar Board; mati = tab baru dialihkan ke `about:blank` | ya |
| `board/versi.json` | nomor versi Board yang tampil di popup | ya |
| `data/board/main.json` | menu bersama untuk semua pengguna | **tidak** |
| `data/board/quotes.json` | kata-kata harian | **tidak** |

Saklar Board ada di popup Aistim Tool (kunci `boardAktif` di `chrome.storage.local`, default aktif).

## Mengubah apa, perlu apa

- **Kode Board** (`board/`): sama seperti perubahan ekstensi lain. Naikkan `version` di `manifest.json` (dengan persetujuan pemilik), merge ke `main`, lalu zip store diunggah dan lewat review. Alasannya: MV3 tidak mengizinkan kode dari luar paket.
- **Menu bersama dan kutipan** (`data/board/*.json`): cukup PR dan merge ke `main`. **Tanpa** naik versi dan tanpa upload Web Store. Board membaca file itu dari `raw.githubusercontent.com/Lab-sah/Aistim-dev/main/data/board/`, paling sering sekali tiap 5 menit. `tools/cek_pr.py` memeriksa JSON-nya.
- Isi `main.json` hanya divalidasi lalu ditampilkan sebagai teks dan tautan (http/https saja), tidak pernah dijalankan. File ini tidak ditandatangani, jadi siapa pun yang bisa merge ke `main` menentukan menu semua pengguna.

## Pensiun repo Aistim.board

1. Rilis versi Aistim Tool yang memuat Board ke Web Store dan tunggu disetujui.
2. Beri tahu pengguna Board lama untuk memasang Aistim Tool dan menghapus Aistim Board. Menu pribadi tidak ikut pindah (ID extension berbeda); menu bersama otomatis muncul.
3. Setelah itu arsipkan repo `Lab-sah/Aistim.board` (Settings, Archive this repository). Repo yang diarsipkan menjadi read-only, jadi jangan diarsipkan sebelum langkah 1 dan 2 selesai.
