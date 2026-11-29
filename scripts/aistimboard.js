// ==UserScript==
// @name         ERZAP - Aistim Board
// @namespace    partdistro.erzap.aistimboard
// @version      1.0.0
// @description  Tombol "Board" melayang di halaman ERZAP yang membuka papan berisi jam, kata-kata harian, menu pintasan (pribadi + bersama dari main.json repo Aistim.board) dan jadwal sholat. Versi userscript dari ekstensi Aistim.board.
// @author       PartDistro Indonesia
// @match        https://*.erzap.com/*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=erzap.com
// @run-at       document-idle
// @grant        none
// @world        main
// ==/UserScript==

(function () {
  'use strict';

  // Hanya di jendela utama (bukan iframe) dan hanya dipasang sekali.
  if (window.top !== window.self) return;
  if (window.__aistimBoardTerpasang) return;
  window.__aistimBoardTerpasang = true;

  // ====== PENGATURAN ======
  const SUMBER_MENU = 'https://raw.githubusercontent.com/Lab-sah/Aistim.board/main/main.json';
  const SUMBER_KUTIPAN = 'https://raw.githubusercontent.com/Lab-sah/Aistim.board/main/quotes.json';
  const MAKS_MENU_PRIBADI = 24;
  const MAKS_MENU_BERSAMA = 48;
  const KUNCI = { pins: 'aistimBoard.pins.v1', kota: 'aistimBoard.kota.v1', menu: 'aistimBoard.menuBersama.v1', kutipan: 'aistimBoard.kutipan.v1', sholat: 'aistimBoard.sholat.v1' };
  // Metode 20 = Kemenag RI.
  const KOTA = ['Jakarta', 'Bandung', 'Semarang', 'Yogyakarta', 'Surabaya', 'Denpasar', 'Medan', 'Palembang', 'Makassar', 'Balikpapan'];
  const SHOLAT = [['Fajr', 'Subuh'], ['Sunrise', 'Terbit'], ['Dhuhr', 'Dzuhur'], ['Asr', 'Ashar'], ['Maghrib', 'Maghrib'], ['Isha', 'Isya']];
  const KUTIPAN_CADANGAN = [
    { text: 'Ketenangan jiwa adalah benteng terbaik menghadapi badai dunia.', author: 'Aistim' },
    { text: 'Tarik napas dalam, lepaskan beban, mulailah hari dengan damai.', author: 'Aistim' },
    { text: 'Air tenang menghanyutkan, namun pikiran tenang menyelamatkan.', author: 'Aistim' }
  ];
  const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

  // ====== PENYIMPANAN (localStorage, aman bila diblokir) ======
  const simpan = {
    baca(k, awal) { try { const v = localStorage.getItem(k); return v == null ? awal : JSON.parse(v); } catch (e) { return awal; } },
    tulis(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  };

  // ====== UTIL ======
  const dua = (n) => String(n).padStart(2, '0');
  function normalisasiLink(teks) {
    let t = String(teks || '').trim();
    if (!t || /\s/.test(t)) return null;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(t)) t = 'https://' + t;
    try {
      const u = new URL(t);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
      if (!u.hostname.includes('.')) return null;
      return u.href;
    } catch (e) { return null; }
  }
  const idMenu = (href) => href.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/#.*$/, '').replace(/\/+$/, '').toLowerCase();
  const namaDariLink = (href) => { try { return new URL(href).hostname.replace(/^www\./i, ''); } catch (e) { return href; } };
  function ambilJson(url, ms) {
    const kendali = new AbortController();
    const t = setTimeout(() => kendali.abort(), ms || 8000);
    return fetch(url, { cache: 'no-cache', credentials: 'omit', referrerPolicy: 'no-referrer', signal: kendali.signal })
      .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .finally(() => clearTimeout(t));
  }

  // Validasi menu bersama: hanya link http/https, nama/ikon ditampilkan sebagai teks biasa.
  function bersihkanMenu(data) {
    const larik = Array.isArray(data) ? data : (data && Array.isArray(data.menu) ? data.menu : null);
    if (!larik) throw new Error('main.json tidak berisi daftar menu');
    const ada = new Set(), hasil = [];
    let lewat = 0;
    for (const m of larik) {
      const href = m && typeof m === 'object' ? normalisasiLink(m.link) : null;
      if (!href || ada.has(idMenu(href))) { lewat++; continue; }
      ada.add(idMenu(href));
      hasil.push({
        id: idMenu(href), href,
        nama: String(m.nama || '').trim().slice(0, 30) || namaDariLink(href),
        ikon: String(m.ikon || '').trim().slice(0, 4)
      });
      if (hasil.length >= MAKS_MENU_BERSAMA) break;
    }
    return { menu: hasil, lewat };
  }

  // ====== DOM (Shadow DOM supaya gaya tidak bentrok dengan ERZAP) ======
  const induk = document.createElement('div');
  induk.id = 'aistim-board-root';
  induk.style.cssText = 'all:initial;position:fixed;z-index:2147483000;left:0;top:0;width:0;height:0;';
  const root = induk.attachShadow({ mode: 'open' });
  root.innerHTML = `
<style>
  :host { all: initial; }
  * { box-sizing: border-box; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  .fab { position: fixed; left: 14px; bottom: 14px; width: 46px; height: 46px; border-radius: 50%; border: 0; cursor: pointer;
    background: #1f3a5f; color: #fff; font-size: 11px; font-weight: 700; letter-spacing: .3px; box-shadow: 0 4px 14px rgba(0,0,0,.35); }
  .fab:hover { background: #2a4d7d; }
  .tutup-latar { position: fixed; inset: 0; background: rgba(8,16,30,.72); display: none; align-items: flex-start; justify-content: center;
    overflow: auto; padding: 24px 12px; }
  .tutup-latar.buka { display: flex; }
  .papan { width: 100%; max-width: 860px; color: #e8eef7; display: grid; gap: 14px; }
  .kartu { background: rgba(24,36,58,.96); border: 1px solid rgba(255,255,255,.1); border-radius: 16px; padding: 16px 18px; }
  .atas { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  @media (max-width: 680px) { .atas { grid-template-columns: 1fr; } }
  .jam { text-align: center; }
  .waktu { font-size: 54px; font-weight: 300; line-height: 1.1; font-variant-numeric: tabular-nums; }
  .waktu small { font-size: 22px; opacity: .6; margin-left: 4px; }
  .tgl { margin-top: 4px; opacity: .8; font-size: 14px; }
  blockquote { margin: 14px 0 0; font-size: 14px; line-height: 1.5; font-style: italic; opacity: .92; }
  .pengarang { margin-top: 6px; font-size: 12px; opacity: .65; }
  h2 { margin: 0; font-size: 15px; font-weight: 600; }
  .kepala { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 12px; }
  .tombol { background: rgba(255,255,255,.1); color: inherit; border: 1px solid rgba(255,255,255,.18); border-radius: 8px; padding: 5px 10px;
    font-size: 12px; cursor: pointer; }
  .tombol:hover { background: rgba(255,255,255,.18); }
  .tombol.pri { background: #2f6fd1; border-color: #2f6fd1; }
  .tombol.bahaya { background: #b4372f; border-color: #b4372f; }
  select, input { background: rgba(255,255,255,.08); color: inherit; border: 1px solid rgba(255,255,255,.2); border-radius: 8px; padding: 6px 8px;
    font-size: 13px; width: 100%; }
  select option { color: #111; }
  .sholat-kepala { display: flex; gap: 8px; align-items: center; margin-bottom: 10px; }
  .sholat-kepala select { flex: 1; }
  ul { list-style: none; margin: 0; padding: 0; }
  .sholat li { display: flex; justify-content: space-between; padding: 6px 8px; border-radius: 8px; font-size: 14px; font-variant-numeric: tabular-nums; }
  .sholat li.next { background: #2f6fd1; font-weight: 600; }
  .info { font-size: 12px; opacity: .7; margin-top: 8px; min-height: 14px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); gap: 12px; }
  .tile { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 10px 4px; border-radius: 12px; text-decoration: none; color: inherit;
    background: rgba(255,255,255,.05); position: relative; }
  .tile:hover { background: rgba(255,255,255,.12); }
  .ikon { width: 44px; height: 44px; border-radius: 12px; background: #34507a; display: grid; place-items: center; font-size: 22px; font-weight: 600; }
  .tile span.nama { font-size: 12px; text-align: center; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tile.tambah .ikon { background: transparent; border: 2px dashed rgba(255,255,255,.4); font-weight: 300; }
  .tile button.hapus { position: absolute; top: 2px; right: 2px; width: 20px; height: 20px; border-radius: 50%; border: 0; background: #b4372f; color: #fff;
    font-size: 12px; line-height: 1; cursor: pointer; display: none; }
  .atur .tile button.hapus.pribadi { display: block; }
  .badge { font-size: 9px; opacity: .55; }
  .form { display: none; gap: 8px; margin-top: 12px; grid-template-columns: 1fr 1fr auto; align-items: end; }
  .form.buka { display: grid; }
  @media (max-width: 680px) { .form { grid-template-columns: 1fr; } }
  .form label { font-size: 12px; opacity: .85; display: grid; gap: 4px; }
  .galat { color: #ff9b94; font-size: 12px; min-height: 14px; margin-top: 6px; }
</style>
<button class="fab" type="button" id="fab" title="Buka Aistim Board" aria-haspopup="dialog">Board</button>
<div class="tutup-latar" id="latar" role="dialog" aria-modal="true" aria-label="Aistim Board">
  <div class="papan" id="papan">
    <div class="atas">
      <section class="kartu jam" aria-label="Jam dan kata-kata">
        <div class="waktu"><span id="waktu"></span><small id="detik"></small></div>
        <div class="tgl" id="tgl"></div>
        <blockquote id="kutip"></blockquote>
        <div class="pengarang" id="pengarang"></div>
      </section>
      <section class="kartu sholat" aria-label="Jadwal sholat">
        <div class="kepala"><h2>Jadwal Sholat</h2></div>
        <div class="sholat-kepala">
          <select id="kota" aria-label="Kota jadwal sholat"></select>
        </div>
        <ul id="sholat-daftar"></ul>
        <div class="info" id="sholat-info" role="status"></div>
      </section>
    </div>
    <section class="kartu" id="menu-kartu" aria-label="Menu">
      <div class="kepala">
        <h2>Menu</h2>
        <span>
          <button class="tombol" type="button" id="atur">Atur</button>
          <button class="tombol" type="button" id="tutup">Tutup ✕</button>
        </span>
      </div>
      <div class="grid" id="grid"></div>
      <form class="form" id="form" autocomplete="off">
        <label>Nama (opsional)<input id="f-nama" maxlength="30" placeholder="Kosong: nama situs"></label>
        <label>Link<input id="f-link" maxlength="500" placeholder="https://contoh.com" inputmode="url" autocapitalize="off" spellcheck="false" required></label>
        <button class="tombol pri" type="submit">Simpan</button>
      </form>
      <div class="galat" id="galat" role="alert"></div>
      <div class="info" id="sumber-info" role="status"></div>
    </section>
  </div>
</div>`;
  const $ = (id) => root.getElementById(id);
  const el = {
    fab: $('fab'), latar: $('latar'), papan: $('papan'), tutup: $('tutup'), waktu: $('waktu'), detik: $('detik'), tgl: $('tgl'),
    kutip: $('kutip'), pengarang: $('pengarang'), kota: $('kota'), sholatDaftar: $('sholat-daftar'), sholatInfo: $('sholat-info'),
    grid: $('grid'), atur: $('atur'), form: $('form'), fNama: $('f-nama'), fLink: $('f-link'), galat: $('galat'), sumberInfo: $('sumber-info'),
    menuKartu: $('menu-kartu')
  };

  // ====== JAM, TANGGAL, KATA HARIAN ======
  let sholatHariIni = null; // { Fajr: 'HH:MM', ... }
  function tikJam() {
    const n = new Date();
    el.waktu.textContent = dua(n.getHours()) + ':' + dua(n.getMinutes());
    el.detik.textContent = dua(n.getSeconds());
    el.tgl.textContent = HARI[n.getDay()] + ', ' + n.getDate() + ' ' + BULAN[n.getMonth()] + ' ' + n.getFullYear();
    sorotSholat(n);
  }
  function tampilKutipan(daftar) {
    const n = new Date();
    const hariKe = Math.floor(new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime() / 86400000);
    const k = daftar[hariKe % daftar.length];
    el.kutip.textContent = '“' + k.text + '”';
    el.pengarang.textContent = k.author ? '— ' + k.author : '';
  }
  function bersihkanKutipan(data) {
    const larik = data && Array.isArray(data.kutipan) ? data.kutipan : (Array.isArray(data) ? data : []);
    return larik.filter((k) => k && typeof k.text === 'string' && k.text.trim())
      .map((k) => ({ text: k.text.trim().slice(0, 300), author: String(k.author || '').trim().slice(0, 60) }));
  }
  function muatKutipan() {
    const simpanan = bersihkanKutipan(simpan.baca(KUNCI.kutipan, []));
    tampilKutipan(simpanan.length ? simpanan : KUTIPAN_CADANGAN);
    ambilJson(SUMBER_KUTIPAN).then((d) => {
      const baru = bersihkanKutipan(d);
      if (!baru.length) return;
      simpan.tulis(KUNCI.kutipan, baru);
      tampilKutipan(baru);
    }).catch(() => { /* pakai salinan terakhir / cadangan */ });
  }

  // ====== JADWAL SHOLAT (api.aladhan.com, metode Kemenag RI) ======
  function sorotSholat(n) {
    if (!sholatHariIni) return;
    const sekarang = n.getHours() * 60 + n.getMinutes();
    let berikut = -1;
    SHOLAT.forEach(([kunci], i) => {
      const m = /^(\d{1,2}):(\d{2})/.exec(sholatHariIni[kunci] || '');
      if (!m) return;
      if (berikut < 0 && +m[1] * 60 + +m[2] > sekarang) berikut = i;
    });
    Array.from(el.sholatDaftar.children).forEach((li, i) => li.classList.toggle('next', i === berikut));
  }
  function gambarSholat() {
    el.sholatDaftar.textContent = '';
    SHOLAT.forEach(([kunci, label]) => {
      const li = document.createElement('li');
      const a = document.createElement('span'); a.textContent = label;
      const b = document.createElement('span'); b.textContent = ((sholatHariIni || {})[kunci] || '--:--').slice(0, 5);
      li.append(a, b);
      el.sholatDaftar.appendChild(li);
    });
    sorotSholat(new Date());
  }
  function muatSholat() {
    const kota = el.kota.value;
    const n = new Date();
    const tgl = dua(n.getDate()) + '-' + dua(n.getMonth() + 1) + '-' + n.getFullYear();
    const cache = simpan.baca(KUNCI.sholat, {});
    if (cache.kota === kota && cache.tgl === tgl && cache.waktu) {
      sholatHariIni = cache.waktu; gambarSholat(); el.sholatInfo.textContent = 'Metode Kemenag RI · ' + kota; return;
    }
    sholatHariIni = null; gambarSholat(); el.sholatInfo.textContent = 'Memuat jadwal…';
    const url = 'https://api.aladhan.com/v1/timingsByCity/' + tgl + '?city=' + encodeURIComponent(kota) + '&country=Indonesia&method=20';
    ambilJson(url).then((d) => {
      const t = d && d.data && d.data.timings;
      if (!t) throw new Error('format tidak dikenal');
      if (el.kota.value !== kota) return; // pengguna sudah ganti kota
      sholatHariIni = t;
      simpan.tulis(KUNCI.sholat, { kota, tgl, waktu: t });
      gambarSholat();
      el.sholatInfo.textContent = 'Metode Kemenag RI · ' + kota;
    }).catch((e) => { el.sholatInfo.textContent = 'Gagal memuat jadwal (' + (e && e.message ? e.message : 'jaringan') + ').'; });
  }

  // ====== MENU ======
  let bersama = simpan.baca(KUNCI.menu, []);
  let pribadi = simpan.baca(KUNCI.pins, []);
  if (!Array.isArray(bersama)) bersama = [];
  if (!Array.isArray(pribadi)) pribadi = [];
  pribadi = pribadi.filter((m) => m && normalisasiLink(m.href));
  let modeAtur = false;

  function gambarMenu() {
    el.grid.textContent = '';
    const ids = new Set();
    const tambahTile = (m, jenis) => {
      if (ids.has(m.id)) return; // link yang sama tidak tampil dobel
      ids.add(m.id);
      const a = document.createElement('a');
      a.className = 'tile';
      a.href = m.href; a.rel = 'noopener noreferrer';
      const ik = document.createElement('div'); ik.className = 'ikon';
      ik.textContent = m.ikon || (m.nama || namaDariLink(m.href)).charAt(0).toUpperCase();
      const nm = document.createElement('span'); nm.className = 'nama'; nm.textContent = m.nama || namaDariLink(m.href);
      a.append(ik, nm);
      if (jenis === 'bersama') { const b = document.createElement('span'); b.className = 'badge'; b.textContent = 'main.json'; a.appendChild(b); }
      if (jenis === 'pribadi') {
        const x = document.createElement('button');
        x.type = 'button'; x.className = 'hapus pribadi'; x.textContent = '×'; x.title = 'Hapus menu ini'; x.setAttribute('aria-label', 'Hapus ' + nm.textContent);
        x.addEventListener('click', (ev) => {
          ev.preventDefault(); ev.stopPropagation();
          if (!window.confirm('Hapus menu "' + nm.textContent + '"?')) return;
          pribadi = pribadi.filter((p) => p.id !== m.id);
          simpan.tulis(KUNCI.pins, pribadi); gambarMenu();
        });
        a.appendChild(x);
      }
      el.grid.appendChild(a);
    };
    bersama.forEach((m) => tambahTile(m, 'bersama'));
    pribadi.forEach((m) => tambahTile(m, 'pribadi'));
    if (pribadi.length < MAKS_MENU_PRIBADI) {
      const t = document.createElement('a');
      t.className = 'tile tambah'; t.href = '#'; t.setAttribute('role', 'button');
      const ik = document.createElement('div'); ik.className = 'ikon'; ik.textContent = '+';
      const nm = document.createElement('span'); nm.className = 'nama'; nm.textContent = 'Tambah';
      t.append(ik, nm);
      t.addEventListener('click', (ev) => { ev.preventDefault(); el.form.classList.add('buka'); el.fLink.focus(); });
      el.grid.appendChild(t);
    }
    el.menuKartu.classList.toggle('atur', modeAtur);
  }
  el.atur.addEventListener('click', () => {
    modeAtur = !modeAtur;
    el.atur.textContent = modeAtur ? 'Selesai' : 'Atur';
    gambarMenu();
  });
  el.form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    el.galat.textContent = '';
    const href = normalisasiLink(el.fLink.value);
    if (!href) { el.galat.textContent = 'Link tidak valid (hanya http/https).'; return; }
    const id = idMenu(href);
    if (pribadi.some((m) => m.id === id) || bersama.some((m) => m.id === id)) { el.galat.textContent = 'Link itu sudah ada di menu.'; return; }
    if (pribadi.length >= MAKS_MENU_PRIBADI) { el.galat.textContent = 'Maksimal ' + MAKS_MENU_PRIBADI + ' menu pribadi.'; return; }
    pribadi.push({ id, href, nama: el.fNama.value.trim().slice(0, 30), ikon: '' });
    if (!simpan.tulis(KUNCI.pins, pribadi)) el.galat.textContent = 'Gagal menyimpan di browser; menu hanya berlaku sampai halaman ditutup.';
    el.fNama.value = ''; el.fLink.value = '';
    el.form.classList.remove('buka');
    gambarMenu();
  });
  function muatMenuBersama() {
    ambilJson(SUMBER_MENU).then((d) => {
      const { menu, lewat } = bersihkanMenu(d);
      bersama = menu; simpan.tulis(KUNCI.menu, menu); gambarMenu();
      el.sumberInfo.textContent = 'Menu bersama: ' + menu.length + ' dari main.json' + (lewat ? ' (' + lewat + ' entri dilewati)' : '') + '.';
    }).catch((e) => {
      el.sumberInfo.textContent = 'Menu bersama tidak bisa dimuat (' + (e && e.message ? e.message : 'jaringan') + '); memakai salinan terakhir.';
    });
  }

  // ====== BUKA / TUTUP ======
  let timer = null, sudahMuat = false;
  function buka() {
    el.latar.classList.add('buka');
    tikJam();
    clearInterval(timer); timer = setInterval(tikJam, 1000);
    if (!sudahMuat) { sudahMuat = true; muatKutipan(); muatSholat(); muatMenuBersama(); }
    el.tutup.focus();
  }
  function tutup() {
    el.latar.classList.remove('buka');
    clearInterval(timer); timer = null;
    el.fab.focus();
  }
  el.fab.addEventListener('click', buka);
  el.tutup.addEventListener('click', tutup);
  el.latar.addEventListener('mousedown', (ev) => { if (ev.target === el.latar) tutup(); });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && el.latar.classList.contains('buka')) tutup(); });

  // Isi pilihan kota
  const kotaSimpan = simpan.baca(KUNCI.kota, 'Jakarta');
  KOTA.forEach((k) => { const o = document.createElement('option'); o.value = k; o.textContent = k; el.kota.appendChild(o); });
  el.kota.value = KOTA.includes(kotaSimpan) ? kotaSimpan : 'Jakarta';
  el.kota.addEventListener('change', () => { simpan.tulis(KUNCI.kota, el.kota.value); muatSholat(); });

  gambarMenu();
  gambarSholat();
  (document.body || document.documentElement).appendChild(induk);
})();
