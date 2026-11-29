// Uji ulang audit docs/audit/2026-11-29-board.md (Board di dalam Aistim Tool).
// Menjalankan ekstensi dari folder repo di Chromium (Playwright), tanpa jaringan sungguhan:
// semua host luar diblokir kecuali yang ditiru (api.aladhan.com, nominatim.openstreetmap.org, raw.githubusercontent.com).
//
// Pemakaian (dari root repo):   node docs/audit/fixtures/2026-11-29-board.js
// Syarat: Node.js dan paket `playwright` dengan Chromium. Keluar dengan kode 1 bila ada pemeriksaan yang gagal.
"use strict";
const { chromium } = require("playwright");
const fs = require("fs"), os = require("os"), path = require("path");

const EXT = path.resolve(__dirname, "../../..");
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "audit-board-"));
let gagal = 0;
const cek = (nama, ok, detail) => { if (!ok) gagal++; console.log((ok ? "LULUS " : "GAGAL ") + nama + (detail !== undefined ? "  (" + detail + ")" : "")); };

const HARI = {}; for (let d = 1; d <= 31; d++) HARI[d] = ["04:07", "05:36", "11:51", "15:15", "17:58", "19:08"];
function kalender(subuh) {
  const data = [];
  for (let d = 1; d <= 31; d++) data.push({ date: { gregorian: { day: String(d).padStart(2, "0") } }, timings: { Fajr: subuh + " (WIB)", Sunrise: "05:30 (WIB)", Dhuhr: "11:45 (WIB)", Asr: "15:10 (WIB)", Maghrib: "17:55 (WIB)", Isha: "19:05 (WIB)" } });
  return { data };
}

// Buka profil baru. simpan: isi chrome.storage.local awal. geo: posisi tiruan (izin "granted") atau null.
// offline: server jadwal sholat tidak bisa dihubungi.
async function buka(simpan, geo, offline) {
  const dir = fs.mkdtempSync(path.join(TMP, "p-"));
  const ctx = await chromium.launchPersistentContext(dir, { headless: false, viewport: { width: 1280, height: 800 }, timezoneId: "Asia/Jakarta",
    args: ["--headless=new", "--no-sandbox", "--disable-extensions-except=" + EXT, "--load-extension=" + EXT] });
  const luar = [];
  await ctx.route("**/*", (r) => {
    const u = r.request().url();
    if (/^(chrome|chrome-extension|data|blob|about):/.test(u)) return r.continue();
    luar.push(u);
    const h = { "access-control-allow-origin": "*" };
    if (u.includes("api.aladhan.com") && !offline) {
      const kota = u.includes("calendarByCity");
      const kirim = () => r.fulfill({ status: 200, contentType: "application/json", headers: h, body: JSON.stringify(kalender(kota ? "04:11" : "04:01")) }).catch(() => {});
      return kota ? new Promise((ok) => setTimeout(() => ok(kirim()), 900)) : kirim(); // jadwal kota sengaja lambat (uji balapan)
    }
    if (u.includes("nominatim")) return r.fulfill({ status: 200, contentType: "application/json", headers: h, body: JSON.stringify({ address: u.includes("lat=-6.92") ? { city: "Bandung", state: "Jawa Barat" } : { city: "Jakarta Pusat", state: "DKI Jakarta" } }) });
    return r.abort();
  });
  if (geo) await ctx.addInitScript((g) => {
    window.__opsiGeo = [];
    const pos = { coords: { latitude: g.latitude, longitude: g.longitude, accuracy: g.accuracy }, timestamp: Date.now() };
    Object.defineProperty(navigator, "geolocation", { value: { getCurrentPosition: (ok, _g, opsi) => { window.__opsiGeo.push(opsi); setTimeout(() => ok(pos), 50); } } });
    Object.defineProperty(navigator, "permissions", { value: { query: async () => ({ state: "granted" }) } });
  }, geo);
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent("serviceworker", { timeout: 15000 });
  const id = new URL(sw.url()).host;
  const x = await ctx.newPage();
  await x.goto("chrome-extension://" + id + "/popup/popup.html");
  if (simpan) await x.evaluate((v) => chrome.storage.local.set(v), simpan);
  await x.close();
  return { ctx, id, luar };
}
// Permintaan ke luar dari satu halaman saja (termasuk iframe di dalamnya)
function catatLuar(p) { const a = []; p.on("request", (r) => { const u = r.url(); if (!/^(chrome|chrome-extension|data|blob|about):/.test(u)) a.push(u); }); return a; }
const baca = (p, k) => p.evaluate(async (k) => (await chrome.storage.local.get(k))[k], k);

(async () => {
  const bulan = new Date(); const kunciJadwal = "sholat-k-Jakarta-" + bulan.getFullYear() + "-" + (bulan.getMonth() + 1);
  const JAKARTA = { sholatSumber: { tipe: "kota", kota: "Jakarta" } };

  // 1. Saklar Board di popup
  {
    const { ctx, id } = await buka(JAKARTA);
    const p = await ctx.newPage(); const gal = []; p.on("pageerror", (e) => gal.push(String(e))); const luarBoard = catatLuar(p);
    await p.goto("chrome://newtab"); await p.waitForTimeout(2500);
    cek("1a tab baru menampilkan Board saat aktif", p.url().endsWith("/board/newtab.html") && await p.locator("#jam-canvas").count() === 1);
    const luarAktif = [...new Set(luarBoard.map((u) => new URL(u).host))].sort();
    cek("1b host luar saat Board dibuka tercakup kebijakan privasi poin 5", luarAktif.every((h) => /^(raw\.githubusercontent\.com|api\.aladhan\.com|calendar\.google\.com|www\.google\.com)$/.test(h)), luarAktif.join(", "));
    const q = await ctx.newPage(); await q.goto("chrome-extension://" + id + "/popup/popup.html"); await q.waitForTimeout(800);
    await q.locator("#board-aktif").evaluate((e) => e.click()); await q.waitForTimeout(300);
    cek("1c saklar menyimpan boardAktif=false", (await baca(q, "boardAktif")) === false);
    const t = await ctx.newPage(); const luarMati = catatLuar(t); await t.goto("chrome://newtab"); await t.waitForTimeout(2000);
    cek("1d Board mati: tab baru about:blank", t.url() === "about:blank", t.url());
    cek("1e Board mati: tidak ada permintaan jaringan dari tab baru", luarMati.length === 0, luarMati.join(", "));
    cek("1f tanpa galat halaman", gal.length === 0, gal.join(" | "));
    await ctx.close();
  }

  // 2. Jam analog (A3) dan digital (D3)
  {
    const { ctx } = await buka(Object.assign({ [kunciJadwal]: { hari: HARI } }, JAKARTA));
    const p = await ctx.newPage(); const gal = []; p.on("pageerror", (e) => gal.push(String(e)));
    await p.goto("chrome://newtab"); await p.waitForTimeout(2000);
    cek("2a jam analog tampil", await p.locator("#jam-canvas").isVisible());
    await p.locator("#jam-gaya").click(); await p.waitForTimeout(1500);
    cek("2b jam digital: 6 ubin flip", await p.locator(".jd-ubin").count() === 6);
    cek("2c jam digital: sholat berikutnya tampil bila jadwal ada", await p.locator("#jd-sholat").isVisible(), await p.locator("#jd-nama").innerText());
    for (const w of [320, 360]) {
      await p.setViewportSize({ width: w, height: 800 }); await p.waitForTimeout(300);
      const r = await p.evaluate(() => { const a = document.querySelector("#jam-gaya").getBoundingClientRect(), t = document.querySelector("#jd-tiles").getBoundingClientRect();
        return { tumpang: !(a.bottom <= t.top || a.top >= t.bottom || a.right <= t.left || a.left >= t.right), geser: document.documentElement.scrollWidth > innerWidth }; });
      cek("2d layar " + w + " px: tombol tidak menimpa ubin, tanpa geser samping", !r.tumpang && !r.geser, JSON.stringify(r));
    }
    cek("2e tanpa galat halaman", gal.length === 0, gal.join(" | "));
    await ctx.close();
  }
  {
    const { ctx } = await buka(JAKARTA, null, true);
    const p = await ctx.newPage(); await p.goto("chrome://newtab"); await p.waitForTimeout(1500);
    await p.locator("#jam-gaya").click(); await p.waitForTimeout(1200);
    cek("2f tanpa jadwal (offline): blok sholat disembunyikan", await p.locator("#jd-sholat").isHidden());
    await ctx.close();
  }

  // 3. Lokasi jadwal sholat
  const jkt = { tipe: "koor", lat: -6.18, lon: 106.83 };
  const bdg = { latitude: -6.9175, longitude: 107.6191, accuracy: 30 };
  const skenario = [
    ["3a pindah Jakarta -> Bandung: lokasi lama disegarkan", { sholatSumber: jkt }, bdg, null, (s) => s.lat === -6.92 && s.lon === 107.62],
    ["3b dideteksi < 1 jam lalu: tidak disegarkan", { sholatSumber: Object.assign({}, jkt, { t: Date.now() - 600000, akurasi: 40 }) }, bdg, null, (s, o) => s.lat === -6.18 && o.length === 0],
    ["3c lokasi kasar 40 km: ada peringatan", null, Object.assign({}, bdg, { accuracy: 40000 }), null, (s, o, info) => s.akurasi === 40000 && /perkiraan/.test(info)],
    ["3d tombol Deteksi: posisi baru akurat (maximumAge 0)", { sholatSumber: Object.assign({}, jkt, { t: Date.now() - 600000 }) }, bdg, (p) => p.locator("#sholat-deteksi").click(), (s, o) => s.lat === -6.92 && o.some((x) => x.maximumAge === 0 && x.enableHighAccuracy)],
    ["3e pilih 'Lokasi saya' lagi: deteksi ulang", { sholatSumber: { tipe: "kota", kota: "Surabaya" } }, bdg, (p) => p.locator("#sholat-kota").selectOption("__lokasi"), (s) => s.tipe === "koor" && s.lat === -6.92],
  ];
  for (const [nama, simpan, geo, aksi, uji] of skenario) {
    const { ctx, luar } = await buka(simpan, geo);
    const p = await ctx.newPage(); await p.goto("chrome://newtab"); await p.waitForTimeout(2500);
    if (aksi) { await aksi(p); await p.waitForTimeout(2500); }
    const s = await baca(p, "sholatSumber"), o = await p.evaluate(() => window.__opsiGeo || []), info = await p.locator("#sholat-info").innerText();
    cek(nama, uji(s, o, info), JSON.stringify({ lat: s.lat, lon: s.lon, akurasi: s.akurasi, info }));
    if (nama.startsWith("3c")) {
      cek("3f jadwal kota lama yang datang terlambat tidak menimpa jadwal lokasi", (await p.locator("#sholat-daftar li").first().innerText()).includes("04:01"));
      cek("3g nama lokasi diminta sekali per koordinat", luar.filter((u) => u.includes("nominatim") && u.includes("lat=-6.92")).length === 1);
    }
    await ctx.close();
  }

  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(gagal ? "\n" + gagal + " pemeriksaan GAGAL" : "\nSemua pemeriksaan lulus");
  process.exit(gagal ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
