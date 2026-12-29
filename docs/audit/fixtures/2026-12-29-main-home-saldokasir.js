// Uji ulang audit 2026-12-29-main-home-saldokasir.md
// Jalankan dari akar repo: node docs/audit/fixtures/2026-12-29-main-home-saldokasir.js
// (tanpa Node.js: ELECTRON_RUN_AS_NODE=1 <Visual Studio Code>/Contents/MacOS/Electron <file ini>)
// Skrip diuji dengan DOM tiruan minimal; tidak ada sesi ERZAP asli.
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const akar = path.resolve(__dirname, '..', '..', '..');
const baca = (f) => fs.readFileSync(path.join(akar, f), 'utf8');
let gagal = 0;
const cek = (nama, kondisi, info) => { console.log((kondisi ? 'LULUS ' : 'GAGAL ') + nama + (info ? '  [' + info + ']' : '')); if (!kondisi) gagal++; };

const home = baca('scripts/erzap_main_home.js');
const sk = baca('scripts/saldokasir.js');

// 1. Fungsi murni di blok detailKartu (diambil dari teks skrip)
function ambilFungsi(sumber, penanda, akhir) {
  const i = sumber.indexOf(penanda);
  if (i < 0) throw new Error('tidak ketemu: ' + penanda);
  const j = sumber.indexOf(akhir, i);
  return sumber.slice(i, j);
}
const kode = [
  ambilFungsi(home, 'const angkaRp = t =>', 'function rinciBeban'),
  ambilFungsi(home, 'function rinciBeban', 'const JENIS_DANA'),
  ambilFungsi(home, 'const JENIS_DANA', 'function bacaJurnal'),
  "const ringkas = n => Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(1) + ' jt' : Math.round(n / 1e3) + ' rb';",
  'this.f = { angkaRp, rinciBeban, rinciDana, ringkas };',
].join('\n');
const ctx = {}; vm.createContext(ctx); vm.runInContext(kode, ctx);
const f = ctx.f;
cek('angkaRp Rp 1,250,000.50', f.angkaRp('Rp 1,250,000.50') === 1250000.5);
cek('angkaRp -Rp 5,000', f.angkaRp('-Rp 5,000') === -5000);
cek('rinciBeban Beban Listrik', f.rinciBeban('Beban Listrik, Kas Toko A : bulan ini').akun === 'Beban Listrik');
cek('rinciDana pihak', f.rinciDana('Penjualan Tunai No INV-1, dari Budi').sumber === 'Budi');
cek('rinciDana tidak salah baca "dari Retur"', f.rinciDana('Pengembalian saldo dari Retur Penjualan ke Ani').sumber === 'Ani');
// temuan: nilai kecil dibulatkan jadi 0 rb
cek('TEMUAN ringkas(400) tampil "0 rb"', f.ringkas(400) === '0 rb', 'perilaku saat ini');
cek('TEMUAN ringkas(499) tampil "0 rb"', f.ringkas(499) === '0 rb', 'perilaku saat ini');

// 2. Tombol menu: href ganda
const href = [...home.matchAll(/href: '([^']+)' \}/g)].map((m) => m[1]);
const ganda = [...new Set(href.filter((h, i) => href.indexOf(h) !== i))];
cek('TEMUAN href ganda di tombolMenu', ganda.length === 1 && ganda[0] === '/pemesanans', ganda.join(','));

// 3. Akses saldokasir.js: jalankan skrip dengan DOM tiruan
function jalankanSk(nama) {
  let dipakai = 0;
  const document = {
    querySelector() { dipakai++; return null; },
    querySelectorAll() { return []; },
    getElementById(id) { return id === 'info_kasir' && nama ? { textContent: nama } : null; },
    addEventListener() {}, body: {},
  };
  const kotak = { document, MutationObserver: class { observe() {} }, setTimeout: () => 0, console };
  vm.createContext(kotak);
  vm.runInContext(sk, kotak);
  return dipakai > 0;
}
cek('saldokasir: SENTOT jalan', jalankanSk('SENTOT ARI HANDOKO') === true);
cek('saldokasir: Suryo jalan', jalankanSk('Suryo Wibowo') === true);
cek('saldokasir: MANAJEMEN PUSAT diblokir', jalankanSk('MANAJEMEN PUSAT') === false);
cek('saldokasir: Budi diblokir', jalankanSk('Budi (Toko A)') === false);
cek('saldokasir: nama kosong diblokir', jalankanSk('') === false);

// 4. saldokasir.js: angka() membuang tanda kurung, penanda merah mengenalinya
const angka = (t) => Number(t.replace(/[^\d.-]/g, ''));
const merah = (t) => /-\s*\d|\(/.test(t);
cek('TEMUAN "(5,000)" terbaca positif oleh angka()', angka('(5,000)') === 5000, 'perilaku saat ini');
cek('"(5,000)" dianggap negatif oleh penanda merah', merah('(5,000)') === true);

// 5. Home: akses
const aj = home.match(/const AKSES_JSON = `([\s\S]*?)`;/)[1];
const akses = JSON.parse(aj);
cek('home: public = tombolMenu + detailKartu', JSON.stringify(akses.public) === '["tombolMenu","detailKartu"]');
cek('home: private kosong', akses.private.length === 0);

console.log(gagal ? gagal + ' GAGAL' : 'SEMUA LULUS');
process.exit(gagal ? 1 : 0);
