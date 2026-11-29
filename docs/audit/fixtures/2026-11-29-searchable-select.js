// Uji perilaku scripts/searchable_select.js (audit 2026-11-29-searchable-select-tindak-lanjut).
// Jalankan dari root repo: node docs/audit/fixtures/2026-11-29-searchable-select.js
// Butuh Node.js dan Playwright dengan Chromium. Data uji: halaman buatan di bawah, tanpa jaringan.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const SKRIP = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'scripts', 'searchable_select.js'), 'utf8');
const hasil = [];
const cek = (nama, ok, info) => { hasil.push(ok); console.log((ok ? 'LULUS ' : 'GAGAL ') + nama + (info !== undefined ? ' -> ' + JSON.stringify(info) : '')); };

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.setContent('<div id=info_kasir>X</div>' +
    '<select id=a><option value=1>Satu</option><option value=2 disabled>Dua</option><option value=3>Tiga</option></select>' +
    '<select id=m multiple><option>q</option></select>');
  await p.evaluate(SKRIP);
  await p.evaluate(() => { window.ev = []; ['input', 'change'].forEach(t => a.addEventListener(t, () => ev.push(t))); });

  await p.click('#a', { force: true });
  cek('popup terbuka saat select diklik', await p.locator('.trk5-pop').isVisible());
  cek('aria-expanded true', (await p.getAttribute('.trk5-pop input', 'aria-expanded')) === 'true');
  cek('role option dan aria-disabled pada opsi disabled',
    (await p.getAttribute('li[data-value="2"]', 'role')) === 'option' && (await p.getAttribute('li[data-value="2"]', 'aria-disabled')) === 'true');

  await p.locator('li[data-value="2"]').dispatchEvent('pointerdown');
  cek('opsi disabled tidak terpilih', (await p.evaluate(() => a.value)) === '1');

  await p.locator('li[data-value="3"]').dispatchEvent('pointerdown');
  cek('opsi biasa terpilih', (await p.evaluate(() => a.value)) === '3');
  const ev = await p.evaluate(() => ev);
  cek('event input lalu change', JSON.stringify(ev) === '["input","change"]', ev);

  await p.click('#m', { force: true });
  cek('select multiple tidak dicegat', !(await p.locator('.trk5-pop').isVisible()));

  await p.click('#a', { force: true });
  await p.evaluate(() => { const n = a.cloneNode(true); a.replaceWith(n); });
  await p.locator('li[data-value="1"]').dispatchEvent('pointerdown').catch(() => {});
  cek('popup menutup bila select diganti', !(await p.locator('.trk5-pop').isVisible()));

  await b.close();
  const gagal = hasil.filter(x => !x).length;
  console.log(hasil.length - gagal + ' dari ' + hasil.length + ' lulus');
  process.exit(gagal ? 1 : 0);
})();
