// Uji temuan audit 2026-11-29-combobox: klik scrollbar daftar saran membuat kotak cari kehilangan fokus.
// Combobox yang menutup daftarnya pada "blur" (rakstok.js #rk_list, auditlaporan.js buildCombobox) tanpa
// mencegah mousedown pada daftar akan menutup daftar saat scrollbar-nya diklik.
// Jalankan dari root repo: node docs/audit/fixtures/2026-11-29-combobox.js  (butuh Node.js dan Playwright dengan Chromium)
const { chromium } = require('playwright');

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  const baris = Array.from({ length: 40 }, (_, k) => '<div>rak ' + k + '</div>').join('');
  // A: tanpa penjaga (pola rakstok.js:2131 dan auditlaporan.js:342). B: dengan penjaga mousedown (pola erzap_kelola_servis.js:661).
  await p.setContent(
    '<input id=a><div id=la style="height:100px;width:200px;overflow:auto">' + baris + '</div>' +
    '<input id=b><div id=lb style="height:100px;width:200px;overflow:auto">' + baris + '</div>');
  await p.evaluate(() => {
    window.hasil = { a: false, b: false };
    a.addEventListener('blur', () => { hasil.a = true; });
    b.addEventListener('blur', () => { hasil.b = true; });
    lb.addEventListener('mousedown', e => e.preventDefault());
  });
  const klikScrollbar = async (inp, list) => {
    await p.focus(inp);
    const r = await p.locator(list).boundingBox();
    await p.mouse.click(r.x + r.width - 5, r.y + 50);
  };
  await klikScrollbar('#a', '#la');
  await klikScrollbar('#b', '#lb');
  const h = await p.evaluate(() => hasil);
  await b.close();
  const ok1 = h.a === true, ok2 = h.b === false;
  console.log((ok1 ? 'TERBUKTI ' : 'TIDAK TERBUKTI ') + 'tanpa penjaga: input blur saat scrollbar daftar diklik');
  console.log((ok2 ? 'LULUS ' : 'GAGAL ') + 'dengan penjaga mousedown: input tetap fokus');
  process.exit(ok1 && ok2 ? 0 : 1);
})();
