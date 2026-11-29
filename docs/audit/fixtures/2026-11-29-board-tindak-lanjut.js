// Uji ulang tindak lanjut audit docs/audit/2026-11-29-board.md (temuan 4, 5, 7).
// Pemakaian (dari root repo):   node docs/audit/fixtures/2026-11-29-board-tindak-lanjut.js
// Syarat: Node.js dan `playwright` dengan Chromium. Keluar dengan kode 1 bila ada pemeriksaan yang gagal.
"use strict";
const { chromium } = require("playwright");
const fs = require("fs"), os = require("os"), path = require("path");

const EXT = path.resolve(__dirname, "../../..");
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "audit-board-tl-"));
let gagal = 0;
const cek = (nama, ok, detail) => { if (!ok) gagal++; console.log((ok ? "LULUS " : "GAGAL ") + nama + (detail !== undefined ? "  (" + detail + ")" : "")); };

async function buka(simpan, geo, initTambahan) {
  const dir = fs.mkdtempSync(path.join(TMP, "p-"));
  const ctx = await chromium.launchPersistentContext(dir, { headless: false, viewport: { width: 1280, height: 800 }, timezoneId: "Asia/Jakarta",
    args: ["--headless=new", "--no-sandbox", "--disable-extensions-except=" + EXT, "--load-extension=" + EXT] });
  await ctx.route("**/*", (r) => {
    const u = r.request().url();
    if (/^(chrome|chrome-extension|data|blob|about):/.test(u)) return r.continue();
    const h = { "access-control-allow-origin": "*" };
    if (u.includes("nominatim")) return r.fulfill({ status: 200, contentType: "application/json", headers: h, body: JSON.stringify({ address: { city: u.includes("lat=-6.92") ? "Bandung" : "Jakarta Pusat", state: "Uji" } }) });
    return r.abort();
  });
  if (geo) await ctx.addInitScript((g) => {
    const pos = { coords: { latitude: g.latitude, longitude: g.longitude, accuracy: g.accuracy }, timestamp: Date.now() };
    Object.defineProperty(navigator, "geolocation", { value: { getCurrentPosition: (ok) => setTimeout(() => ok(pos), 50) } });
    Object.defineProperty(navigator, "permissions", { value: { query: async () => ({ state: "granted" }) } });
  }, geo);
  if (initTambahan) await ctx.addInitScript(initTambahan);
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent("serviceworker", { timeout: 15000 });
  const x = await ctx.newPage();
  await x.goto("chrome-extension://" + new URL(sw.url()).host + "/popup/popup.html");
  if (simpan) await x.evaluate((v) => chrome.storage.local.set(v), simpan);
  await x.close();
  return ctx;
}
function catatLuar(p) { const a = []; p.on("request", (r) => { const u = r.url(); if (!/^(chrome|chrome-extension|data|blob|about):/.test(u)) a.push({ u, t: Date.now() }); }); return a; }

(async () => {
  const JAKARTA = { sholatSumber: { tipe: "kota", kota: "Jakarta" } };

  // Temuan 4: Google Calendar tidak dimuat sebelum panel kalender dibuka
  {
    const ctx = await buka(JAKARTA);
    const p = await ctx.newPage(); const luar = catatLuar(p);
    await p.goto("chrome://newtab"); await p.waitForTimeout(2500);
    cek("4a saat tab dibuka: tidak ada permintaan ke calendar.google.com", !luar.some((x) => x.u.includes("calendar.google.com")));
    await p.locator("#kalender-lihat").click(); await p.waitForTimeout(1500);
    cek("4b setelah Lihat semua: kalender dimuat", luar.some((x) => x.u.includes("calendar.google.com")) && !!(await p.locator("#kalender-iframe").getAttribute("src")));
    await ctx.close();
  }

  // Temuan 5: Nominatim paling banyak 1 permintaan per detik (dua koordinat berbeda berurutan)
  {
    const ctx = await buka({ sholatSumber: { tipe: "koor", lat: -6.18, lon: 106.83 } }, { latitude: -6.9175, longitude: 107.6191, accuracy: 30 });
    const p = await ctx.newPage(); const luar = catatLuar(p);
    await p.goto("chrome://newtab"); await p.waitForTimeout(4000);
    const n = luar.filter((x) => x.u.includes("nominatim"));
    const jarak = n.length >= 2 ? n[1].t - n[0].t : -1;
    cek("5a dua koordinat: dua permintaan Nominatim berjarak >= 1 detik", n.length === 2 && jarak >= 1000, n.length + " permintaan, jarak " + jarak + " ms");
    cek("5b nama lokasi akhir sesuai lokasi baru", (await p.locator("#sholat-lokasi-nama").innerText()).startsWith("Bandung"));
    await ctx.close();
  }

  // Temuan 7: jam analog ±20 gambar per detik saat fokus (dulu ±30)
  {
    const hitung = () => {
      window.__gambar = 0;
      const asli = CanvasRenderingContext2D.prototype.clearRect;
      CanvasRenderingContext2D.prototype.clearRect = function (...a) { if (this.canvas && this.canvas.id === "jam-canvas") window.__gambar++; return asli.apply(this, a); };
    };
    const ctx = await buka(JAKARTA, null, hitung);
    const p = await ctx.newPage(); await p.goto("chrome://newtab"); await p.waitForTimeout(1500);
    await p.bringToFront();
    const fokus = await p.evaluate(() => document.hasFocus());
    const a = await p.evaluate(() => window.__gambar); await p.waitForTimeout(3000); const b = await p.evaluate(() => window.__gambar);
    const fps = (b - a) / 3;
    cek("7a jam analog " + (fokus ? "fokus" : "tidak fokus") + ": laju gambar sesuai", fokus ? fps >= 15 && fps <= 22 : fps <= 1.5, fps.toFixed(1) + " per detik");
    await ctx.close();
  }

  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(gagal ? "\n" + gagal + " pemeriksaan GAGAL" : "\nSemua pemeriksaan lulus");
  process.exit(gagal ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
