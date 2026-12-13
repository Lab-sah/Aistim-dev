// ==UserScript==
// @name         ERZAP - Audit Neraca Saldo
// @namespace    erzap.auditneracasaldo
// @version      1.6.7
// @description  Panel Audit Neraca Saldo di bawah Pencarian: ambil laporan semua outlet via fetch untuk rentang bulan, cek keseimbangan, saldo tidak normal, dan kesinambungan bulan lalu
// @match        https://*.erzap.com/laporans/neraca_saldo/*
// @match        https://*.erzap.com/laporans/laporan_buku_besar/*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=erzap.com
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';
  if (window.__ansLoaded) return;
  window.__ansLoaded = true;

  var VERSION = '1.6.7';
  var TOL = 0.5;
  var CONCURRENCY = 4;
  var KOLOM = ['Awal Debit', 'Awal Kredit', 'Pergerakan Debit', 'Pergerakan Kredit', 'Akhir Debit', 'Akhir Kredit'];
  var BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  var BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  // sisi normal saldo per grup akun (D = debit, K = kredit)
  var NORMAL = {
    'kas': 'D', 'bank': 'D', 'harta lancar': 'D', 'harta tetap': 'D',
    'kewajiban lancar': 'K', 'kewajiban lainnya': 'K', 'hasil yang diterima dimuka': 'K',
    'modal': 'K', 'pendapatan lain-lain': 'K', 'beban': 'D', 'beban lain-lain': 'D'
  };
  var SKIP_NAMA = /akumulasi|penyusutan|prive/i;
  var PERSEDIAAN = /persediaan/i;
  // grup neraca (riil): saldonya berlanjut antar bulan; akun laba rugi mulai dari nol tiap bulan
  var GRUP_RIIL = ['kas', 'bank', 'harta lancar', 'harta tetap', 'kewajiban lancar', 'kewajiban lainnya', 'hasil yang diterima dimuka'];

  var S = {
    daftar: [], pilih: {}, tampilTemuan: [], fokus: '', dariTemuan: false, hasil: [], bulanList: [], tahun: 0, bt: 0,
    tab: 'ringkasan', outlet: null, filterJenis: '', filterOutlet: '', filterBulan: '',
    batal: false, jalan: false, periode: ''
  };

  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(s) {
    s = String(s || '');
    var neg = /-|\(/.test(s);
    var n = parseFloat(s.replace(/[^0-9.]/g, ''));
    if (isNaN(n)) return 0;
    return neg ? -n : n;
  }
  // format uang seperti di ERZAP: Rp 1,000.00
  function fmt(n) {
    if (Math.abs(n) < 0.005) return 'Rp 0.00';
    return (n < 0 ? '-' : '') + 'Rp ' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function fmtNet(n) {
    return fmt(Math.abs(n)) + (n > TOL ? ' D' : n < -TOL ? ' K' : '');
  }
  function cell(n, cls) {
    return '<td class="ans-n ' + (Math.abs(n) < 0.005 ? 'ans-z ' : '') + (cls || '') + '">' + fmt(n) + '</td>';
  }
  function key(g, n) { return g.toLowerCase() + '|' + n.toLowerCase(); }
  function repOf(h, m) { return h.data[m] && h.data[m].rep ? h.data[m].rep : null; }
  function temuanOf(h, m) {
    return m ? h.temuan.filter(function (t) { return t.bulan === m; }) : h.temuan;
  }

  // ---------- CSS ----------
  function addCss() {
    var css = [
      '#ans-panel{margin:14px 0;border:1px solid #d5dbe3;border-radius:8px;background:#fff;font-size:13px;color:#2b3340}',
      '#ans-panel *{box-sizing:border-box}',
      '#ans-head{display:flex;align-items:center;justify-content:space-between;padding:10px 14px;background:#25364d;color:#fff;border-radius:8px 8px 0 0;cursor:pointer;user-select:none}',
      '#ans-head b{letter-spacing:.5px}',
      '#ans-head small{opacity:.75;margin-left:8px}',
      '#ans-body{padding:12px 14px}',
      '#ans-panel.ans-tutup #ans-body{display:none}',
      '#ans-panel.ans-tutup #ans-head{border-radius:8px}',
      '.ans-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:10px}',
      '.ans-bar select{-webkit-appearance:none;appearance:none;height:32px;min-width:96px;border:1px solid #c5ccd6;border-radius:6px;padding:0 30px 0 10px;max-width:260px;color:#2b3340;cursor:pointer;background:#fff url("data:image/svg+xml;utf8,<svg xmlns=\'http://www.w3.org/2000/svg\' width=\'10\' height=\'6\'><path d=\'M0 0l5 6 5-6z\' fill=\'%235b6677\'/></svg>") no-repeat right 11px center}',
      '.ans-bar select:hover,.ans-msb:hover{border-color:#2d7ff9}',
      '.ans-dd{position:relative;display:inline-block}',
      '.ans-ddb{height:32px;min-width:96px;border:1px solid #c5ccd6;border-radius:6px;padding:0 10px;background:#fff;color:#2b3340;cursor:pointer;text-align:left;white-space:nowrap;max-width:260px;overflow:hidden;text-overflow:ellipsis}',
      '.ans-ddb:hover{border-color:#2d7ff9}',
      '.ans-ddl{display:none;position:absolute;top:36px;left:0;z-index:50;min-width:100%;width:max-content;max-width:340px;background:#fff;border:1px solid #c5ccd6;border-radius:6px;box-shadow:0 6px 18px rgba(0,0,0,.15);padding:4px}',
      '.ans-dd.buka .ans-ddl{display:block}',
      '.ans-ddc{width:100%;height:30px;border:1px solid #c5ccd6;border-radius:4px;padding:0 8px;margin:2px 0 4px}',
      '.ans-ddw{max-height:280px;overflow:auto}',
      '.ans-ddo{padding:6px 10px;cursor:pointer;border-radius:4px;white-space:nowrap}',
      '.ans-ddo:hover{background:#f2f7ff}.ans-ddo.on{background:#e8f1ff;font-weight:600}',
      '.ans-ms{position:relative}',
      '.ans-msb{height:32px;min-width:200px;max-width:300px;border:1px solid #c5ccd6;border-radius:6px;padding:0 10px;background:#fff;color:#2b3340;cursor:pointer;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.ans-msp{display:none;position:absolute;top:36px;left:0;z-index:50;width:320px;background:#fff;border:1px solid #c5ccd6;border-radius:6px;box-shadow:0 6px 18px rgba(0,0,0,.15);padding:8px}',
      '.ans-msp.buka{display:block}',
      '.ans-msp input[type=text]{width:100%;height:30px;border:1px solid #c5ccd6;border-radius:4px;padding:0 8px;margin-bottom:6px}',
      '.ans-msa{display:flex;gap:12px;margin-bottom:6px}.ans-msa a{cursor:pointer;color:#2d7ff9;font-size:12px}',
      '.ans-msl{max-height:280px;overflow:auto}',
      '.ans-mi{display:flex;align-items:center;gap:8px;margin:0;padding:4px 6px;font-weight:normal;cursor:pointer;border-radius:4px}',
      '.ans-mi:hover{background:#f2f7ff}.ans-mi input{margin:0}',
      '.ans-bar label{margin:0;font-weight:normal;cursor:pointer}',
      '.ans-bar .ans-lbl{color:#5b6677}',
      '.ans-btn{height:30px;padding:0 14px;border:0;border-radius:4px;background:#2d7ff9;color:#fff;cursor:pointer}',
      '.ans-btn:disabled{opacity:.6;cursor:default}',
      '.ans-btn.ans-abu{background:#8792a2}',
      '.ans-btn.ans-merah{background:#d93636}',
      '.ans-prog{height:8px;background:#e6eaf0;border-radius:4px;overflow:hidden;margin:6px 0 4px}',
      '.ans-prog i{display:block;height:100%;width:0;background:#2d7ff9;transition:width .2s}',
      '.ans-msg{color:#5b6677;margin:4px 0 8px}',
      '.ans-tabs{display:flex;gap:4px;border-bottom:1px solid #d5dbe3;margin:12px 0 10px;flex-wrap:wrap}',
      '.ans-tab{padding:7px 14px;cursor:pointer;border:1px solid transparent;border-bottom:0;border-radius:5px 5px 0 0;color:#5b6677}',
      '.ans-tab.on{background:#fff;border-color:#d5dbe3;color:#25364d;font-weight:600;margin-bottom:-1px;border-bottom:1px solid #fff}',
      '.ans-cards{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:12px}',
      '.ans-card{flex:1 1 150px;border:1px solid #e0e5ec;border-radius:6px;padding:10px 12px;background:#f8fafc}',
      '.ans-card span{display:block;color:#6b7686;font-size:11px;text-transform:uppercase;letter-spacing:.4px}',
      '.ans-card b{font-size:20px}',
      '.ans-card.bad b{color:#d93636}.ans-card.good b{color:#1b9a50}',
      '.ans-scroll{max-height:480px;overflow:auto;border:1px solid #e0e5ec;border-radius:6px}',
      '.ans-t{border-collapse:separate;border-spacing:0;width:100%}',
      '.ans-t th{position:sticky;top:0;background:#eef2f7;padding:6px 8px;text-align:left;white-space:nowrap;z-index:5;border-bottom:1px solid #d5dbe3}',
      '.ans-t th.ans-r{text-align:right}',
      '.ans-t thead th{height:30px;line-height:18px}',
      '.ans-t thead tr:nth-child(2) th{top:30px;z-index:5}',
      '.ans-t thead th[rowspan]{z-index:8}',
      '.ans-akun thead th[rowspan]{left:0;width:300px;min-width:300px;max-width:300px}',
      '.ans-akun tbody td:first-child{position:sticky;left:0;z-index:2;background:#fff;width:300px;min-width:300px;max-width:300px;white-space:normal;overflow-wrap:anywhere;box-shadow:1px 0 0 #d5dbe3}',
      '.ans-t th.ans-c,.ans-t td.ans-c{text-align:center}',
      '.ans-gn{position:sticky;left:10px;display:inline-block}',
      '.ans-t td{padding:5px 8px;border-bottom:1px solid #eef1f5;vertical-align:top}',
      '.ans-t tr.ans-g td{background:#f3f6fa;font-weight:600;color:#25364d}',
      '.ans-t tr.ans-tot td{background:#eef2f7;font-weight:700;position:sticky;bottom:0}',
      '.ans-t tr.ans-tot td{z-index:3}',
      '.ans-akun tbody tr.ans-tot td:first-child{z-index:4}',
      '.ans-t tr.ans-klik{cursor:pointer}.ans-t tr.ans-klik:hover td{background:#f2f7ff}',
      '.ans-t td[data-bulan]{cursor:pointer}.ans-t td[data-bulan]:hover{background:#f2f7ff}',
      '.ans-t tr.ans-temu td{background:#fff5f5}',
      '.ans-t tr.ans-fokus td{background:#fff1a8!important}',
      '.ans-n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}',
      '.ans-z{color:#b3bac5}',
      '.ans-neg{color:#d93636}',
      '.ans-badge{display:inline-block;min-width:22px;padding:1px 7px;border-radius:10px;font-size:11px;text-align:center;color:#fff;background:#8792a2}',
      '.ans-badge.err{background:#d93636}.ans-badge.warn{background:#e8a317}.ans-badge.ok{background:#1b9a50}',
      '.ans-keta{margin-top:10px;padding:10px 12px;border:1px solid #e3e8ef;border-radius:8px;background:#fafbfc;font-size:12px;line-height:1.6}.ans-keta>div{margin-top:4px}.ans-keta ul{margin:4px 0 0 18px;padding:0}.ans-pk{display:inline-block;width:22px;height:10px;background:#fff5f5;border:1px solid #f0b4b4;vertical-align:middle}',
      '.ans-badge.ans-bb{cursor:pointer;text-decoration:underline}.ans-badge.ans-bb:hover{filter:brightness(1.1)}',
      '.ans-mo{position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,.5);display:flex;align-items:center;justify-content:center;padding:2vh 2vw;font-size:13px;color:#2b3340}.ans-mo *{box-sizing:border-box}',
      '.ans-md{background:#fff;border-radius:10px;width:min(1200px,96vw);max-height:94vh;display:flex;flex-direction:column;box-shadow:0 12px 40px rgba(0,0,0,.35)}',
      '.ans-mh{display:flex;align-items:center;justify-content:space-between;padding:10px 16px;background:#25364d;color:#fff;border-radius:10px 10px 0 0}',
      '.ans-mx{border:0;background:transparent;color:#fff;font-size:18px;cursor:pointer;line-height:1;padding:2px 6px;border-radius:4px}.ans-mx:hover{background:rgba(255,255,255,.18)}',
      '.ans-mb{padding:12px 16px;overflow:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}.ans-mb .ans-scroll{max-height:58vh;overscroll-behavior:contain}',
      '.ans-mb .ans-t{min-width:640px}.ans-mb .ans-t td{white-space:nowrap}.ans-mb .ans-t td.ans-ket{min-width:180px;white-space:normal;overflow-wrap:anywhere}',
      '.ans-mh b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '@media (max-width:700px){',
      '#ans-body{padding:10px 8px}',
      '.ans-ms{flex:1 1 100%}.ans-msb{width:100%;min-width:0;max-width:none}.ans-msp{width:min(320px,calc(100vw - 32px))}',
      '.ans-bar .ans-dd,.ans-bar .ans-ddb{max-width:100%}.ans-bar{gap:6px}',
      '.ans-scroll{max-height:70vh;max-height:70dvh;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}',
      '.ans-t th,.ans-t td{padding:4px 6px;font-size:12px}',
      '.ans-akun thead th[rowspan],.ans-akun tbody td:first-child{width:120px;min-width:120px;max-width:120px}',
      '.ans-akun tbody td:first-child{font-size:11.5px;line-height:1.3}',
      '.ans-keta{font-size:11.5px;padding:8px 10px}',
      '.ans-mo{padding:0;align-items:stretch}',
      '.ans-md{width:100vw;max-height:none;height:100vh;height:100dvh;border-radius:0}',
      '.ans-mh{border-radius:0;padding:10px 12px;position:sticky;top:0;flex:0 0 auto}',
      '.ans-mx{font-size:22px;min-width:40px;min-height:40px}',
      '.ans-mb{padding:10px 12px;flex:1 1 auto;min-height:0}',
      '.ans-mb .ans-scroll{max-height:calc(100vh - 240px);max-height:calc(100dvh - 240px);min-height:200px}',
      '.ans-mb .ans-cards{gap:8px}.ans-mb .ans-card{flex:1 1 calc(50% - 8px);padding:8px 10px}.ans-mb .ans-card b{font-size:16px}',
      '.ans-mb .ans-bar{gap:6px}.ans-mb .ans-bar .ans-btn{height:36px}',
      '}',
      '.ans-ket{color:#5b6677}'
    ].join('\n');
    var st = document.createElement('style');
    st.textContent = css;
    document.head.appendChild(st);
  }

  // ---------- Ambil data (fetch) ----------
  function parseHtml(html) {
    var d = new DOMParser().parseFromString(html, 'text/html');
    var tb = d.querySelector('table.no_data_table');
    if (!tb) return null;
    var rows = [], grup = '', total = null;
    Array.prototype.forEach.call(tb.rows, function (tr) {
      var c = tr.cells;
      if (c.length === 1) { grup = c[0].textContent.trim(); return; }
      if (c.length < 7) return;
      var nama = c[0].textContent.trim();
      var v = [];
      for (var i = 1; i <= 6; i++) v.push(num(c[i].textContent));
      if (!nama) total = v; else rows.push({ grup: grup, nama: nama, v: v });
    });
    if (!total) {
      total = [0, 0, 0, 0, 0, 0];
      rows.forEach(function (r) { r.v.forEach(function (x, i) { total[i] += x; }); });
    }
    return { rows: rows, total: total };
  }

  async function ambil(form, id, nama, tahun, bulan) {
    var fd = new FormData(form);
    fd.set('laporan[idoutlet_own]', id);
    fd.set('outlet[nama]', nama);
    fd.set('laporan_dari[year]', tahun);
    fd.set('laporan_dari[month]', bulan);
    var body = new URLSearchParams();
    fd.forEach(function (v, k) { if (k) body.append(k, typeof v === 'string' ? v : ''); });
    var url = form.getAttribute('action') || location.pathname;
    var err;
    for (var a = 0; a < 3; a++) {
      try {
        var r = await fetch(url, {
          method: 'POST', credentials: 'same-origin',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body
        });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        var rep = parseHtml(await r.text());
        if (!rep) throw new Error('Tabel tidak ditemukan (sesi habis?)');
        return rep;
      } catch (e) {
        err = e;
        await new Promise(function (ok) { setTimeout(ok, 700 * (a + 1)); });
      }
    }
    throw err;
  }

  // daftar outlet diambil dari endpoint yang sama dengan dialog "Daftar Data Outlet"
  async function muatOutlet() {
    var r = await fetch('/outlets/list_nama_outlet/new?exclude=&term=&scope=', { credentials: 'same-origin' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    var d = new DOMParser().parseFromString(await r.text(), 'text/html');
    return Array.prototype.map.call(d.querySelectorAll('tr.data_outlet'), function (tr) {
      return { id: tr.dataset.idoutlet, nama: tr.dataset.nama };
    });
  }

  // ---------- Audit ----------
  function audit(rep, prev, bulan) {
    var f = [];
    var T = rep.total;
    [['Saldo Awal', 0], ['Pergerakan', 2], ['Saldo Akhir', 4]].forEach(function (p) {
      var d = T[p[1]] - T[p[1] + 1];
      if (Math.abs(d) > TOL) {
        f.push({ jenis: 'Tidak seimbang', akun: 'Total ' + p[0], ket: 'Debit ' + fmt(T[p[1]]) + ' ≠ Kredit ' + fmt(T[p[1] + 1]) + ' (selisih ' + fmt(d) + ')', lv: 'err' });
      }
    });
    var sum = [0, 0, 0, 0, 0, 0];
    rep.rows.forEach(function (r) { r.v.forEach(function (x, i) { sum[i] += x; }); });
    sum.forEach(function (s, i) {
      if (Math.abs(s - T[i]) > TOL) {
        f.push({ jenis: 'Total tabel', akun: KOLOM[i], ket: 'Jumlah akun ' + fmt(s) + ' ≠ baris total ' + fmt(T[i]), lv: 'err' });
      }
    });

    var pm = null;
    if (prev) {
      pm = {};
      prev.rows.forEach(function (r) { pm[key(r.grup, r.nama)] = r.v[4] - r.v[5]; });
    }
    var seen = {};
    rep.rows.forEach(function (r) {
      var gk = r.grup.toLowerCase();
      var a = r.v[0] - r.v[1], g = r.v[2] - r.v[3], e = r.v[4] - r.v[5];
      if (Math.abs(a + g - e) > TOL) {
        f.push({ jenis: 'Saldo akhir tidak cocok', akun: r.nama, grup: r.grup, rowRef: r,
          ket: 'Awal ' + fmtNet(a) + ' + Pergerakan ' + fmtNet(g) + ' = ' + fmtNet(a + g) + ', tetapi Saldo Akhir ' + fmtNet(e), lv: 'err' });
      }
      var sisi = NORMAL[gk];
      if (sisi && !SKIP_NAMA.test(r.nama)) {
        if (sisi === 'D' && e < -TOL) {
          f.push({ jenis: 'Saldo tidak normal', akun: r.nama, grup: r.grup, rowRef: r,
            ket: 'Akun ' + r.grup + ' bersaldo Kredit ' + fmt(-e), lv: (gk === 'kas' || gk === 'bank') ? 'err' : 'warn' });
        } else if (sisi === 'K' && e > TOL) {
          f.push({ jenis: 'Saldo tidak normal', akun: r.nama, grup: r.grup, rowRef: r,
            ket: 'Akun ' + r.grup + ' bersaldo Debit ' + fmt(e), lv: 'warn' });
        }
      }
      // hanya akun neraca; akun laba rugi memang mulai dari nol tiap bulan
      if (pm && GRUP_RIIL.indexOf(gk) >= 0) {
        var k = key(r.grup, r.nama);
        seen[k] = 1;
        var p = pm[k] || 0;
        if (Math.abs(a - p) > TOL) {
          f.push({ jenis: 'Awal ≠ akhir bulan lalu', akun: r.nama, grup: r.grup, rowRef: r,
            ket: 'Saldo Awal ' + fmtNet(a) + ', Saldo Akhir bulan lalu ' + fmtNet(p) + ' (selisih ' + fmt(a - p) + ')' +
              (PERSEDIAAN.test(r.nama) ? ' · persediaan dihitung ulang dari stok, wajar bila beda' : ''),
            lv: PERSEDIAAN.test(r.nama) ? 'warn' : 'err' });
        }
      }
    });
    if (pm) {
      prev.rows.forEach(function (r) {
        var gk = r.grup.toLowerCase();
        var k = key(r.grup, r.nama);
        if (seen[k]) return;
        if (GRUP_RIIL.indexOf(gk) < 0) return;
        var p = r.v[4] - r.v[5];
        if (Math.abs(p) > TOL) {
          f.push({ jenis: 'Awal ≠ akhir bulan lalu', akun: r.nama, grup: r.grup,
            ket: 'Akun tidak ada di bulan ini, padahal Saldo Akhir bulan lalu ' + fmtNet(p), lv: 'err' });
        }
      });
    }
    f.forEach(function (x) { x.bulan = bulan; });
    return f;
  }

  // ---------- Proses ----------
  async function jalankan() {
    if (S.jalan) return;
    var form = $('#pencarian_neraca');
    var tahun = parseInt(ddVal('ans-tahun'), 10);
    var dari = parseInt(ddVal('ans-dari'), 10);
    var sampai = parseInt(ddVal('ans-sampai'), 10);
    var cekLalu = $('#ans-lalu').checked;
    if (dari > sampai) { setMsg('Dari Bulan tidak boleh lebih besar dari Sampai Bulan.'); return; }

    var daftar = S.daftar.filter(function (o) { return S.pilih[o.id]; });
    if (!daftar.length) { setMsg('Belum ada outlet yang dicentang. Pilih minimal satu outlet.'); return; }

    var bulanList = [];
    for (var m = dari; m <= sampai; m++) bulanList.push(m);
    var pTahun = dari === 1 ? tahun - 1 : tahun;
    var pBulan = dari === 1 ? 12 : dari - 1;

    S.jalan = true; S.batal = false;
    S.tahun = tahun;
    S.bulanList = bulanList;
    S.bt = sampai;
    S.periode = dari === sampai ? BULAN[dari - 1] + ' ' + tahun : BULAN[dari - 1] + ' – ' + BULAN[sampai - 1] + ' ' + tahun;
    S.hasil = [];
    S.filterJenis = ''; S.filterOutlet = ''; S.filterBulan = '';
    tombolGo(true);
    $('#ans-hasil').innerHTML = '';

    var perOutlet = bulanList.length + (cekLalu ? 1 : 0);
    var total = daftar.length * perOutlet, selesai = 0, idx = 0;
    var mulai = Date.now();
    function progres() {
      var pct = Math.round(selesai / total * 100);
      $('#ans-prog i').style.width = pct + '%';
      var sisa = '';
      if (selesai > 3) {
        var det = Math.round((Date.now() - mulai) / selesai * (total - selesai) / 1000);
        sisa = ' · sisa ± ' + (det >= 60 ? Math.ceil(det / 60) + ' menit' : det + ' detik');
      }
      setMsg('Memuat ' + pct + '% (' + selesai + '/' + total + ' permintaan)' + sisa);
    }
    progres();

    async function pekerja() {
      while (idx < daftar.length && !S.batal) {
        var o = daftar[idx++];
        var item = { id: o.id, nama: o.nama, data: {}, temuan: [], err: null, errPrev: null };
        var prev = null;
        if (cekLalu) {
          try { prev = await ambil(form, o.id, o.nama, pTahun, pBulan); }
          catch (e) { item.errPrev = e.message || String(e); }
          selesai++; progres();
        }
        var gagal = 0;
        for (var i = 0; i < bulanList.length; i++) {
          if (S.batal) break;
          var bl = bulanList[i];
          try {
            var rep = await ambil(form, o.id, o.nama, tahun, bl);
            item.data[bl] = { rep: rep };
            item.temuan = item.temuan.concat(audit(rep, prev, bl));
            prev = cekLalu ? rep : null;
          } catch (e) {
            item.data[bl] = { err: e.message || String(e) };
            prev = null;
            gagal++;
          }
          selesai++; progres();
        }
        if (gagal === bulanList.length) item.err = item.data[bulanList[0]].err;
        S.hasil.push(item);
      }
    }
    var ps = [];
    for (var i = 0; i < CONCURRENCY; i++) ps.push(pekerja());
    await Promise.all(ps);

    S.hasil.sort(function (a, b) { return a.nama.localeCompare(b.nama, 'id', { numeric: true }); });
    S.jalan = false;
    tombolGo(false);
    $('#ans-prog i').style.width = '100%';
    var rusak = S.hasil.filter(function (h) { return h.err; }).length;
    setMsg((S.batal ? 'Dibatalkan. ' : 'Selesai. ') + S.hasil.length + ' outlet diperiksa untuk ' + S.periode +
      (rusak ? ', ' + rusak + ' gagal diambil' : '') + '.');
    window.__ans = S;
    S.tab = 'ringkasan';
    S.bb = null; tutupBB();
    S.outlet = S.hasil.length ? S.hasil[0].id : null;
    render();
  }

  // satu tombol: "Ambil Laporan" (biru) berubah jadi "Batal" (merah) selama proses berjalan
  function tombolGo(jalan) {
    var b = $('#ans-go');
    b.disabled = false;
    b.textContent = jalan ? 'Batal' : 'Ambil Laporan';
    b.classList.toggle('ans-merah', jalan);
  }

  // gulir tabel ke baris yang dituju dari tab Temuan
  function gulirFokus() {
    var tr = $('#ans-isi tr.ans-fokus');
    var sc = $('#ans-isi .ans-scroll');
    var isi = $('#ans-isi');
    if (isi && isi.scrollIntoView) isi.scrollIntoView({ block: 'start' });
    if (!tr || !sc) return;
    sc.scrollLeft = 0;
    var d = tr.getBoundingClientRect().top - sc.getBoundingClientRect().top;
    sc.scrollTop = Math.max(0, sc.scrollTop + d - sc.clientHeight / 3);
  }

  function setMsg(t) { $('#ans-msg').textContent = t; }

  // ---------- Tampilan ----------
  function render() {
    var ok = S.hasil.filter(function (h) { return !h.err; });
    var temuan = 0, err = 0, bulanOk = 0, seimbang = 0;
    ok.forEach(function (h) {
      temuan += h.temuan.length;
      err += h.temuan.filter(function (t) { return t.lv === 'err'; }).length;
      S.bulanList.forEach(function (m) {
        var r = repOf(h, m);
        if (!r) return;
        bulanOk++;
        if (Math.abs(r.total[4] - r.total[5]) <= TOL) seimbang++;
      });
    });
    var multi = S.bulanList.length > 1;
    var tabs = [['ringkasan', 'Ringkasan']];
    if (multi) tabs.push(['perbulan', 'Per Bulan']);
    tabs.push(['temuan', 'Temuan (' + temuan + ')'], ['gabungan', 'Gabungan'], ['rincian', 'Rincian Outlet']);
    if (!tabs.some(function (t) { return t[0] === S.tab; })) S.tab = 'ringkasan';

    var isi = S.tab === 'ringkasan' ? tabRingkasan() : S.tab === 'perbulan' ? tabPerBulan() :
      S.tab === 'temuan' ? tabTemuan() : S.tab === 'gabungan' ? tabGabungan() : tabRincian();

    $('#ans-hasil').innerHTML =
      '<div class="ans-cards">' +
      '<div class="ans-card"><span>Outlet diperiksa</span><b>' + ok.length + '</b></div>' +
      '<div class="ans-card ' + (seimbang === bulanOk ? 'good' : 'bad') + '"><span>' + (multi ? 'Outlet-bulan seimbang' : 'Neraca saldo seimbang') + '</span><b>' + seimbang + ' / ' + bulanOk + '</b></div>' +
      '<div class="ans-card ' + (err ? 'bad' : 'good') + '"><span>Temuan serius</span><b>' + err + '</b></div>' +
      '<div class="ans-card"><span>Total temuan</span><b>' + temuan + '</b></div>' +
      '</div><div class="ans-tabs">' +
      tabs.map(function (t) { return '<div class="ans-tab' + (S.tab === t[0] ? ' on' : '') + '" data-tab="' + t[0] + '">' + t[1] + '</div>'; }).join('') +
      '</div><div id="ans-isi">' + isi + '</div>';
  }

  function barBulan() {
    if (S.bulanList.length < 2) return '';
    return '<span class="ans-lbl">Bulan:</span>' + ddHtml('ans-bt', optsBulan(), S.bt);
  }

  function badge(h, m) {
    if (h.err) return '<span class="ans-badge err">gagal</span>';
    var t = temuanOf(h, m);
    var e = t.filter(function (x) { return x.lv === 'err'; }).length;
    var w = t.length - e;
    if (!t.length) return '<span class="ans-badge ok">0</span>';
    return (e ? '<span class="ans-badge err">' + e + '</span> ' : '') + (w ? '<span class="ans-badge warn">' + w + '</span>' : '');
  }

  function tabRingkasan() {
    var m = S.bt, sd = 0, sk = 0;
    var rows = S.hasil.map(function (h) {
      var r = repOf(h, m);
      if (!r) {
        var msg = h.data[m] && h.data[m].err ? h.data[m].err : (h.err || 'Tidak diambil');
        return '<tr class="ans-temu"><td>' + esc(h.nama) + '</td><td colspan="4" class="ans-neg">' + esc(msg) + '</td><td><span class="ans-badge err">gagal</span></td></tr>';
      }
      var d = r.total[4], k = r.total[5];
      sd += d; sk += k;
      return '<tr class="ans-klik" data-outlet="' + esc(h.id) + '"><td>' + esc(h.nama) + '</td>' + cell(d) + cell(k) +
        cell(d - k, Math.abs(d - k) > TOL ? 'ans-neg' : '') +
        '<td>' + (Math.abs(d - k) > TOL ? '<span class="ans-badge err">tidak seimbang</span>' : '<span class="ans-badge ok">seimbang</span>') + '</td>' +
        '<td>' + badge(h, m) + '</td></tr>';
    }).join('');
    return '<div class="ans-bar">' + barBulan() + '<span class="ans-msg">Periode ' + esc(BULAN[m - 1] + ' ' + S.tahun) + ' · angka Saldo Akhir. Klik baris untuk melihat rincian outlet. Merah = temuan serius, kuning = peringatan.</span></div>' +
      '<div class="ans-scroll"><table class="ans-t"><thead><tr><th>Outlet</th><th class="ans-r">Total Debit</th><th class="ans-r">Total Kredit</th><th class="ans-r">Selisih</th><th>Status</th><th>Temuan</th></tr></thead><tbody>' + rows +
      '<tr class="ans-tot"><td>Jumlah semua outlet</td>' + cell(sd) + cell(sk) + cell(sd - sk) + '<td></td><td></td></tr></tbody></table></div>';
  }

  function tabPerBulan() {
    var head = '<th>Outlet</th>' + S.bulanList.map(function (m) { return '<th class="ans-c">' + BLN[m - 1] + '</th>'; }).join('') + '<th class="ans-c">Total</th>';
    var rows = S.hasil.map(function (h) {
      var tds = S.bulanList.map(function (m) {
        var r = repOf(h, m);
        var isi;
        if (!r) isi = '<span class="ans-badge err">gagal</span>';
        else {
          var t = temuanOf(h, m);
          var e = t.filter(function (x) { return x.lv === 'err'; }).length;
          var w = t.length - e;
          var tdk = Math.abs(r.total[4] - r.total[5]) > TOL;
          isi = !t.length && !tdk ? '<span class="ans-badge ok">0</span>' :
            (e ? '<span class="ans-badge err">' + e + '</span> ' : '') + (w ? '<span class="ans-badge warn">' + w + '</span>' : '');
        }
        return '<td class="ans-c" data-outlet="' + esc(h.id) + '" data-bulan="' + m + '">' + isi + '</td>';
      }).join('');
      return '<tr><td>' + esc(h.nama) + '</td>' + tds + '<td class="ans-c">' + badge(h, 0) + '</td></tr>';
    }).join('');
    return '<div class="ans-msg">Jumlah temuan per outlet per bulan (' + esc(S.periode) + '). Klik sel untuk membuka rincian outlet pada bulan itu. Merah = temuan serius, kuning = peringatan, hijau = bersih.</div>' +
      '<div class="ans-scroll"><table class="ans-t"><thead><tr>' + head + '</tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  function tabTemuan() {
    var semua = [];
    S.hasil.forEach(function (h) {
      h.temuan.forEach(function (t) { semua.push({ o: h, t: t }); });
    });
    var jenis = {};
    semua.forEach(function (x) { jenis[x.t.jenis] = 1; });
    var fj = S.filterJenis, fo = S.filterOutlet, fb = S.filterBulan;
    var tampil = semua.filter(function (x) {
      return (!fj || x.t.jenis === fj) && (!fo || x.o.id === fo) && (!fb || String(x.t.bulan) === fb);
    });
    tampil.sort(function (a, b) {
      if (a.t.lv !== b.t.lv) return a.t.lv === 'err' ? -1 : 1;
      return a.t.bulan - b.t.bulan;
    });
    var ddJ = ddHtml('ans-fj', [{ v: '', t: 'Semua jenis' }].concat(Object.keys(jenis).map(function (j) { return { v: j, t: j }; })), fj);
    var ddO = ddHtml('ans-fo', [{ v: '', t: 'Semua outlet' }].concat(S.hasil.map(function (h) { return { v: h.id, t: h.nama }; })), fo);
    var ddB = S.bulanList.length > 1 ? ddHtml('ans-fb', [{ v: '', t: 'Semua bulan' }].concat(S.bulanList.map(function (m) { return { v: m, t: BULAN[m - 1] }; })), fb) : '';
    S.tampilTemuan = tampil;
    var rows = tampil.map(function (x, i) {
      return '<tr class="ans-klik" data-ti="' + i + '" title="Klik untuk melihat datanya"><td>' + BLN[x.t.bulan - 1] + '</td><td>' + esc(x.o.nama) + '</td><td>' + (x.t.rowRef ? '<span class="ans-badge ans-bb ' + x.t.lv + '" data-bb="' + i + '" title="Lihat Buku Besar akun ini (diambil via fetch)">' + esc(x.t.jenis) + ' ↗</span>' : '<span class="ans-badge ' + x.t.lv + '">' + esc(x.t.jenis) + '</span>') + '</td><td>' + esc(x.t.akun) +
        (x.t.grup ? '<div class="ans-ket">' + esc(x.t.grup) + '</div>' : '') + '</td><td class="ans-ket">' + esc(x.t.ket) + '</td></tr>';
    }).join('');
    return '<div class="ans-bar">' + ddJ + ddO + ddB + '<span class="ans-msg">' + tampil.length + ' temuan</span></div>' +
      (tampil.length ? '<div class="ans-msg">Klik baris temuan untuk membuka datanya di Rincian Outlet. Klik label jenis (↗) untuk menampilkan Buku Besar akunnya dalam popup.</div><div class="ans-scroll"><table class="ans-t"><thead><tr><th>Bulan</th><th>Outlet</th><th>Jenis</th><th>Akun</th><th>Keterangan</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : '<div class="ans-msg">Tidak ada temuan.</div>');
  }

  function tabGabungan() {
    var m = S.bt, map = {}, urut = [];
    S.hasil.forEach(function (h) {
      var r = repOf(h, m);
      if (!r) return;
      r.rows.forEach(function (x) {
        var k = key(x.grup, x.nama);
        if (!map[k]) { map[k] = { grup: x.grup, nama: x.nama, v: [0, 0, 0, 0, 0, 0] }; urut.push(k); }
        x.v.forEach(function (n, i) { map[k].v[i] += n; });
      });
    });
    var tot = [0, 0, 0, 0, 0, 0], grup = null, rows = '';
    urut.forEach(function (k) {
      var x = map[k];
      if (x.grup !== grup) { grup = x.grup; rows += '<tr class="ans-g"><td colspan="7"><span class="ans-gn">' + esc(grup) + '</span></td></tr>'; }
      x.v.forEach(function (n, i) { tot[i] += n; });
      rows += '<tr><td>' + esc(x.nama) + '</td>' + x.v.map(function (n) { return cell(n); }).join('') + '</tr>';
    });
    rows += '<tr class="ans-tot"><td>Total</td>' + tot.map(function (n) { return cell(n); }).join('') + '</tr>';
    return '<div class="ans-bar">' + barBulan() + '<span class="ans-msg">Penjumlahan akun yang sama dari semua outlet yang berhasil diambil (' + esc(BULAN[m - 1] + ' ' + S.tahun) + ').</span></div>' + tabelAkun(rows);
  }

  function tabelAkun(rows) {
    return '<div class="ans-scroll"><table class="ans-t ans-akun"><thead><tr><th rowspan="2">Daftar Akun</th><th colspan="2" class="ans-r">Saldo Awal</th><th colspan="2" class="ans-r">Pergerakan</th><th colspan="2" class="ans-r">Saldo Akhir</th></tr>' +
      '<tr>' + '<th class="ans-r">Debit</th><th class="ans-r">Kredit</th>'.repeat(3) + '</tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  function keteranganTabel(h, m) {
    var t = temuanOf(h, m).filter(function (x) { return x.jenis === 'Saldo tidak normal'; });
    var h1 = '<div class="ans-keta"><b>Keterangan</b>' +
      '<div><span class="ans-badge err">merah</span> Saldo tidak normal serius: akun Kas/Bank bersaldo kredit (kas/bank seharusnya debit; kredit biasanya berarti uang keluar melebihi saldo, atau transaksi salah akun/salah outlet).</div>' +
      '<div><span class="ans-badge warn">kuning</span> Saldo tidak normal ringan: sisi saldo (debit/kredit) berlawanan dengan sifat akunnya, mis. Piutang Lain bersaldo kredit. Perlu dicek, belum tentu salah.</div>' +
      '<div><span class="ans-pk"></span> Baris merah muda = akun yang punya temuan; baris kuning = akun yang Anda klik dari tab Temuan.</div>' +
      '<div class="ans-ket">Sifat normal: Kas, Bank, Harta Lancar, Harta Tetap, Beban = Debit. Kewajiban, Hasil Diterima Dimuka, Modal, Pendapatan Lain-lain = Kredit. Akun akumulasi, penyusutan dan prive dilewati.</div>';
    if (t.length) {
      h1 += '<div class="ans-ketl"><b>Akun bersaldo tidak normal di outlet dan bulan ini:</b><ul>' + t.map(function (x) {
        return '<li><span class="ans-badge ' + x.lv + '">' + (x.lv === 'err' ? 'serius' : 'cek') + '</span> ' + esc(x.akun) + ' <span class="ans-ket">(' + esc(x.grup || '') + ')</span> — ' + esc(x.ket) + '</li>';
      }).join('') + '</ul></div>';
    }
    return h1 + '</div>';
  }

  function tabRincian() {
    var m = S.bt;
    var ddRo = ddHtml('ans-ro', S.hasil.map(function (h) { return { v: h.id, t: h.nama }; }), S.outlet);
    var h = S.hasil.filter(function (x) { return x.id === S.outlet; })[0];
    var isi = '';
    var r = h ? repOf(h, m) : null;
    if (h && !r) {
      isi = '<div class="ans-msg ans-neg">' + esc((h.data[m] && h.data[m].err) || h.err || 'Data tidak tersedia') + '</div>';
    } else if (h) {
      var bad = {};
      temuanOf(h, m).forEach(function (t) { if (t.rowRef) bad[key(t.rowRef.grup, t.rowRef.nama)] = 1; });
      var grup = null, rows = '';
      r.rows.forEach(function (x) {
        if (x.grup !== grup) { grup = x.grup; rows += '<tr class="ans-g"><td colspan="7"><span class="ans-gn">' + esc(grup) + '</span></td></tr>'; }
        var kk = key(x.grup, x.nama);
        var cls = S.fokus === kk ? ' class="ans-fokus"' : bad[kk] ? ' class="ans-temu"' : '';
        rows += '<tr' + cls + ' data-k="' + esc(kk) + '"><td>' + esc(x.nama) + '</td>' + x.v.map(function (n) { return cell(n); }).join('') + '</tr>';
      });
      rows += '<tr class="ans-tot' + (S.fokus === 'TOTAL' ? ' ans-fokus' : '') + '" data-k="TOTAL"><td>Total</td>' + r.total.map(function (n) { return cell(n); }).join('') + '</tr>';
      isi = tabelAkun(rows) + keteranganTabel(h, m);
      if (h.errPrev) isi = '<div class="ans-msg ans-neg">Bulan sebelum rentang gagal diambil: ' + esc(h.errPrev) + '</div>' + isi;
    }
    return '<div class="ans-bar">' + (S.dariTemuan ? '<button type="button" class="ans-btn ans-abu" data-aksi="balik">← Kembali ke Temuan</button>' : '') + ddRo + barBulan() + '<span class="ans-msg">Baris merah muda = akun yang punya temuan' + (S.fokus ? ', baris kuning = akun yang Anda klik' : '') + '.</span></div>' + isi;
  }

  // ---------- Dropdown ringan (pengganti <select>; halaman ERZAP mengubah semua <select> jadi lambat) ----------
  function ddHtml(id, opts, val) {
    var cur = opts.filter(function (o) { return String(o.v) === String(val); })[0] || opts[0] || { v: '', t: '' };
    var cari = opts.length > 12 ? '<input type="text" class="ans-ddc" placeholder="Cari..." autocomplete="off">' : '';
    return '<div class="ans-dd" id="' + id + '" data-val="' + esc(cur.v) + '"><button type="button" class="ans-ddb">' + esc(cur.t) + ' ▾</button>' +
      '<div class="ans-ddl">' + cari + '<div class="ans-ddw">' + opts.map(function (o) {
        return '<div class="ans-ddo' + (String(o.v) === String(cur.v) ? ' on' : '') + '" data-v="' + esc(o.v) + '">' + esc(o.t) + '</div>';
      }).join('') + '</div></div></div>';
  }
  function ddVal(id) { var d = $('#' + id); return d ? d.dataset.val : ''; }
  function ddSet(id, v) {
    var d = $('#' + id); if (!d) return;
    Array.prototype.forEach.call(d.querySelectorAll('.ans-ddo'), function (o) {
      var on = o.dataset.v === String(v);
      o.classList.toggle('on', on);
      if (on) { d.dataset.val = o.dataset.v; d.querySelector('.ans-ddb').textContent = o.textContent + ' ▾'; }
    });
  }
  function closeDd() {
    Array.prototype.forEach.call(document.querySelectorAll('.ans-dd.buka'), function (d) { d.classList.remove('buka'); });
    var mp = $('#ans-msp'); if (mp) mp.classList.remove('buka');
  }
  function filterDd(c) {
    var q = c.value.toLowerCase();
    Array.prototype.forEach.call(c.parentNode.querySelectorAll('.ans-ddo'), function (o) {
      o.style.display = o.textContent.toLowerCase().indexOf(q) >= 0 ? '' : 'none';
    });
  }
  var ddOn = {
    'ans-dari': function (v) { if (parseInt(ddVal('ans-sampai'), 10) < parseInt(v, 10)) ddSet('ans-sampai', v); },
    'ans-sampai': function (v) { if (parseInt(ddVal('ans-dari'), 10) > parseInt(v, 10)) ddSet('ans-dari', v); },
    'ans-bt': function (v) { S.bt = parseInt(v, 10); render(); },
    'ans-fj': function (v) { S.filterJenis = v; render(); },
    'ans-fo': function (v) { S.filterOutlet = v; render(); },
    'ans-fb': function (v) { S.filterBulan = v; render(); },
    'ans-ro': function (v) { S.outlet = v; render(); }
  };
  function optsBulan() { return S.bulanList.map(function (m) { return { v: m, t: BULAN[m - 1] + ' ' + S.tahun }; }); }

  // ---------- Panel ----------
  function labelMs() {
    var n = S.daftar.length;
    var dipilih = S.daftar.filter(function (o) { return S.pilih[o.id]; });
    var c = dipilih.length;
    var t = c === n ? 'Semua outlet (' + n + ')' : c === 0 ? 'Pilih outlet' : c === 1 ? dipilih[0].nama : c + ' dari ' + n + ' outlet';
    $('#ans-msb').textContent = t + ' ▾';
  }
  function isiMs() {
    var q = $('#ans-mscari').value.toLowerCase();
    var h = S.daftar.filter(function (o) { return !q || o.nama.toLowerCase().indexOf(q) >= 0; }).map(function (o) {
      return '<label class="ans-mi"><input type="checkbox" data-id="' + esc(o.id) + '"' + (S.pilih[o.id] ? ' checked' : '') + '> ' + esc(o.nama) + '</label>';
    }).join('');
    $('#ans-msl').innerHTML = h || '<div class="ans-msg" style="padding:8px">Tidak ada yang cocok.</div>';
  }

  function buatPanel(form) {
    var selTahun = $('select[name="laporan_dari[year]"]', form);
    var selBulan = $('select[name="laporan_dari[month]"]', form);
    var tahunOpts = Array.prototype.map.call(selTahun.options, function (o) { return { v: o.value, t: o.text }; });
    var bulanOpts = BULAN.map(function (b, i) { return { v: i + 1, t: b }; });

    var p = document.createElement('div');
    p.id = 'ans-panel';
    p.innerHTML =
      '<div id="ans-head"><div><b>AUDIT NERACA SALDO</b><small>v' + VERSION + '</small></div><span id="ans-tgl">Sembunyikan</span></div>' +
      '<div id="ans-body">' +
      '<div class="ans-bar">' +
      '<span class="ans-lbl">Outlet:</span><div class="ans-ms" id="ans-ms"><button type="button" class="ans-msb" id="ans-msb"></button>' +
      '<div class="ans-msp" id="ans-msp"><input type="text" id="ans-mscari" placeholder="Cari outlet..." autocomplete="off">' +
      '<div class="ans-msa"><a data-aksi="all">Semua</a><a data-aksi="none">Kosongkan</a><a data-aksi="P">Hanya P</a><a data-aksi="S">Hanya S</a></div>' +
      '<div class="ans-msl" id="ans-msl"></div></div></div>' +
      '<span class="ans-lbl">Tahun:</span>' + ddHtml('ans-tahun', tahunOpts, selTahun.value) +
      '<span class="ans-lbl">Dari bulan:</span>' + ddHtml('ans-dari', bulanOpts, selBulan.value) +
      '<span class="ans-lbl">Sampai bulan:</span>' + ddHtml('ans-sampai', bulanOpts, selBulan.value) +
      '</div><div class="ans-bar">' +
      '<label><input type="checkbox" id="ans-lalu" checked> Bandingkan dengan bulan lalu</label>' +
      '<button type="button" class="ans-btn" id="ans-go">Ambil Laporan</button>' +
      '</div>' +
      '<div class="ans-prog" id="ans-prog"><i></i></div>' +
      '<div class="ans-msg" id="ans-msg">Pilih Tahun, Dari bulan, dan Sampai bulan, lalu klik Ambil Laporan. Semakin banyak bulan dan outlet, semakin lama (± 2,5 detik per outlet per bulan).</div>' +
      '<div id="ans-hasil"></div>' +
      '</div>';
    form.insertAdjacentElement('afterend', p);

    $('#ans-head').addEventListener('click', function () {
      var t = p.classList.toggle('ans-tutup');
      $('#ans-tgl').textContent = t ? 'Tampilkan' : 'Sembunyikan';
    });
    S.daftar.forEach(function (o) { S.pilih[o.id] = true; });
    labelMs(); isiMs();
    $('#ans-msb').addEventListener('click', function (e) {
      e.stopPropagation();
      var pp = $('#ans-msp'); var buka = !pp.classList.contains('buka');
      closeDd();
      pp.classList.toggle('buka', buka);
      if (buka) { $('#ans-mscari').value = ''; isiMs(); $('#ans-mscari').focus(); }
    });
    $('#ans-mscari').addEventListener('input', isiMs);
    $('#ans-msl').addEventListener('change', function (e) {
      var id = e.target.dataset.id; if (!id) return;
      S.pilih[id] = e.target.checked; labelMs();
    });
    $('#ans-msp').addEventListener('click', function (e) {
      e.stopPropagation();
      var a = e.target.closest('a[data-aksi]'); if (!a) return;
      var k = a.dataset.aksi;
      S.daftar.forEach(function (o) {
        S.pilih[o.id] = k === 'all' ? true : k === 'none' ? false : o.nama.charAt(0).toUpperCase() === k;
      });
      labelMs(); isiMs();
    });
    document.addEventListener('click', closeDd);
    $('#ans-go').addEventListener('click', function (e) {
      e.preventDefault();
      if (S.jalan) {
        S.batal = true;
        this.disabled = true;
        this.textContent = 'Membatalkan...';
        return;
      }
      jalankan();
    });
    p.addEventListener('click', function (e) {
      var ddb = e.target.closest('.ans-ddb');
      if (ddb) {
        e.stopPropagation();
        var dd = ddb.parentNode, buka = !dd.classList.contains('buka');
        closeDd();
        dd.classList.toggle('buka', buka);
        var c = dd.querySelector('.ans-ddc');
        if (buka && c) { c.value = ''; filterDd(c); c.focus(); }
        return;
      }
      var oo = e.target.closest('.ans-ddo');
      if (oo) {
        e.stopPropagation();
        var d = oo.closest('.ans-dd');
        closeDd();
        ddSet(d.id, oo.dataset.v);
        if (ddOn[d.id]) ddOn[d.id](oo.dataset.v);
        return;
      }
      if (e.target.closest('.ans-ddc')) { e.stopPropagation(); return; }
      var balik = e.target.closest('[data-aksi="balik"]');
      if (balik) { S.tab = 'temuan'; S.dariTemuan = false; S.fokus = ''; render(); return; }
      var bb = e.target.closest('[data-bb]');
      if (bb) {
        var y = S.tampilTemuan[parseInt(bb.dataset.bb, 10)];
        if (y) bukaBBDalam(y);
        return;
      }
      if (e.target.closest('[data-bbtab]')) { if (S.bb) bukaBBTab(S.bb.x); return; }
      var ti = e.target.closest('tr[data-ti]');
      if (ti) {
        var x = S.tampilTemuan[parseInt(ti.dataset.ti, 10)];
        if (x) {
          S.outlet = x.o.id; S.bt = x.t.bulan; S.tab = 'rincian'; S.dariTemuan = true;
          S.fokus = x.t.rowRef ? key(x.t.rowRef.grup, x.t.rowRef.nama) : (/^Total/.test(x.t.akun) ? 'TOTAL' : '');
          render(); gulirFokus();
        }
        return;
      }
      var tab = e.target.closest('.ans-tab');
      if (tab) { S.tab = tab.dataset.tab; S.fokus = ''; S.dariTemuan = false; render(); return; }
      var td = e.target.closest('td[data-bulan]');
      if (td) { S.outlet = td.dataset.outlet; S.bt = parseInt(td.dataset.bulan, 10); S.tab = 'rincian'; render(); return; }
      var tr = e.target.closest('tr[data-outlet]');
      if (tr) { S.outlet = tr.dataset.outlet; S.tab = 'rincian'; render(); }
    });
    p.addEventListener('input', function (e) {
      if (e.target.classList.contains('ans-ddc')) filterDd(e.target);
    });
  }

  // ---------- Buku Besar via fetch (ditampilkan di panel) ----------
  var bbToken = null;
  async function bbTokenAmbil() {
    if (bbToken) return bbToken;
    var r = await fetch('/laporans/laporan_buku_besar/new', { credentials: 'same-origin' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    var d = new DOMParser().parseFromString(await r.text(), 'text/html');
    var f = d.getElementById('pencarian_laporan_buku_besar');
    var t = f && f.querySelector('input[name="authenticity_token"]');
    if (!t) throw new Error('Form Buku Besar tidak ditemukan (sesi habis?)');
    bbToken = t.value;
    return bbToken;
  }
  function pn(t) { return parseFloat(String(t || '').replace(/[^0-9.\-]/g, '')) || 0; }
  async function bbCariAkun(nama, outlet) {
    var r = await fetch('/perkiraans/auto_complete_search_nama/new?term=' + encodeURIComponent(nama) + '&max_row=50&term2=&idoutlet=', {
      credentials: 'same-origin', headers: { 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json' }
    });
    if (!r.ok) throw new Error('Cari akun gagal: HTTP ' + r.status);
    var list = await r.json();
    var norm = function (t) { return String(t || '').replace(/^\s*\d+\s*-\s*/, '').trim().toLowerCase(); };
    var cocok = list.filter(function (a) { return norm(a.nama) === norm(nama); });
    return cocok.filter(function (a) { return String(a.idoutlet || '').split(',').indexOf(String(outlet)) >= 0; })[0] || cocok[0] || null;
  }
  function bbParse(html) {
    var d = new DOMParser().parseFromString(html, 'text/html');
    var tbs = Array.prototype.slice.call(d.querySelectorAll('table')).sort(function (a, b) { return b.rows.length - a.rows.length; });
    var t = tbs[0];
    var out = { rows: [], awal: null, dt: 0, kr: 0, akhir: null, a: 0, b: 0, n: 0 };
    var m = /Menampilkan\s+data\s+(\d+)\s*-\s*(\d+)\s+dari\s+total\s+data\s+(\d+)/i.exec(d.body ? d.body.textContent.replace(/\s+/g, ' ') : '');
    if (m) { out.a = +m[1]; out.b = +m[2]; out.n = +m[3]; }
    if (!t) return out;
    Array.prototype.forEach.call(t.rows, function (r) {
      var c = Array.prototype.map.call(r.cells, function (x) { return x.textContent.replace(/\s+/g, ' ').trim(); });
      if (c[0] === 'Saldo Awal') out.awal = pn(c[1]);
      else if (c[0] === 'Sub Total') { out.dt = pn(c[1]); out.kr = pn(c[2]); }
      else if (c[0] === 'Saldo Akhir') out.akhir = pn(c[1]);
      else if (c.length >= 8 && /^\d+$/.test(c[0])) out.rows.push({ no: c[0], jurnal: c[1], tgl: c[2], waktu: c[3], saldo: c[4], deb: c[5], kre: c[6], ket: c[7] });
    });
    return out;
  }
  async function bbHalaman(akun, x, hal) {
    var tok = await bbTokenAmbil();
    var body = new URLSearchParams({
      authenticity_token: tok, 'perkiraan[perkiraan_nama]': akun.nama, 'perkiraan[idperkiraan]': akun.id,
      'pencarian[is_jurnal_manual]': '0', 'pencarian[jenis_tanggal]': 'tanggal',
      'pencarian[tanggal_dari]': x.dari, 'pencarian[tanggal_sampai]': x.sampai, 'pencarian[idoutlet_own]': x.o.id
    });
    var err;
    for (var a = 0; a < 2; a++) {
      try {
        var r = await fetch('/laporans/laporan_buku_besar/new' + (hal > 1 ? '?page=' + hal : ''), {
          method: 'POST', credentials: 'same-origin', headers: { 'X-Requested-With': 'XMLHttpRequest' }, body: body
        });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return bbParse(await r.text());
      } catch (e) { err = e; await new Promise(function (ok) { setTimeout(ok, 700); }); }
    }
    throw err;
  }
  async function bbSemua(akun, x, id) {
    var rows = [], awal = null, akhir = null, n = 0, dipotong = false;
    for (var hal = 1; hal <= 10; hal++) {
      var pg = await bbHalaman(akun, x, hal);
      if (id !== bbSeq) return null;
      if (hal === 1) awal = pg.awal;
      rows = rows.concat(pg.rows); akhir = pg.akhir; n = pg.n;
      if (!pg.rows.length || (pg.n ? pg.b >= pg.n : pg.rows.length < 1000)) break;
      if (hal === 10) dipotong = true;
    }
    return { rows: rows, awal: awal, akhir: akhir, n: n, dipotong: dipotong };
  }
  async function muatBB(x) {
    var id = ++bbSeq;
    var bb = S.bb;
    try {
      var akun = await bbCariAkun(x.t.akun, x.o.id);
      if (!akun) throw new Error('Akun "' + x.t.akun + '" tidak ditemukan di pencarian akun Buku Besar.');
      var h = await bbSemua(akun, x, id);
      if (!h) return;
      var lebar = 0, dariEf = x.dari;
      // bulan tanpa transaksi: ERZAP tidak menampilkan Saldo Awal, jadi lebarkan ke bulan sebelumnya sampai ada transaksi
      if (!h.rows.length) {
        for (var k = 1; k <= 12; k++) {
          var d0 = new Date(S.tahun, x.t.bulan - 1 - k, 1);
          var dari2 = '01-' + (d0.getMonth() < 9 ? '0' : '') + (d0.getMonth() + 1) + '-' + d0.getFullYear();
          var x2 = { o: x.o, t: x.t, dari: dari2, sampai: x.sampai };
          var h2 = await bbSemua(akun, x2, id);
          if (!h2) return;
          if (h2.rows.length) { h = h2; lebar = k; dariEf = dari2; break; }
        }
      }
      var dt = 0, kr = 0, rows = h.rows;
      rows.forEach(function (r) { dt += pn(r.deb); kr += pn(r.kre); });
      var neg = -1;
      for (var i = 0; i < rows.length; i++) { if (pn(rows[i].saldo) < -TOL) { neg = i; break; } }
      bb.status = 'ok'; bb.rows = rows; bb.awal = h.awal; bb.dt = dt; bb.kr = kr; bb.akhir = h.akhir; bb.n = h.n; bb.dipotong = h.dipotong; bb.neg = neg; bb.akun = akun.nama;
      bb.selisih = (h.awal || 0) + dt - kr - (h.akhir || 0); bb.lebar = lebar; bb.dariEf = dariEf;
    } catch (e) {
      bb.status = 'err'; bb.msg = (e && e.message) || String(e);
    }
    if (id === bbSeq) renderBB();
  }
  var bbSeq = 0;
  function bukaBBDalam(x) {
    var m = x.t.bulan, y = S.tahun;
    var akhir = new Date(y, m, 0).getDate();
    var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
    x.dari = '01-' + p2(m) + '-' + y; x.sampai = p2(akhir) + '-' + p2(m) + '-' + y;
    S.bb = { x: x, status: 'muat' };
    renderBB();
    muatBB(x);
  }
  function renderBB() {
    if (!S.bb) return;
    var m = $('#ans-bbm');
    if (!m) {
      m = document.createElement('div');
      m.id = 'ans-bbm'; m.className = 'ans-mo';
      m.addEventListener('click', function (e) {
        if (e.target === m || e.target.closest('[data-bbx]')) { tutupBB(); return; }
        if (e.target.closest('[data-bbtab]') && S.bb) bukaBBTab(S.bb.x);
      });
      document.body.appendChild(m);
      document.body.style.overflow = 'hidden';
    }
    m.innerHTML = '<div class="ans-md"><div class="ans-mh"><b>Buku Besar</b><button type="button" class="ans-mx" data-bbx="1" title="Tutup (Esc)">✕</button></div><div class="ans-mb">' + bbIsi() + '</div></div>';
    var tr = m.querySelector('tr.ans-fokus'), sc = m.querySelector('.ans-scroll');
    if (tr && sc) {
      var d = tr.getBoundingClientRect().top - sc.getBoundingClientRect().top;
      sc.scrollTop = Math.max(0, sc.scrollTop + d - sc.clientHeight / 3);
    }
  }
  function tutupBB() {
    // batalkan pengambilan yang masih jalan, supaya popup tidak muncul lagi setelah ditutup
    bbSeq++;
    S.bb = null;
    var m = $('#ans-bbm');
    if (m) { m.remove(); document.body.style.overflow = ''; }
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('#ans-bbm')) tutupBB(); });

  function bbSaldoNeraca(x) {
    var h = S.hasil.filter(function (o) { return o.id === x.o.id; })[0];
    var r = h ? repOf(h, x.t.bulan) : null;
    var row = r && x.t.rowRef ? r.rows.filter(function (q) { return key(q.grup, q.nama) === key(x.t.rowRef.grup, x.t.rowRef.nama); })[0] : null;
    return row ? ' Saldo akhir menurut Neraca Saldo: Debit ' + esc(fmt(row.v[4])) + ', Kredit ' + esc(fmt(row.v[5])) + '.' : '';
  }
  function bbIsi() {
    var bb = S.bb;
    if (!bb) return '<div class="ans-msg">Belum ada Buku Besar yang dibuka.</div>';
    var x = bb.x;
    var bar = '<div class="ans-bar"><button type="button" class="ans-btn ans-abu" data-bbtab="1">Buka di tab baru ↗</button>' +
      '<span class="ans-msg"><b>' + esc(x.t.akun) + '</b> · ' + esc(x.o.nama) + ' · ' + esc((bb.dariEf || x.dari) + ' s/d ' + x.sampai) + '</span></div>';
    if (bb.status === 'muat') return bar + '<div class="ans-msg">Mengambil Buku Besar...</div>';
    if (bb.status === 'err') return bar + '<div class="ans-msg ans-neg">Gagal: ' + esc(bb.msg) + '</div>';
    var cards = '<div class="ans-cards">' +
      '<div class="ans-card"><span>Saldo awal</span><b>' + esc(fmt(bb.awal || 0)) + '</b></div>' +
      '<div class="ans-card"><span>Total debit</span><b>' + esc(fmt(bb.dt)) + '</b></div>' +
      '<div class="ans-card"><span>Total kredit</span><b>' + esc(fmt(bb.kr)) + '</b></div>' +
      '<div class="ans-card ' + ((bb.akhir || 0) < -TOL ? 'bad' : 'good') + '"><span>Saldo akhir</span><b>' + esc(fmt(bb.akhir || 0)) + '</b></div></div>';
    var info = '';
    if (bb.neg >= 0) {
      var r = bb.rows[bb.neg];
      info = '<div class="ans-msg">Saldo mulai minus pada transaksi no ' + esc(r.no) + ' (' + esc(r.tgl) + ', jurnal ' + esc(r.jurnal) + '): ' + esc(r.ket.slice(0, 160)) + '. Posisi Saldo ' + esc(r.saldo) + '.</div>';
    } else if (bb.rows.length) {
      info = '<div class="ans-msg">Tidak ada baris yang berposisi saldo minus pada periode ini.</div>';
    }
    if (Math.abs(bb.selisih || 0) > TOL) info += '<div class="ans-msg ans-neg">Awal + debit − kredit dari baris tidak sama dengan Saldo Akhir ERZAP (selisih ' + esc(fmt(bb.selisih)) + '). Biasanya ada transaksi baru/mundur saat data diambil; tutup lalu klik lagi untuk mengambil ulang.</div>';
    if (bb.dipotong) info += '<div class="ans-msg ans-neg">Data dipotong di 10.000 baris pertama (total ' + bb.n + ').</div>';
    var nsKet = bbSaldoNeraca(x);
    if (bb.lebar) info = '<div class="ans-msg">Tidak ada transaksi pada ' + esc(BULAN[x.t.bulan - 1] + ' ' + S.tahun) + ', jadi tampilan dimulai dari ' + esc(bb.dariEf) + ' agar saldo bawaan terlihat.' + nsKet + '</div>' + info;
    if (!bb.rows.length) return bar + cards + '<div class="ans-msg">Tidak ada transaksi pada 12 bulan terakhir sampai ' + esc(x.sampai) + '.' + nsKet + '</div>';
    var rows = bb.rows.map(function (r, i) {
      var min = pn(r.saldo) < -TOL;
      var cls = i === bb.neg ? ' class="ans-fokus"' : min ? ' class="ans-temu"' : '';
      return '<tr' + cls + '><td>' + esc(r.no) + '</td><td>' + esc(r.jurnal) + '</td><td>' + esc(r.tgl) + '</td><td class="ans-n' + (min ? ' ans-neg' : '') + '">' + esc(r.saldo) + '</td><td class="ans-n">' + esc(r.deb) + '</td><td class="ans-n">' + esc(r.kre) + '</td><td class="ans-ket">' + esc(r.ket) + '</td></tr>';
    }).join('');
    var totalRow = '<tr class="ans-tot"><td colspan="3">Total (' + bb.rows.length + ' transaksi)</td><td class="ans-n' + ((bb.akhir || 0) < -TOL ? ' ans-neg' : '') + '">' + esc(fmt(bb.akhir || 0)) + '</td><td class="ans-n">' + esc(fmt(bb.dt)) + '</td><td class="ans-n">' + esc(fmt(bb.kr)) + '</td><td class="ans-ket">Posisi Saldo = Saldo Akhir. Saldo awal ' + esc(fmt(bb.awal || 0)) + '</td></tr>';
    return bar + cards + info + '<div class="ans-msg">Baris merah muda = Posisi Saldo minus; baris kuning = transaksi pertama yang membuat saldo minus. ' + bb.rows.length + ' dari ' + bb.n + ' transaksi.</div>' +
      '<div class="ans-scroll"><table class="ans-t"><thead><tr><th>No</th><th>No Jurnal</th><th>Tanggal</th><th class="ans-r">Posisi Saldo</th><th class="ans-r">Debit</th><th class="ans-r">Kredit</th><th>Keterangan</th></tr></thead><tbody>' + rows + totalRow + '</tbody></table></div>';
  }

  function bukaBBTab(x) {
    var m = x.t.bulan, y = S.tahun;
    var akhir = new Date(y, m, 0).getDate();
    var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
    var data = { akun: x.t.akun, outlet: x.o.id, outletNama: x.o.nama, dari: '01-' + p2(m) + '-' + y, sampai: p2(akhir) + '-' + p2(m) + '-' + y };
    window.open('/laporans/laporan_buku_besar/new#ans=' + encodeURIComponent(JSON.stringify(data)), '_blank');
  }

  // ---------- Halaman Buku Besar: isi form otomatis dari tautan Audit Neraca Saldo ----------
  if (/\/laporans\/laporan_buku_besar/.test(location.pathname)) {
    bukuBesar();
    return;
  }

  function bukuBesar() {
    var m = /[#&]ans=([^&]+)/.exec(location.hash);
    if (!m) return;
    var p;
    try { p = JSON.parse(decodeURIComponent(m[1])); } catch (e) { return; }
    var tries = 0;
    var iv = setInterval(async function () {
      // fitur private: user tanpa akses tidak boleh memakai pengisian otomatis dari tautan audit
      var izin = bolehFitur('auditNeracaSaldo');
      if (izin === false) { clearInterval(iv); return; }
      if (izin === null) { if (++tries > 120) clearInterval(iv); return; }
      var form = document.getElementById('pencarian_laporan_buku_besar');
      if (!form) { if (++tries > 120) clearInterval(iv); return; }
      clearInterval(iv);
      history.replaceState(null, '', location.pathname + location.search);
      var info = document.createElement('div');
      info.style.cssText = 'margin:8px 0;padding:8px 12px;border-radius:6px;background:#eef4ff;color:#1d4ed8;font-size:13px';
      info.textContent = 'Audit Neraca Saldo: membuka Buku Besar ' + p.akun + ' (' + p.outletNama + ') ' + p.dari + ' s/d ' + p.sampai + '...';
      form.parentNode.insertBefore(info, form);
      try {
        var r = await fetch('/perkiraans/auto_complete_search_nama/new?term=' + encodeURIComponent(p.akun) + '&max_row=50&term2=&idoutlet=', { headers: { 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json' }, credentials: 'same-origin' });
        var list = await r.json();
        var norm = function (t) { return String(t || '').replace(/^\s*\d+\s*-\s*/, '').trim().toLowerCase(); };
        var cocok = list.filter(function (a) { return norm(a.nama) === norm(p.akun); });
        var pakai = cocok.filter(function (a) { return String(a.idoutlet || '').split(',').indexOf(String(p.outlet)) >= 0; })[0] || cocok[0];
        if (!pakai) { info.style.background = '#fdecec'; info.style.color = '#d93636'; info.textContent += ' Akun tidak ditemukan, pilih akun secara manual.'; return; }
        var set = function (n, v) { var e = form.elements[n]; if (e) e.value = v; };
        set('perkiraan[perkiraan_nama]', pakai.nama);
        set('perkiraan[idperkiraan]', pakai.id);
        set('pencarian[tanggal_dari]', p.dari);
        set('pencarian[tanggal_sampai]', p.sampai);
        set('outlet[nama]', '');
        set('pencarian[idoutlet_own]', p.outlet);
        form.submit();
      } catch (e) {
        info.style.background = '#fdecec'; info.style.color = '#d93636';
        info.textContent += ' Gagal mengisi otomatis: ' + (e && e.message || e);
      }
    }, 500);
  }

  // ====== HAK AKSES (JSON) ======
  // public  = semua user. private = hanya role yang punya fitur itu ("*" = semua fitur).
  // Fitur private: auditNeracaSaldo (panel Audit Neraca Saldo). Hanya tampilan, bukan pengamanan (server tetap memeriksa).
  var AKSES_JSON = `{
    "public": [],
    "private": ["auditNeracaSaldo"],
    "role": {
      "pusat": {
        "nama": ["SURYO", "SENTOT"],
        "fitur": ["*"]
      }
    }
  }`;

  function bacaAkses() {
    try {
      var a = JSON.parse(AKSES_JSON) || {};
      var role = a.role && typeof a.role === 'object' ? a.role : {};
      return {
        pub: Array.isArray(a.public) ? a.public.map(String) : [],
        role: Object.keys(role).map(function (k) {
          var r = role[k] || {};
          return {
            nama: Array.isArray(r.nama) ? r.nama.map(String) : [],
            fitur: Array.isArray(r.fitur) ? r.fitur.map(String) : []
          };
        })
      };
    } catch (err) {
      console.error('[auditneracasaldo.js] AKSES_JSON tidak valid -> akses ditutup:', err.message);
      return { pub: [], role: [] };
    }
  }

  // Nama dicocokkan dengan #info_kasir sebagai potongan teks (tanpa beda huruf besar/kecil), sesuai README.
  function rapihNama(t) { return String(t == null ? '' : t).replace(/\s+/g, ' ').trim().toLowerCase(); }

  // true = boleh, false = tidak boleh, null = nama user belum terbaca.
  // Role dicocokkan urut dari atas; role pertama yang namanya cocok yang menentukan.
  function bolehFitur(fitur) {
    var ak = bacaAkses();
    if (ak.pub.indexOf(fitur) !== -1) return true;
    var el = document.getElementById('info_kasir');
    var nama = el ? rapihNama(el.textContent) : '';
    if (!nama) return null;
    for (var i = 0; i < ak.role.length; i++) {
      var r = ak.role[i];
      var cocok = r.nama.some(function (u) { u = rapihNama(u); return u !== '' && nama.indexOf(u) !== -1; });
      if (cocok) return r.fitur.indexOf('*') !== -1 || r.fitur.indexOf(fitur) !== -1;
    }
    return false;
  }

  function init() {
    var tries = 0;
    var iv = setInterval(async function () {
      var izin = bolehFitur('auditNeracaSaldo');
      if (izin === false) { clearInterval(iv); return; }
      if (izin === null) { if (++tries > 120) clearInterval(iv); return; }
      var form = $('#pencarian_neraca');
      if (form) {
        clearInterval(iv);
        if ($('#ans-panel')) return;
        try { S.daftar = await muatOutlet(); } catch (e) { S.daftar = []; }
        addCss();
        buatPanel(form);
        if (!S.daftar.length) setMsg('Daftar outlet gagal dimuat. Muat ulang halaman.');
      } else if (++tries > 120) {
        clearInterval(iv);
      }
    }, 500);
  }

  init();
})();
