// Uji ulang tindak lanjut audit 2026-12-29-main-home-saldokasir
// Jalankan dari akar repo: node docs/audit/fixtures/2026-12-29-main-home-saldokasir-tindak-lanjut.js
// (tanpa Node.js: ELECTRON_RUN_AS_NODE=1 <Visual Studio Code>/Contents/MacOS/Electron <file ini>)
// DOM tiruan minimal; tidak ada sesi ERZAP asli.
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const akar = path.resolve(__dirname, '..', '..', '..');
const baca = (f) => fs.readFileSync(path.join(akar, f), 'utf8');
let gagal = 0;
const cek = (nama, kondisi, info) => { console.log((kondisi ? 'LULUS ' : 'GAGAL ') + nama + (info ? '  [' + info + ']' : '')); if (!kondisi) gagal++; };
const tunggu = (ms) => new Promise((r) => setTimeout(r, ms));

const home = baca('scripts/erzap_main_home.js');
const sk = baca('scripts/saldokasir.js');

// --- Temuan 8: ringkas()
const potong = (s, a, b) => { const i = s.indexOf(a); return s.slice(i, s.indexOf(b, i)); };
const ctx = {}; vm.createContext(ctx);
vm.runInContext(potong(home, 'const ringkas = n =>', '\n') + '\nthis.ringkas = ringkas;', ctx);
cek('ringkas(400) = "400"', ctx.ringkas(400) === '400');
cek('ringkas(499) = "499"', ctx.ringkas(499) === '499');
cek('ringkas(1500) = "2 rb"', ctx.ringkas(1500) === '2 rb');
cek('ringkas(1500000) = "1.5 jt"', ctx.ringkas(1500000) === '1.5 jt');
cek('ringkas(-400) = "-400"', ctx.ringkas(-400) === '-400');

// --- Temuan 1: tombol Detail terpasang di halaman selain "/", tombol menu tidak
function jalankanHome(pathname) {
  const dibuat = [];
  const kartu = { style: {}, appendChild(e) { dibuat.push(e); }, querySelector() { return null; } };
  const link = { href: '/main/table_data_transaksi_hari_ini/new?target=0', closest: () => ({ parentElement: kartu }) };
  const elemen = () => ({ style: {}, dataset: {}, addEventListener() {}, appendChild() {}, append() {}, setAttribute() {} });
  const document = {
    querySelector(sel) { return /target=0/.test(sel) ? link : null; },
    querySelectorAll() { return []; },
    getElementById(id) { return id === 'info_kasir' ? { textContent: 'Budi (Toko A)' } : null; },
    createElement: elemen, addEventListener() {}, body: {}, documentElement: { style: {} },
  };
  const window = {}; window.top = window;
  let ubahTertunda = 0;
  const kotak = {
    document, window, location: { search: '', pathname }, console: { log() {}, error() {} },
    MutationObserver: class { observe() { ubahTertunda++; } },
    getComputedStyle: () => ({ position: 'static' }), setTimeout: () => 0,
  };
  vm.createContext(kotak);
  vm.runInContext(home, kotak);
  return { tombolDetail: dibuat.length, pengamat: ubahTertunda };
}
const di = jalankanHome('/');
const lain = jalankanHome('/penjualans/new');
cek('beranda "/": tombol Detail terpasang', di.tombolDetail === 1);
cek('halaman lain: tombol Detail terpasang', lain.tombolDetail === 1);
cek('halaman lain: tombol menu tidak dipasang (hanya 1 pengamat)', lain.pengamat === 1 && di.pengamat === 2, 'beranda ' + di.pengamat + ', lain ' + lain.pengamat);

// --- Temuan 6: pengamat DOM Detail memakai debounce
cek('pengamat pemasang tombol memakai debounce', /tundaPasang = setTimeout\(\(\) => \{ tundaPasang = null; pasang\(\); \}, 300\)/.test(home));
cek('pengamat langsung `observe(pasang)` sudah tidak ada', !/new MutationObserver\(pasang\)/.test(home));

// --- Temuan 5: Stop di Grafik membatalkan pengambilan semua outlet
cek('Stop Grafik menaikkan nomorSemua', /urutan\+\+;[^\n]*\n\s*nomorSemua\+\+;[^\n]*\n\s*janji = null;/.test(home));
cek('tombol Per Outlet dikembalikan bila dibatalkan dari luar', (home.match(/return dihentikanLuar\(\)/g) || []).length === 2);

// --- Temuan 4: saldokasir.js memberi jeda dan membatasi 2 permintaan
async function ujiAntrean() {
  const mulai = [];
  const t0 = Date.now();
  const elemen = () => ({ style: {}, dataset: {}, addEventListener() {}, append() {}, appendChild() {}, set textContent(v) {}, get textContent() { return ''; } });
  const baris = Array.from({ length: 6 }, (_, i) => ({
    cells: [{}, {}, { append() {}, querySelector() { return null; } }].map((c, k) => (k === 2 ? { append() {}, querySelector: () => null } : c)),
    querySelectorAll: () => [{ getAttribute: () => '/kasirs/' + (i + 1) }],
  }));
  baris.forEach((r) => { r.cells[0] = r.cells[1] = {}; });
  const tabel = {
    querySelectorAll(sel) {
      if (sel === 'thead th') return [{ textContent: 'No' }, { textContent: 'Kasir' }, { textContent: 'Outlet' }];
      if (sel === 'tbody tr') return baris;
      return [];
    },
  };
  const document = {
    querySelector: () => null,
    querySelectorAll(sel) { return sel === 'table.dataTable' ? [tabel] : []; },
    getElementById: (id) => (id === 'info_kasir' ? { textContent: 'SENTOT' } : null),
    createElement: elemen, addEventListener() {}, body: {}, importNode: (x) => x,
  };
  const kotak = {
    document, console: { log() {}, error() {} }, MutationObserver: class { observe() {} },
    setTimeout, clearTimeout, Promise, Date,
    DOMParser: class { parseFromString() { return { querySelectorAll: () => [] }; } },
    fetch: async (url) => { mulai.push(Date.now() - t0); return { ok: true, text: async () => '' }; },
  };
  vm.createContext(kotak);
  vm.runInContext(sk, kotak);
  await tunggu(300);
  const awal = mulai.length;
  await tunggu(2200);
  return { awal, total: mulai.length, waktu: mulai };
}
(async () => {
  const h = await ujiAntrean();
  cek('saldokasir: hanya 2 permintaan di awal (bukan 4)', h.awal === 2, 'awal ' + h.awal);
  cek('saldokasir: semua 6 permintaan akhirnya jalan', h.total === 6, 'total ' + h.total + ' @ ' + h.waktu.join(','));
  cek('saldokasir: permintaan ke-3 menunggu jeda >= 450 ms', h.waktu[2] >= 450, h.waktu[2] + ' ms');
  console.log(gagal ? gagal + ' GAGAL' : 'SEMUA LULUS');
  process.exit(gagal ? 1 : 0);
})();
