// ==UserScript==
// @name         ERZAP Rasio Keuangan - Banding Rasio (Periode + Outlet)
// @namespace    erzap.rasiobanding
// @version      2.5.2
// @description  Satu panel di bawah judul Rasio Keuangan dengan dua tab: Banding Periode (dua periode) dan Banding Outlet (banyak outlet). Data via fetch.
// @match        https://*.erzap.com/laporans/rasio_keuangan*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=erzap.com
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  var BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  var BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  var LEBIH_KECIL_BAGUS = ['Total Utang', 'Perbandingan Utang dan Modal', 'Piutang Belum Tertagih'];
  var NETRAL = ['Stok di Gudang', 'Total Aset'];
  var RINGKAS = ['Penjualan Bersih', 'Laba Bersih', 'Daya Tahan Kas']; // tetap terlihat di kartu outlet (mobile)
  var VERSI = '2.5.2'; // samakan dengan @version di atas
  var PANEL_ID = 'rkb_panel';
  var PARALEL = 3;

  // ====================== util ======================
  function el(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  }

  function css() {
    if (document.getElementById('rkb_css')) return;
    var s = document.createElement('style');
    s.id = 'rkb_css';
    s.textContent = [
      '#rkb_panel{border:1px solid #dee2e6;border-radius:6px;background:#fff;margin:10px 0 14px;font-size:13px;max-width:100%;box-sizing:border-box}',
      '#rkb_panel .rkb_head{display:flex;align-items:center;justify-content:space-between;padding:8px 12px;cursor:pointer;user-select:none;font-weight:600}',
      '#rkb_panel .rkb_head small{font-weight:400;color:#6c757d;margin-left:8px}',
      '#rkb_panel .rkb_kanan{display:flex;align-items:center;gap:10px}',
      '#rkb_panel .rkb_ver{font-weight:400;font-size:11px;color:#6c757d;background:#f1f3f5;border-radius:8px;padding:1px 8px}',
      '#rkb_panel .rkb_body{padding:0 12px 10px;border-top:1px solid #eee}',
      '#rkb_panel .rkb_tabs{display:flex;gap:4px;margin:8px 0 10px;border-bottom:1px solid #dee2e6}',
      '#rkb_panel .rkb_tab{padding:6px 16px;border:1px solid transparent;border-bottom:0;border-radius:4px 4px 0 0;background:none;cursor:pointer;font-size:13px;color:#495057;margin-bottom:-1px}',
      '#rkb_panel .rkb_tab.aktif{background:#fff;border-color:#dee2e6;color:#0d6efd;font-weight:600}',
      '#rkb_panel .rkb_row{display:flex;flex-wrap:wrap;align-items:flex-end;gap:14px;margin-bottom:10px}',
      '#rkb_panel .rkb_grp{display:flex;flex-direction:column;gap:4px}',
      '#rkb_panel .rkb_grp>b{font-size:12px;color:#495057}',
      '#rkb_panel .rkb_set{display:flex;gap:6px;align-items:center}',
      '#rkb_panel .rkb_dd{position:relative}',
      '#rkb_panel .rkb_dd_b{min-width:92px;text-align:left;padding:5px 24px 5px 8px;border:1px solid #ced4da;border-radius:4px;background:#fff;cursor:pointer;position:relative;font-size:13px}',
      '#rkb_panel .rkb_dd_b:after{content:"\\25BE";position:absolute;right:8px;top:5px;color:#6c757d}',
      '#rkb_panel .rkb_dd_l{display:none;position:absolute;z-index:50;top:100%;left:0;min-width:100%;max-height:260px;overflow:auto;background:#fff;border:1px solid #ced4da;border-radius:4px;box-shadow:0 4px 10px rgba(0,0,0,.12)}',
      '#rkb_panel .rkb_dd.buka .rkb_dd_l{display:block}',
      '#rkb_panel .rkb_dd_i{padding:5px 10px;cursor:pointer;white-space:nowrap}',
      '#rkb_panel .rkb_dd_i:hover{background:#f1f3f5}',
      '#rkb_panel .rkb_dd_i.aktif{background:#e7f1ff;font-weight:600}',
      '#rkb_panel .rkb_ol{min-width:260px;padding:6px}',
      '#rkb_panel .rkb_ol input[type=text]{width:100%;box-sizing:border-box;padding:4px 6px;border:1px solid #ced4da;border-radius:4px;margin-bottom:4px}',
      '#rkb_panel .rkb_ol .rkb_act{display:flex;gap:10px;margin:2px 0 4px}',
      '#rkb_panel .rkb_ol .rkb_act a{cursor:pointer;color:#0d6efd}',
      '#rkb_panel .rkb_ol label{display:flex;gap:6px;align-items:center;padding:3px 2px;cursor:pointer;white-space:nowrap}',
      '#rkb_panel .rkb_btn{padding:6px 16px;border:0;border-radius:4px;background:#0d6efd;color:#fff;cursor:pointer;font-size:13px}',
      '#rkb_panel .rkb_btn.batal{background:#dc3545}',
      '#rkb_panel .rkb_btn.abu{background:#6c757d}',
      '#rkb_panel .rkb_info{color:#6c757d;margin:4px 0}',
      '#rkb_panel .rkb_pb{margin:6px 0 4px}',
      '#rkb_panel .rkb_pb_t{height:10px;background:#e9ecef;border-radius:5px;overflow:hidden}',
      '#rkb_panel .rkb_pb_f{height:100%;width:0;background:#0d6efd;border-radius:5px;transition:width .4s ease}',
      '#rkb_panel .rkb_pb_s{display:flex;flex-wrap:wrap;justify-content:space-between;gap:2px 10px;font-size:12px;color:#6c757d;margin-top:3px}',
      '#rkb_panel .rkb_pb_s>span:last-child{white-space:nowrap;margin-left:auto}',
      '#rkb_panel .rkb_pb_s .ok{color:#198754;font-weight:600}',
      '#rkb_panel .rkb_err{color:#dc3545;margin:4px 0}',
      '#rkb_panel table{width:100%;border-collapse:collapse}',
      '#rkb_panel th,#rkb_panel td{border:1px solid #dde2e7;padding:6px 8px;vertical-align:top}',
      '#rkb_panel th{background:#f1f3f5;text-align:left;white-space:nowrap;border:1px solid #c4ccd4;border-bottom:2px solid #aab4bf}',
      '#rkb_panel th.n{text-align:right}',
      '#rkb_panel td.n{text-align:right}',
      '#rkb_panel .rkb_nil{white-space:nowrap}',
      '#rkb_panel .rkb_wrap{overflow-x:auto;max-width:100%}',
      '#rkb_panel .rkb_bd{display:inline-block;margin-left:6px;padding:1px 6px;border-radius:8px;font-size:11px;background:#e9ecef;color:#495057}',
      '#rkb_panel .rkb_bd.sehat{background:#d1e7dd;color:#0f5132}',
      '#rkb_panel .rkb_bd.perhatian{background:#fff3cd;color:#664d03}',
      '#rkb_panel .rkb_bd.buruk{background:#f8d7da;color:#842029}',
      '#rkb_panel .baik{color:#198754;font-weight:600}',
      '#rkb_panel .buruk{color:#dc3545;font-weight:600}',
      '#rkb_panel .netral{color:#495057}',
      '#rkb_panel .rkb_sub{display:block;color:#6c757d;font-size:11px;white-space:normal;max-width:300px;margin-left:auto}',
      '#rkb_panel td:first-child .rkb_sub{margin-left:0}',
      // tab periode: kolom tetap, dikelompokkan, status di kolom sendiri
      '#rkb_panel .rkb_pp table{table-layout:fixed}',
      '#rkb_panel .rkb_pp th{white-space:normal;vertical-align:bottom}',
      '#rkb_panel .rkb_pp th.n,#rkb_panel .rkb_pp th.rkb_cen{text-align:right}',
      '#rkb_panel .rkb_pp th.rkb_cen{text-align:center}',
      '#rkb_panel .rkb_pp td{vertical-align:middle;padding:5px 8px;font-variant-numeric:tabular-nums}',
      '#rkb_panel .rkb_pp td.rkb_nil{white-space:normal}',
      '#rkb_panel .rkb_pp td.rkb_st{text-align:center}',
      '#rkb_panel .rkb_pp td.rkb_st .rkb_bd{margin-left:0}',
      '#rkb_panel .rkb_pp .rkb_sub2{display:block;font-size:10px;color:#6c757d;margin-top:2px;white-space:normal;overflow-wrap:anywhere}',
      '#rkb_panel .rkb_pp tr.rkb_gr td{background:#eef3f8;color:#2c3e50;font-weight:600;font-size:12px;padding:4px 8px;letter-spacing:.2px}',
      '#rkb_panel .rkb_pp td.rkb_nm{font-weight:500;white-space:normal;overflow-wrap:anywhere;word-break:normal}',
      '#rkb_panel .rkb_pp td.rkb_nm .rkb_sub{margin-left:0;font-weight:400;max-width:none;white-space:normal}',
      '#rkb_panel .rkb_pp tbody tr:not(.rkb_gr):hover td{background:#f8fbff}',
      // tab outlet: tabel besar, judul & kolom outlet menempel
      '#rkb_panel .rkb_po .rkb_wrap{overflow:auto;max-height:70vh}',
      '#rkb_panel .rkb_po table{width:auto;min-width:100%;border-collapse:separate;border-spacing:0}',
      '#rkb_panel .rkb_po th,#rkb_panel .rkb_po td{border-width:0 1px 1px 0;border-color:#dde2e7;background:#fff}',
      '#rkb_panel .rkb_po th{position:sticky;top:0;z-index:2;background:#f8f9fa;text-align:right;cursor:pointer;white-space:normal;min-width:120px;border-top:1px solid #c4ccd4;border-color:#c4ccd4;border-bottom:2px solid #aab4bf}',
      '#rkb_panel .rkb_po th:first-child,#rkb_panel .rkb_po td:first-child{position:sticky;left:0;z-index:1;text-align:left;white-space:nowrap;min-width:170px;border-left:1px solid #c4ccd4}',
      '#rkb_panel .rkb_po th:first-child{z-index:3}',
      '#rkb_panel .rkb_kosong{color:#6c757d;font-style:italic;white-space:normal}',
      '#rkb_panel .rkb_ist{display:block;color:#6c757d;font-size:11px;font-weight:400}',
      '#rkb_panel .rkb_urut{display:none}',
      '#rkb_panel .rkb_po td.rkb_on{cursor:default}',
      '@media (max-width:900px){',
      '#rkb_panel .rkb_body{padding:0 8px 8px}',
      '#rkb_panel .rkb_head small{display:none}',
      '#rkb_panel .rkb_tab{flex:1;text-align:center;padding:8px 10px}',
      '#rkb_panel .rkb_row{flex-direction:column;align-items:stretch;gap:10px}',
      '#rkb_panel .rkb_set{flex-wrap:wrap}',
      '#rkb_panel .rkb_btn{width:100%;padding:9px 16px}',
      '#rkb_panel .rkb_dd_b{padding:8px 26px 8px 8px}',
      '#rkb_panel .rkb_dd_i{padding:8px 12px}',
      '#rkb_panel .rkb_ol{min-width:0;width:calc(100vw - 48px);max-width:340px}',
      '#rkb_panel .rkb_pb_s{font-size:11px}',
      '#rkb_panel .rkb_pp .rkb_wrap{overflow:visible}',
      '#rkb_panel .rkb_pp table,#rkb_panel .rkb_pp tbody,#rkb_panel .rkb_pp tr,#rkb_panel .rkb_pp td{display:block;width:auto}',
      '#rkb_panel .rkb_pp colgroup,#rkb_panel .rkb_pp thead{display:none}',
      '#rkb_panel .rkb_pp table{border:0}',
      '#rkb_panel .rkb_pp tr.rkb_gr{margin:12px 0 4px}',
      '#rkb_panel .rkb_pp tr.rkb_gr td{border:0;border-radius:4px;padding:6px 10px}',
      '#rkb_panel .rkb_pp tbody tr:not(.rkb_gr){border:1px solid #c4ccd4;border-radius:6px;margin:0 0 8px;padding:0;overflow:hidden;background:#fff}',
      '#rkb_panel .rkb_pp tbody tr:not(.rkb_gr) td{border:0;border-bottom:1px dashed #e3e7eb;padding:6px 10px;display:flex;justify-content:space-between;align-items:center;gap:12px;text-align:right}',
      '#rkb_panel .rkb_pp tbody tr:not(.rkb_gr) td:last-child{border-bottom:0}',
      '#rkb_panel .rkb_pp tbody tr:not(.rkb_gr) td:before{content:attr(data-label);color:#6c757d;font-size:11px;font-weight:400;text-align:left;flex:0 0 auto}',
      '#rkb_panel .rkb_pp tbody tr:not(.rkb_gr) td.rkb_nm{display:block;background:#f6f8fa;border-bottom:1px solid #dde2e7;text-align:left;font-weight:600}',
      '#rkb_panel .rkb_pp tbody tr:not(.rkb_gr) td.rkb_nm:before{content:none}',
      '#rkb_panel .rkb_pp tbody tr:not(.rkb_gr) td.rkb_st{text-align:right}',
      '#rkb_panel .rkb_pp .rkb_sub2{display:inline;margin:0 0 0 6px}',
      '#rkb_panel .rkb_pp tbody tr:not(.rkb_gr) td.rkb_st:empty{display:none}',
      '#rkb_panel .rkb_po .rkb_wrap{overflow:visible;max-height:none}',
      '#rkb_panel .rkb_urut{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:6px 0 10px}',
      '#rkb_panel .rkb_urut .rkb_btn{width:auto;padding:7px 12px}',
      '#rkb_panel .rkb_po table,#rkb_panel .rkb_po tbody,#rkb_panel .rkb_po tr,#rkb_panel .rkb_po td{display:block;width:auto;min-width:0}',
      '#rkb_panel .rkb_po thead{display:none}',
      '#rkb_panel .rkb_po tbody tr{border:1px solid #c4ccd4;border-radius:6px;margin:0 0 8px;overflow:hidden;background:#fff}',
      '#rkb_panel .rkb_po tbody tr td{position:static;border:0;border-bottom:1px dashed #e3e7eb;padding:6px 10px;font-size:12px;display:none;justify-content:space-between;align-items:center;gap:12px;text-align:right;white-space:normal;min-width:0}',
      '#rkb_panel .rkb_po tbody tr td:before{content:attr(data-label);color:#6c757d;font-size:11px;text-align:left;flex:0 0 auto}',
      '#rkb_panel .rkb_po tbody tr td.rkb_on{display:block;background:#f6f8fa;font-weight:600;font-size:13px;text-align:left;cursor:pointer;border-bottom:1px solid #dde2e7;position:relative;left:auto;min-width:0;white-space:normal;border-left:0;padding-right:28px}',
      '#rkb_panel .rkb_po tbody tr td.rkb_on:before{content:none}',
      '#rkb_panel .rkb_po tbody tr td.rkb_on:after{content:"\\25B8";position:absolute;right:10px;top:7px;color:#6c757d}',
      '#rkb_panel .rkb_po tbody tr.rkb_buka td.rkb_on:after{content:"\\25BE"}',
      '#rkb_panel .rkb_po tbody tr td.rkb_ring,#rkb_panel .rkb_po tbody tr td.rkb_kosong{display:flex}',
      '#rkb_panel .rkb_po tbody tr td.rkb_kosong{display:block;text-align:left}',
      '#rkb_panel .rkb_po tbody tr td.rkb_kosong:before{content:none}',
      '#rkb_panel .rkb_po tbody tr.rkb_buka td{display:flex}',
      '#rkb_panel .rkb_po tbody tr.rkb_buka td.rkb_on,#rkb_panel .rkb_po tbody tr.rkb_buka td.rkb_kosong{display:block}',
      '#rkb_panel .rkb_po tbody tr td:last-child{border-bottom:0}',
      '#rkb_panel .rkb_po tbody tr td .rkb_nil{margin-left:auto}',
      '}',
      '@media print{#rkb_panel{display:none}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  // dropdown ringan (tanpa <select>, karena select di ERZAP berat)
  function dropdown(opts, val, onChange) {
    var w = el('div', 'rkb_dd');
    var b = el('button', 'rkb_dd_b');
    b.type = 'button';
    var l = el('div', 'rkb_dd_l');
    var cur = String(val);
    function label() {
      var o = opts.filter(function (x) { return String(x[0]) === cur; })[0];
      b.textContent = o ? o[1] : '-';
    }
    opts.forEach(function (o) {
      var i = el('div', 'rkb_dd_i', o[1]);
      i.setAttribute('data-v', o[0]);
      i.addEventListener('click', function (ev) {
        ev.stopPropagation();
        cur = String(o[0]);
        [].forEach.call(l.children, function (c) { c.classList.toggle('aktif', c === i); });
        label();
        w.classList.remove('buka');
        if (onChange) onChange(cur);
      });
      if (String(o[0]) === cur) i.classList.add('aktif');
      l.appendChild(i);
    });
    b.addEventListener('click', function (ev) {
      ev.stopPropagation();
      var buka = !w.classList.contains('buka');
      tutupSemua();
      if (buka) w.classList.add('buka');
    });
    label();
    w.appendChild(b);
    w.appendChild(l);
    return { el: w, get: function () { return cur; } };
  }

  function tutupSemua() {
    [].forEach.call(document.querySelectorAll('#rkb_panel .rkb_dd.buka'), function (d) { d.classList.remove('buka'); });
  }
  document.addEventListener('click', tutupSemua);

  function formRasio() { return document.getElementById('pencarian_rasio_keuangan'); }

  function daftarTahun() {
    var s = formRasio() && formRasio().querySelector('[name="laporan_dari[year]"]');
    var ys = s ? [].map.call(s.options, function (o) { return o.value; }) : [];
    return ys.length ? ys : [String(new Date().getFullYear())];
  }

  function nilaiForm(nama, def) {
    var e = formRasio() && formRasio().querySelector('[name="' + nama + '"]');
    return e && e.value ? e.value : def;
  }

  function labelOutlet() {
    var b = [].map.call(document.querySelectorAll('.searching_multi_outlet .badge'), function (x) {
      return x.textContent.replace(/\s+/g, ' ').trim();
    }).filter(Boolean);
    return b.length ? b.join(', ') : 'Semua outlet';
  }

  function labelPeriode(p) {
    var a = +p.m1, z = +p.m2;
    return (a === z ? BLN[a - 1] : BLN[a - 1] + '–' + BLN[z - 1]) + ' ' + p.y;
  }

  function parseNilai(txt) {
    txt = String(txt || '').trim();
    var depan = txt.split(/\d/)[0];
    var neg = /-|\(/.test(depan);
    var n = parseFloat(txt.replace(/[^0-9.,]/g, '').replace(/,/g, ''));
    if (isNaN(n)) return { n: null, u: '' };
    if (neg) n = -n;
    var u = /^\s*-?\(?\s*Rp/i.test(txt) ? 'rp' : /x\s*$/i.test(txt) ? 'x' : /%\s*$/.test(txt) ? '%' : /hari\s*$/i.test(txt) ? 'hari' : '';
    return { n: n, u: u };
  }

  function badgeKelas(st) {
    return /sehat$/i.test(st) && !/kurang|tidak/i.test(st) ? 'sehat' : /perhatian|waspada/i.test(st) ? 'perhatian' : 'buruk';
  }

  // Ambil kartu rasio. outletId opsional: kosong = ikut outlet di form Pencarian.
  function ambil(p, signal, outletId) {
    var f = formRasio();
    if (!f) return Promise.reject(new Error('Form Pencarian tidak ditemukan'));
    var fd = new FormData(f, f.querySelector('[name=commit]'));
    if (outletId != null) fd.set('laporan[idoutlet_own]', outletId);
    fd.set('laporan_dari[year]', p.y);
    fd.set('laporan_dari[month]', p.m1);
    fd.set('laporan_sampai[month]', p.m2);
    return fetch(f.action, { method: 'POST', body: new URLSearchParams(fd), credentials: 'same-origin', signal: signal })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.text();
      })
      .then(function (t) {
        var doc = new DOMParser().parseFromString(t, 'text/html');
        var kartu = [];
        [].forEach.call(doc.querySelectorAll('.rk_kartu'), function (k) {
          var g = function (s) { var e = k.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; };
          var judul = g('.rk_kartu_judul');
          if (!judul) return;
          var all = k.textContent.replace(/\s+/g, ' ');
          var st = (all.match(/\b(Sehat|Perlu perhatian|Waspada|Bahaya|Kurang sehat|Tidak sehat)\b/) || [])[1] || '';
          var nilai = g('.rk_kartu_nilai');
          var v = parseNilai(nilai);
          var gr = k.closest('.rk_grid');
          var gp = gr && gr.previousElementSibling && /rk_kelompok/.test(gr.previousElementSibling.className) ? gr.previousElementSibling.textContent.replace(/\s+/g, ' ').trim() : '';
          if (gp === 'Lanjutan') gp = 'Lainnya';
          kartu.push({ judul: judul, istilah: g('.rk_kartu_istilah'), nilai: nilai, n: v.n, u: v.u, sub: g('.rk_kartu_sub'), status: st, grup: gp });
        });
        var pesan = '';
        if (!kartu.length) {
          var pe = doc.querySelector('.rk_peringatan, .rk_kesimpulan, .rk_teks');
          pesan = pe ? pe.textContent.replace(/\s+/g, ' ').trim() : 'laporan tidak dapat ditampilkan.';
        }
        return { kartu: kartu, pesan: pesan };
      });
  }

  function muatOutlet() {
    var w = document.querySelector('.wrapper_searching_outlet');
    var scope = (w && w.getAttribute('data-outlet-scope')) || '';
    var u = '/outlets/auto_complete_search_nama/new?' + new URLSearchParams({ term: '', max_row: 500, idgrup_outlet: '', scope: scope });
    return fetch(u, { credentials: 'same-origin', headers: { 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json' } })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (j) {
        return (j || []).map(function (o) {
          var aktif = !(String(o.is_active) === 'false' || String(o.is_active) === '0' || String(o.is_active) === 'f');
          return { id: String(o.id), nama: String(o.nama || o.id), aktif: aktif };
        }).sort(function (a, b) { return a.nama.localeCompare(b.nama, 'id'); });
      });
  }

  // ====================== TAB PERIODE ======================
  function ribuan(n) {
    return Math.round(Math.abs(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function fmtSelisih(d, u) {
    if (d == null) return '-';
    var tanda = d > 0 ? '+' : d < 0 ? '-' : '';
    var a = Math.abs(d);
    if (u === 'rp') return tanda + 'Rp ' + ribuan(a);
    if (u === 'x') return tanda + a.toFixed(2) + 'x';
    if (u === '%') return tanda + a.toFixed(1) + ' poin';
    if (u === 'hari') return tanda + Math.round(a) + ' hari';
    return tanda + a.toFixed(2);
  }

  function kelas(judul, d) {
    if (d == null || d === 0) return 'netral';
    if (NETRAL.indexOf(judul) >= 0) return 'netral';
    var bagusNaik = LEBIH_KECIL_BAGUS.indexOf(judul) < 0;
    return (d > 0) === bagusNaik ? 'baik' : 'buruk';
  }

  function selNilai(k, label) {
    var td = el('td', 'n rkb_nil');
    td.setAttribute('data-label', label);
    if (!k) { td.textContent = '-'; return td; }
    td.textContent = k.nilai;
    if (k.sub) td.title = k.sub;
    return td;
  }

  function selStatus(a, b) {
    var td = el('td', 'rkb_st');
    td.setAttribute('data-label', 'Status');
    var k = a || b;
    if (!k || !k.status) return td;
    td.appendChild(el('span', 'rkb_bd ' + badgeKelas(k.status), k.status));
    if (a && b && b.status && a.status !== b.status) {
      td.appendChild(el('span', 'rkb_sub2', 'sebelumnya: ' + b.status));
    }
    return td;
  }

  function tabelPeriode(A, B, pa, pb) {
    var peta = {};
    B.forEach(function (k) { peta[k.judul] = k; });
    var pakai = {};
    var daftar = [];
    A.forEach(function (a) { pakai[a.judul] = 1; daftar.push({ a: a, b: peta[a.judul] || null }); });
    B.forEach(function (b) { if (!pakai[b.judul]) daftar.push({ a: null, b: b }); });
    var urutGrup = [], isi = {};
    daftar.forEach(function (r) {
      var g = (r.a || r.b).grup || 'Lainnya';
      if (!isi[g]) { isi[g] = []; urutGrup.push(g); }
      isi[g].push(r);
    });

    var t = el('table');
    var cg = el('colgroup');
    ['22%', '17%', '17%', '20%', '10%', '14%'].forEach(function (w) {
      var c = el('col');
      c.style.width = w;
      cg.appendChild(c);
    });
    t.appendChild(cg);
    var thead = el('thead');
    var hr = el('tr');
    [['Rasio', ''], ['Sekarang', labelPeriode(pa)], ['Pembanding', labelPeriode(pb)], ['Selisih', ''], ['Perubahan', ''], ['Status', 'periode sekarang']].forEach(function (h, i) {
      var th = el('th', i === 0 ? '' : i === 5 ? 'rkb_cen' : 'n', h[0]);
      if (h[1]) th.appendChild(el('span', 'rkb_ist', h[1]));
      hr.appendChild(th);
    });
    thead.appendChild(hr);
    t.appendChild(thead);

    var tb = el('tbody');
    urutGrup.forEach(function (g) {
      var gr = el('tr', 'rkb_gr');
      var gtd = el('td', '', g);
      gtd.colSpan = 6;
      gr.appendChild(gtd);
      tb.appendChild(gr);
      isi[g].forEach(function (r) {
        var a = r.a, b = r.b;
        var judul = (a || b).judul;
        var tr = el('tr');
        var th = el('td', 'rkb_nm');
        th.appendChild(document.createTextNode(judul));
        var ist = (a || b).istilah;
        if (ist) th.appendChild(el('span', 'rkb_sub', ist));
        tr.appendChild(th);
        tr.appendChild(selNilai(a, 'Sekarang \u2022 ' + labelPeriode(pa)));
        tr.appendChild(selNilai(b, 'Pembanding \u2022 ' + labelPeriode(pb)));
        var d = null, pct = null, u = '';
        if (a && b && a.n != null && b.n != null) {
          d = a.n - b.n;
          u = a.u || b.u;
          if (u !== '%' && b.n !== 0) pct = d / Math.abs(b.n) * 100;
        }
        var kl = kelas(judul, d);
        var tdS = el('td', 'n rkb_nil ' + kl, fmtSelisih(d, u));
        tdS.setAttribute('data-label', 'Selisih');
        tr.appendChild(tdS);
        var panah = pct == null || pct === 0 ? '' : pct > 0 ? '\u25B2 ' : '\u25BC ';
        var tdP = el('td', 'n rkb_nil ' + (pct == null ? 'netral' : kl), pct == null ? '-' : panah + Math.abs(pct).toFixed(1) + '%');
        tdP.setAttribute('data-label', 'Perubahan');
        tr.appendChild(tdP);
        tr.appendChild(selStatus(a, b));
        tb.appendChild(tr);
      });
    });
    t.appendChild(tb);
    return t;
  }

  // Progress bar: tiap langkah = satu permintaan; bagian yang belum selesai merayap pelan agar terlihat bergerak
  function progres(wadah, langkah) {
    var box = el('div', 'rkb_pb'); var tr = el('div', 'rkb_pb_t'); var fl = el('div', 'rkb_pb_f'); tr.appendChild(fl);
    var st = el('div', 'rkb_pb_s'); var kiri = el('span'); var kanan = el('span'); st.appendChild(kiri); st.appendChild(kanan);
    box.appendChild(tr); box.appendChild(st); wadah.appendChild(box);
    var done = langkah.map(function () { return false; }); var t0 = Date.now(); var timer = null;
    function gambar() {
      var dt = (Date.now() - t0) / 1000; var n = langkah.length; var sum = 0;
      done.forEach(function (d) { sum += d ? 1 : 0.9 * (1 - Math.exp(-dt / 20)); });
      var pct = Math.min(99, Math.round(sum / n * 100)); var selesaiN = done.filter(Boolean).length;
      if (selesaiN === n) pct = 100;
      fl.style.width = pct + '%'; kanan.textContent = pct + '% \u2022 ' + Math.floor(dt) + ' dtk';
      kiri.textContent = '';
      langkah.forEach(function (l, i) {
        var sp = el('span', done[i] ? 'ok' : '', (done[i] ? '\u2713 ' : '\u2026 ') + l[0] + ' (' + l[1] + ')');
        if (i) kiri.appendChild(document.createTextNode('   ')); kiri.appendChild(sp);
      });
    }
    gambar(); timer = setInterval(gambar, 500);
    var api = {
      selesai: function (i) { done[i] = true; gambar(); },
      berhenti: function () { if (timer) { clearInterval(timer); timer = null; } },
      hapus: function () { if (box.parentNode) box.parentNode.removeChild(box); if (window.__rkbPb === api) window.__rkbPb = null; }
    };
    window.__rkbPb = api; return api;
  }
  function bangunPeriode(pane) {
    var ctl = null;
    var tahun = daftarTahun();
    var optTahun = tahun.map(function (y) { return [y, y]; });
    var optBulan = BULAN.map(function (n, i) { return [i + 1, n]; });
    var yNow = nilaiForm('laporan_dari[year]', tahun[tahun.length - 1]);
    var m1Now = nilaiForm('laporan_dari[month]', '1');
    var m2Now = nilaiForm('laporan_sampai[month]', '12');
    var yPrev = String(+yNow - 1);
    if (tahun.indexOf(yPrev) < 0) yPrev = yNow;

    var row = el('div', 'rkb_row');
    function grup(judul, y, m1, m2) {
      var g = el('div', 'rkb_grp');
      g.appendChild(el('b', '', judul));
      var s = el('div', 'rkb_set');
      var dy = dropdown(optTahun, y), d1 = dropdown(optBulan, m1), d2 = dropdown(optBulan, m2);
      s.appendChild(dy.el);
      s.appendChild(d1.el);
      s.appendChild(el('span', '', 's/d'));
      s.appendChild(d2.el);
      g.appendChild(s);
      row.appendChild(g);
      return { y: dy, m1: d1, m2: d2 };
    }
    var gA = grup('Periode Sekarang', yNow, m1Now, m2Now);
    var gB = grup('Periode Pembanding', yPrev, m1Now, m2Now);
    var btn = el('button', 'rkb_btn', 'Bandingkan');
    btn.type = 'button';
    row.appendChild(btn);
    var info = el('div', 'rkb_info', 'Outlet mengikuti kotak Pencarian di kanan (kosong = semua outlet).');
    var hasil = el('div');
    pane.appendChild(row);
    pane.appendChild(info);
    pane.appendChild(hasil);

    function ambilPeriode(g) {
      var a = +g.m1.get(), z = +g.m2.get();
      if (a > z) { var t = a; a = z; z = t; }
      return { y: g.y.get(), m1: String(a), m2: String(z) };
    }
    function selesai() {
      if (window.__rkbPb) { window.__rkbPb.berhenti(); window.__rkbPb.hapus(); }
      ctl = null;
      btn.textContent = 'Bandingkan';
      btn.classList.remove('batal');
    }

    btn.addEventListener('click', function () {
      if (ctl) { ctl.abort(); return; }
      var pa = ambilPeriode(gA), pb = ambilPeriode(gB);
      ctl = new AbortController();
      var mine = ctl;
      btn.textContent = 'Batal';
      btn.classList.add('batal');
      hasil.textContent = '';
      info.className = 'rkb_info';
      info.textContent = 'Mengambil data…';
      var pb_ = progres(hasil, [['Sekarang', labelPeriode(pa)], ['Pembanding', labelPeriode(pb)]]);
      var tahap = function (i) { return function (r) { pb_.selesai(i); return r; }; };
      Promise.all([ambil(pa, mine.signal).then(tahap(0)), ambil(pb, mine.signal).then(tahap(1))])
        .then(function (r) {
          pb_.berhenti(); pb_.hapus();
          var kosong = [[r[0], pa, 'Sekarang'], [r[1], pb, 'Pembanding']].filter(function (x) { return !x[0].kartu.length; });
          kosong.forEach(function (x) {
            hasil.appendChild(el('div', 'rkb_err', 'Periode ' + x[2] + ' (' + labelPeriode(x[1]) + ') tidak ada data: ' + (x[0].pesan || 'laporan tidak dapat ditampilkan.')));
          });
          if (kosong.length === 2) {
            info.className = 'rkb_err';
            info.textContent = 'Data rasio tidak ditemukan untuk kedua periode.';
            return;
          }
          info.textContent = 'Outlet: ' + labelOutlet() + ' • Selisih = Sekarang − Pembanding. Hijau = membaik, merah = memburuk.';
          if (!kosong.length) {
            var wrap = el('div', 'rkb_wrap');
            wrap.appendChild(tabelPeriode(r[0].kartu, r[1].kartu, pa, pb));
            hasil.appendChild(wrap);
          } else {
            info.textContent += ' Pilih periode lain yang ada datanya untuk membandingkan.';
          }
        })
        .catch(function (e) {
          info.className = 'rkb_err';
          info.textContent = e && e.name === 'AbortError' ? 'Dibatalkan.' : 'Gagal mengambil data: ' + (e && e.message || e);
        })
        .then(selesai);
    });
  }

  // ====================== TAB OUTLET ======================
  // Progress bar nyata untuk tab Outlet: n selesai dari total, dengan perkiraan sisa waktu
  function progresN(wadah, total) {
    var box = el('div', 'rkb_pb'); var tr = el('div', 'rkb_pb_t'); var fl = el('div', 'rkb_pb_f'); tr.appendChild(fl);
    var st = el('div', 'rkb_pb_s'); var kiri = el('span'); var kanan = el('span'); st.appendChild(kiri); st.appendChild(kanan);
    box.appendChild(tr); box.appendChild(st); wadah.appendChild(box); var t0 = Date.now();
    function set(n, nama) {
      var dt = (Date.now() - t0) / 1000; var pct = total ? Math.round(n / total * 100) : 0;
      fl.style.width = pct + '%'; kiri.textContent = n + ' / ' + total + ' outlet' + (nama ? ' \u2022 ' + nama : '');
      var sisa = n > 0 && n < total ? ' \u2022 sisa \u00B1' + Math.ceil(dt / n * (total - n)) + ' dtk' : '';
      kanan.textContent = pct + '% \u2022 ' + Math.floor(dt) + ' dtk' + sisa;
    }
    set(0); return { set: set, hapus: function () { if (box.parentNode) box.parentNode.removeChild(box); } };
  }
  function bangunTabelOutlet(hasil, urut, onUrut, buka) {
    buka = buka || {};
    var kolom = [], ada = {}, istilah = {};
    hasil.forEach(function (h) {
      h.kartu.forEach(function (k) {
        if (!ada[k.judul]) { ada[k.judul] = 1; kolom.push(k.judul); istilah[k.judul] = k.istilah; }
      });
    });
    var baris = hasil.slice();
    function nilaiUrut(h) {
      if (urut.kol === '#outlet') return h.outlet.nama.toLowerCase();
      var k = h.kartu.filter(function (x) { return x.judul === urut.kol; })[0];
      return k && k.n != null ? k.n : null;
    }
    if (urut.kol) {
      baris.sort(function (a, b) {
        var x = nilaiUrut(a), y = nilaiUrut(b);
        if (x == null && y == null) return 0;
        if (x == null) return 1;
        if (y == null) return -1;
        var c = typeof x === 'string' ? x.localeCompare(y, 'id') : x - y;
        return urut.arah === 'asc' ? c : -c;
      });
    }
    var t = el('table');
    var thead = el('thead');
    var hr = el('tr');
    function th(teks, kol, ist) {
      var h = el('th', '', teks);
      if (ist) h.appendChild(el('span', 'rkb_ist', ist));
      if (urut.kol === kol) h.appendChild(document.createTextNode(urut.arah === 'asc' ? ' ▲' : ' ▼'));
      h.addEventListener('click', function () { onUrut(kol); });
      hr.appendChild(h);
    }
    th('Outlet', '#outlet');
    kolom.forEach(function (j) { th(j, j, istilah[j]); });
    thead.appendChild(hr);
    t.appendChild(thead);
    var tb = el('tbody');
    baris.forEach(function (h) {
      var tr = el('tr');
      if (buka[h.outlet.id]) tr.classList.add('rkb_buka');
      var tdNama = el('td', 'rkb_on', h.outlet.nama + (h.outlet.aktif ? '' : ' (nonaktif)'));
      tdNama.addEventListener('click', function () { var b = tr.classList.toggle('rkb_buka'); buka[h.outlet.id] = b; });
      tr.appendChild(tdNama);
      if (!h.kartu.length) {
        var td = el('td', 'rkb_kosong', h.pesan);
        td.colSpan = Math.max(kolom.length, 1);
        tr.appendChild(td);
      } else {
        var peta = {};
        h.kartu.forEach(function (k) { peta[k.judul] = k; });
        kolom.forEach(function (j) {
          var td = el('td', 'n' + (RINGKAS.indexOf(j) >= 0 ? ' rkb_ring' : ''));
          td.setAttribute('data-label', j);
          var k = peta[j];
          if (!k) { td.textContent = '-'; tr.appendChild(td); return; }
          td.appendChild(el('span', 'rkb_nil', k.nilai));
          if (k.status) td.appendChild(el('span', 'rkb_bd ' + badgeKelas(k.status), k.status));
          if (k.sub) td.title = k.sub;
          tr.appendChild(td);
        });
      }
      tb.appendChild(tr);
    });
    t.appendChild(tb);
    return { tabel: t, baris: baris, kolom: kolom };
  }

  function tsv(baris, kolom) {
    var out = [['Outlet'].concat(kolom).join('\t')];
    baris.forEach(function (h) {
      var peta = {};
      h.kartu.forEach(function (k) { peta[k.judul] = k; });
      out.push([h.outlet.nama].concat(kolom.map(function (j) {
        var k = peta[j];
        return k ? (k.n != null ? k.n : k.nilai) : '';
      })).join('\t'));
    });
    return out.join('\n');
  }

  // dipanggil saat tab Outlet pertama kali dibuka
  function bangunOutlet(pane) {
    var ctl = null;
    var tahun = daftarTahun();
    var optTahun = tahun.map(function (y) { return [y, y]; });
    var optBulan = BULAN.map(function (n, i) { return [i + 1, n]; });

    var row = el('div', 'rkb_row');
    var gp = el('div', 'rkb_grp');
    gp.appendChild(el('b', '', 'Periode'));
    var sp = el('div', 'rkb_set');
    var dy = dropdown(optTahun, nilaiForm('laporan_dari[year]', tahun[tahun.length - 1]));
    var d1 = dropdown(optBulan, nilaiForm('laporan_dari[month]', '1'));
    var d2 = dropdown(optBulan, nilaiForm('laporan_sampai[month]', '12'));
    sp.appendChild(dy.el);
    sp.appendChild(d1.el);
    sp.appendChild(el('span', '', 's/d'));
    sp.appendChild(d2.el);
    gp.appendChild(sp);
    row.appendChild(gp);

    var go = el('div', 'rkb_grp');
    go.appendChild(el('b', '', 'Outlet'));
    var ow = el('div', 'rkb_dd');
    var ob = el('button', 'rkb_dd_b', 'Memuat outlet…');
    ob.type = 'button';
    var ol = el('div', 'rkb_dd_l rkb_ol');
    ol.addEventListener('click', function (ev) { ev.stopPropagation(); });
    ow.appendChild(ob);
    ow.appendChild(ol);
    go.appendChild(ow);
    row.appendChild(go);

    var outlets = [];
    var pilih = {};
    var cari = el('input');
    cari.type = 'text';
    cari.placeholder = 'Cari outlet…';
    var act = el('div', 'rkb_act');
    var aSemua = el('a', '', 'Pilih semua');
    var aNol = el('a', '', 'Kosongkan');
    act.appendChild(aSemua);
    act.appendChild(aNol);
    var daftar = el('div');
    ol.appendChild(cari);
    ol.appendChild(act);
    ol.appendChild(daftar);

    function labelTombol() {
      var n = outlets.filter(function (o) { return pilih[o.id]; }).length;
      ob.textContent = n === outlets.length ? 'Semua outlet (' + n + ')' : n + ' dari ' + outlets.length + ' outlet';
    }
    function cocok(o) {
      var q = cari.value.trim().toLowerCase();
      return !q || o.nama.toLowerCase().indexOf(q) >= 0;
    }
    function gambarDaftar() {
      daftar.textContent = '';
      outlets.forEach(function (o) {
        if (!cocok(o)) return;
        var lb = el('label');
        var cb = el('input');
        cb.type = 'checkbox';
        cb.checked = !!pilih[o.id];
        cb.addEventListener('change', function () { pilih[o.id] = cb.checked; labelTombol(); });
        lb.appendChild(cb);
        lb.appendChild(document.createTextNode(o.nama + (o.aktif ? '' : ' (nonaktif)')));
        daftar.appendChild(lb);
      });
    }
    cari.addEventListener('input', gambarDaftar);
    aSemua.addEventListener('click', function () { outlets.forEach(function (o) { if (cocok(o)) pilih[o.id] = true; }); gambarDaftar(); labelTombol(); });
    aNol.addEventListener('click', function () { outlets.forEach(function (o) { if (cocok(o)) pilih[o.id] = false; }); gambarDaftar(); labelTombol(); });
    ob.addEventListener('click', function (ev) {
      ev.stopPropagation();
      if (!outlets.length) return;
      var buka = !ow.classList.contains('buka');
      tutupSemua();
      if (buka) ow.classList.add('buka');
    });

    var btn = el('button', 'rkb_btn', 'Bandingkan');
    btn.type = 'button';
    row.appendChild(btn);
    var btnSalin = el('button', 'rkb_btn abu', 'Salin tabel');
    btnSalin.type = 'button';
    btnSalin.style.display = 'none';
    row.appendChild(btnSalin);

    var info = el('div', 'rkb_info', 'Pilih periode dan outlet, lalu klik Bandingkan. Klik judul kolom untuk mengurutkan.');
    var barBox = el('div');
    var bar = null;
    var hasilBox = el('div');
    pane.appendChild(row);
    pane.appendChild(info);
    pane.appendChild(barBox);
    pane.appendChild(hasilBox);

    muatOutlet()
      .then(function (list) {
        outlets = list;
        outlets.forEach(function (o) { pilih[o.id] = true; });
        labelTombol();
        gambarDaftar();
      })
      .catch(function (e) {
        ob.textContent = 'Gagal memuat outlet';
        info.className = 'rkb_err';
        info.textContent = 'Gagal memuat daftar outlet: ' + (e && e.message || e);
      });

    var hasil = [];
    var urut = { kol: '', arah: 'desc' };
    var terakhir = null;
    var periode = null;

    var bukaKartu = {};
    function gambar() {
      hasilBox.textContent = '';
      var r = bangunTabelOutlet(hasil, urut, function (kol) {
        if (urut.kol === kol) urut.arah = urut.arah === 'desc' ? 'asc' : 'desc';
        else { urut.kol = kol; urut.arah = kol === '#outlet' ? 'asc' : 'desc'; }
        gambar();
      }, bukaKartu);
      terakhir = r;
      // Bar urutkan khusus mobile (header tabel disembunyikan di tampilan kartu)
      var ub = el('div', 'rkb_urut');
      ub.appendChild(el('span', '', 'Urutkan'));
      var opsi = [['#outlet', 'Nama outlet']].concat(r.kolom.map(function (j) { return [j, j]; }));
      var ddU = dropdown(opsi, urut.kol || '#outlet', function (v) { urut.kol = v; urut.arah = v === '#outlet' ? 'asc' : 'desc'; gambar(); });
      ub.appendChild(ddU.el);
      var bArah = el('button', 'rkb_btn abu', urut.arah === 'asc' ? '\u25B2 Naik' : '\u25BC Turun'); bArah.type = 'button';
      bArah.addEventListener('click', function () { if (!urut.kol) urut.kol = '#outlet'; urut.arah = urut.arah === 'asc' ? 'desc' : 'asc'; gambar(); });
      ub.appendChild(bArah);
      var bBuka = el('button', 'rkb_btn abu', 'Buka semua'); bBuka.type = 'button';
      bBuka.addEventListener('click', function () { var semua = r.baris.some(function (h) { return !bukaKartu[h.outlet.id]; }); r.baris.forEach(function (h) { bukaKartu[h.outlet.id] = semua; }); gambar(); });
      ub.appendChild(bBuka);
      hasilBox.appendChild(ub);
      var wrap = el('div', 'rkb_wrap');
      wrap.appendChild(r.tabel);
      hasilBox.appendChild(wrap);
    }

    btnSalin.addEventListener('click', function () {
      if (!terakhir) return;
      var teks = tsv(terakhir.baris, terakhir.kolom);
      var oke = function () { btnSalin.textContent = 'Tersalin'; setTimeout(function () { btnSalin.textContent = 'Salin tabel'; }, 1500); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(teks).then(oke);
      else {
        var ta = document.createElement('textarea');
        ta.value = teks;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        oke();
      }
    });

    function selesai() {
      if (bar) { bar.hapus(); bar = null; }
      ctl = null;
      btn.textContent = 'Bandingkan';
      btn.classList.remove('batal');
    }

    btn.addEventListener('click', function () {
      if (ctl) { ctl.abort(); return; }
      var terpilih = outlets.filter(function (o) { return pilih[o.id]; });
      if (!terpilih.length) {
        info.className = 'rkb_err';
        info.textContent = 'Pilih minimal satu outlet.';
        return;
      }
      var a = +d1.get(), z = +d2.get();
      if (a > z) { var tt = a; a = z; z = tt; }
      periode = { y: dy.get(), m1: String(a), m2: String(z) };
      ctl = new AbortController();
      var mine = ctl;
      btn.textContent = 'Batal';
      btn.classList.add('batal');
      btnSalin.style.display = 'none';
      hasil = [];
      urut = { kol: '', arah: 'desc' };
      hasilBox.textContent = '';
      info.className = 'rkb_info';
      var selesaiN = 0, gagal = 0, idx = 0;
      info.textContent = 'Mengambil data 0/' + terpilih.length + '…';
      barBox.textContent = '';
      bar = progresN(barBox, terpilih.length);

      function pekerja() {
        if (mine.signal.aborted || idx >= terpilih.length) return Promise.resolve();
        var o = terpilih[idx++];
        return ambil(periode, mine.signal, o.id)
          .then(function (r) { hasil.push({ outlet: o, kartu: r.kartu, pesan: r.pesan }); })
          .catch(function (e) {
            if (e && e.name === 'AbortError') throw e;
            gagal++;
            hasil.push({ outlet: o, kartu: [], pesan: 'gagal diambil (' + (e && e.message || e) + ')' });
          })
          .then(function () {
            selesaiN++;
            info.textContent = 'Mengambil data ' + selesaiN + '/' + terpilih.length + '…';
            if (bar) bar.set(selesaiN, o.nama);
            if (selesaiN % 3 === 0 || selesaiN === terpilih.length) gambar();
            return pekerja();
          });
      }

      var ps = [];
      for (var i = 0; i < Math.min(PARALEL, terpilih.length); i++) ps.push(pekerja());
      Promise.all(ps)
        .then(function () {
          hasil.sort(function (x, y) { return x.outlet.nama.localeCompare(y.outlet.nama, 'id'); });
          var ok = hasil.filter(function (h) { return h.kartu.length; }).length;
          gambar();
          info.className = 'rkb_info';
          info.textContent = 'Periode ' + labelPeriode(periode) + ' • ' + ok + ' dari ' + terpilih.length + ' outlet ada datanya' + (gagal ? ', ' + gagal + ' gagal diambil' : '') + '. Klik judul kolom untuk mengurutkan.';
          if (hasil.length) btnSalin.style.display = '';
        })
        .catch(function (e) {
          if (hasil.length) { gambar(); btnSalin.style.display = ''; }
          var batal = e && e.name === 'AbortError';
          info.className = batal ? 'rkb_info' : 'rkb_err';
          info.textContent = batal ? 'Dibatalkan (' + hasil.length + ' outlet sudah terambil).' : 'Gagal mengambil data: ' + (e && e.message || e);
        })
        .then(selesai);
    });
  }

  // ====================== PANEL ======================
  function bangun(h1) {
    if (document.getElementById(PANEL_ID)) return;
    css();

    var panel = el('div', 'noprint');
    panel.id = PANEL_ID;

    var head = el('div', 'rkb_head');
    var jud = el('span', '', 'Banding Rasio');
    jud.appendChild(el('small', '', 'bandingkan antar periode atau antar outlet'));
    var kanan = el('span', 'rkb_kanan');
    kanan.appendChild(el('span', 'rkb_ver', 'v' + VERSI));
    var panah = el('span', '', '▸');
    kanan.appendChild(panah);
    head.appendChild(jud);
    head.appendChild(kanan);

    var body = el('div', 'rkb_body');
    body.style.display = 'none';

    var tabs = el('div', 'rkb_tabs');
    var tP = el('button', 'rkb_tab aktif', 'Periode');
    var tO = el('button', 'rkb_tab', 'Outlet');
    tP.type = 'button';
    tO.type = 'button';
    tabs.appendChild(tP);
    tabs.appendChild(tO);

    var paneP = el('div', 'rkb_pp');
    var paneO = el('div', 'rkb_po');
    paneO.style.display = 'none';
    body.appendChild(tabs);
    body.appendChild(paneP);
    body.appendChild(paneO);

    bangunPeriode(paneP);
    var outletDibangun = false;

    function pilihTab(o) {
      tP.classList.toggle('aktif', !o);
      tO.classList.toggle('aktif', o);
      paneP.style.display = o ? 'none' : '';
      paneO.style.display = o ? '' : 'none';
      tutupSemua();
      if (o && !outletDibangun) { outletDibangun = true; bangunOutlet(paneO); }
    }
    tP.addEventListener('click', function () { pilihTab(false); });
    tO.addEventListener('click', function () { pilihTab(true); });

    var terbuka = false;
    head.addEventListener('click', function () {
      terbuka = !terbuka;
      body.style.display = terbuka ? '' : 'none';
      panah.textContent = terbuka ? '▾' : '▸';
    });

    panel.appendChild(head);
    panel.appendChild(body);
    h1.parentNode.insertBefore(panel, h1.nextSibling);
  }

  function cariJudul() {
    var hs = document.querySelectorAll('h1');
    for (var i = 0; i < hs.length; i++) {
      if (/^\s*Rasio Keuangan\s*$/.test(hs[i].textContent)) return hs[i];
    }
    return null;
  }

  // ====================== HAK AKSES (JSON) ======================
  // public  = semua user. private = hanya role yang punya fitur itu ("*" = semua fitur).
  // Fitur private: rasioBanding (panel Banding Rasio). Hanya tampilan, bukan pengamanan (server tetap memeriksa).
  // Nama dicocokkan dengan #info_kasir sebagai potongan teks (tanpa membedakan huruf besar/kecil).
  var AKSES_JSON = `{
    "public": [],
    "private": ["rasioBanding"],
    "role": {
      "pusat": {
        "nama": ["SENTOT", "SURYO"],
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
      console.error('[rasiobanding.js] AKSES_JSON tidak valid -> akses ditutup:', err.message);
      return { pub: [], role: [] };
    }
  }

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

  var ditolak = false;
  function coba() {
    if (ditolak) return;
    var izin = bolehFitur('rasioBanding');
    if (izin === null) return;          // nama kasir belum terbaca: dicoba lagi
    if (izin === false) { ditolak = true; if (obs) obs.disconnect(); return; }
    var h1 = cariJudul();
    if (h1 && formRasio() && !document.getElementById(PANEL_ID)) bangun(h1);
  }

  var obs = null;
  coba();
  if (!ditolak) {
    obs = new MutationObserver(coba);
    obs.observe(document.body, { childList: true, subtree: true });
    // cadangan bila nama kasir terbaca tanpa ada perubahan DOM lain (maks. 30 detik)
    var cobaLagi = 0;
    var iv = setInterval(function () { coba(); if (ditolak || ++cobaLagi >= 60) clearInterval(iv); }, 500);
  }
})();
