// ==UserScript==
// @name         ERZAP Harga Jual per Jenis Pelanggan (Popup)
// @namespace    erzap.hargajualpelanggan
// @version      1.3.1
// @description  Tambah tanda panah di kolom Harga Jual daftar produk; klik untuk melihat popup Harga Jual per Jenis Pelanggan.
// @match        https://*.erzap.com/produks
// @match        https://*.erzap.com/produks?*
// @match        https://*.erzap.com/produks/index*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=erzap.com
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  var TABLE_ID = 'data_table_produk';
  var MARK = 'zpHjBtn';
  var MARK_IMG = 'zpImgBtn';
  var cache = {};     // id -> data
  var inflight = {};  // id -> Promise
  var popup = null;
  var activeBtn = null;

  // ---------- hak akses (JSON) ----------
  // public  = semua user. private = hanya role yang punya fitur itu ("*" = semua fitur).
  // Fitur private: hargaJenis (panah harga per jenis pelanggan), gambarProduk (ikon galeri gambar).
  // Nama dicocokkan dengan #info_kasir sebagai potongan teks (tanpa membedakan huruf besar/kecil).
  // JSON salah -> akses ditutup. Hanya tampilan, bukan pengamanan (server tetap memeriksa).
  var AKSES_JSON = `{
    "public": [],
    "private": ["hargaJenis", "gambarProduk"],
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
      console.error('[hargajualpelanggan.js] AKSES_JSON tidak valid -> akses ditutup:', err.message);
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

  // ---------- util ----------
  function rp(n) {
    if (n === null || n === undefined || isNaN(n)) return '-';
    return 'Rp ' + Math.round(n).toLocaleString('en-US');
  }
  function num(v) {
    var n = parseFloat(String(v == null ? '' : v).replace(/,/g, ''));
    return isNaN(n) ? null : n;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ---------- style ----------
  var css = document.createElement('style');
  css.textContent =
    '.zp-hj-btn{display:inline-block;margin-left:6px;padding:0 5px;line-height:16px;font-size:11px;' +
    'color:#fff;background:#369bd7;border-radius:3px;cursor:pointer;user-select:none;vertical-align:middle}' +
    '.zp-hj-btn:hover{background:#2a87bf}' +
    '#data_table_produk td.nama_produk{white-space:normal !important;overflow:visible !important;' +
    'text-overflow:clip !important;word-break:break-word;width:300px !important;min-width:300px !important;max-width:300px !important}' +
    'i.zp-hj-icon{cursor:pointer;padding:2px 4px;border-radius:3px}' +
    'i.zp-hj-icon:hover,i.zp-hj-icon.open{background:#ffe0b2}' +
    '.zp-hj-btn.open{background:#e65100}' +
    '#zp-hj-pop{position:fixed;z-index:99999;box-sizing:border-box;min-width:min(300px,calc(100vw - 16px));' +
    'max-width:min(420px,calc(100vw - 16px));background:#fff;color:#222;' +
    'border:1px solid #bbb;border-radius:6px;box-shadow:0 6px 24px rgba(0,0,0,.25);font-size:12px}' +
    '#zp-hj-pop .zp-h{display:flex;justify-content:space-between;gap:8px;padding:8px 10px;background:#369bd7;color:#fff;' +
    'border-radius:6px 6px 0 0;font-weight:600}' +
    '#zp-hj-pop .zp-h span.t{white-space:normal;word-break:break-word;line-height:1.3}' +
    '#zp-hj-pop .zp-x{cursor:pointer;font-weight:700;padding:0 4px}' +
    '#zp-hj-pop .zp-b{padding:8px 10px;max-height:calc(100vh - 130px);overflow-y:auto}' +
    '#zp-hj-pop table{width:100%;border-collapse:collapse;margin:4px 0}' +
    '#zp-hj-pop th,#zp-hj-pop td{padding:4px 6px;border-bottom:1px solid #eee;text-align:right}' +
    '#zp-hj-pop th:first-child,#zp-hj-pop td:first-child{text-align:left}' +
    '#zp-hj-pop th{background:#f5f5f5;font-weight:600}' +
    '#zp-hj-pop .zp-sub{color:#666;margin:6px 0 2px;font-weight:600}' +
    '#zp-hj-pop .zp-info{color:#555;padding:2px 0}' +
    '#zp-hj-pop .zp-err{color:#c62828}' +
    'i.zp-img-icon{cursor:pointer;color:#369bd7;margin-right:6px;padding:2px 3px;border-radius:3px}' +
    'i.zp-img-icon:hover,i.zp-img-icon.open{background:#d9edf7}' +
    '#zp-hj-pop .zp-view{display:flex;align-items:center;justify-content:center;gap:6px}' +
    '#zp-hj-pop .zp-main{display:block;width:min(300px,calc(100vw - 120px));height:auto;aspect-ratio:1/1;object-fit:contain;border:1px solid #ddd;' +
    'border-radius:4px;background:#fafafa}' +
    '#zp-hj-pop .zp-nav{flex:0 0 28px;height:56px;line-height:52px;text-align:center;font-size:30px;color:#369bd7;' +
    'cursor:pointer;user-select:none;border-radius:4px}' +
    '#zp-hj-pop .zp-nav:hover{background:#d9edf7}' +
    '#zp-hj-pop .zp-cap{font-size:11px;color:#555;word-break:break-all;text-align:center;margin-top:6px}' +
    '#zp-hj-pop .zp-meta{text-align:center;margin-top:2px;color:#333;font-weight:600}' +
    '#zp-hj-pop .zp-cover{color:#2e7d32;font-weight:600}' +
    '#zp-hj-pop .zp-view{touch-action:pan-y}' +
    // layar kecil / sentuh: sasaran tekan lebih besar, tabel lebih rapat
    '@media (max-width:600px),(pointer:coarse){' +
    'i.zp-img-icon{font-size:18px;padding:6px 8px;margin-right:4px}' +
    'i.zp-hj-icon{font-size:16px;padding:6px 8px}' +
    '.zp-hj-btn{padding:4px 9px;line-height:18px;font-size:13px}' +
    '#zp-hj-pop{font-size:13px}' +
    '#zp-hj-pop .zp-x{font-size:18px;padding:4px 10px}' +
    '#zp-hj-pop .zp-nav{flex:0 0 32px;height:72px;line-height:68px}' +
    '#zp-hj-pop th,#zp-hj-pop td{padding:6px 4px}' +
    '}';
  var cssTerpasang = false;

  // ---------- ambil data ----------
  function parseProduk(html) {
    var doc = new DOMParser().parseFromString(html, 'text/html');
    var val = function (n) {
      var el = doc.querySelector('[name="' + n + '"]');
      return el ? num(el.value) : null;
    };
    var nameEl = doc.querySelector('[name="produk[nama]"]');
    var jenis = [];
    doc.querySelectorAll('input[name^="harga_jual_pelanggan"][name$="[harga_jual]"]').forEach(function (inp) {
      var base = inp.name.replace(/\[harga_jual\]$/, '');
      var dis = doc.querySelector('[name="' + base + '[diskon]"]');
      var tr = inp.closest('tr');
      if (!tr || !tr.cells.length) return;
      var label = tr.cells[0].textContent.replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim();
      if (!label) return;
      jenis.push({ nama: label, diskon: dis ? num(dis.value) : null, harga: num(inp.value) });
    });
    var gambar = [];
    doc.querySelectorAll('img.card-img-top.object-fit-cover').forEach(function (im) {
      var card = im.closest('.card');
      var t = card && card.querySelector('.card-title');
      var cv = card && card.querySelector('input.thumbnail_cover');
      gambar.push({
        src: im.getAttribute('src'),
        nama: t ? t.textContent.trim() : '',
        cover: !!(cv && cv.checked)
      });
    });
    return {
      gambar: gambar,
      nama: nameEl ? nameEl.value : '',
      normal: val('produk[harga_jual]'),
      minimum: val('produk[harga_jual_minimum]'),
      outlet: val('produk[harga_jual_outlet]'),
      jenis: jenis
    };
  }

  function loadProduk(id) {
    if (cache[id]) return Promise.resolve(cache[id]);
    if (inflight[id]) return inflight[id];
    inflight[id] = fetch('/produks/' + encodeURIComponent(id), { credentials: 'include' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.text();
      })
      .then(function (t) {
        var d = parseProduk(t);
        cache[id] = d;
        delete inflight[id];
        return d;
      })
      .catch(function (e) {
        delete inflight[id];
        throw e;
      });
    return inflight[id];
  }

  // ---------- popup ----------
  function closePopup() {
    if (popup) { popup.remove(); popup = null; }
    if (activeBtn) {
      activeBtn.classList.remove('open');
      if (activeBtn.tagName === 'SPAN') activeBtn.textContent = '▾';
      activeBtn = null;
    }
  }

  function place(btn) {
    if (!popup) return;
    var r = btn.getBoundingClientRect();
    var pw = popup.offsetWidth, ph = popup.offsetHeight;
    var left = Math.min(Math.max(8, r.left), window.innerWidth - pw - 8);
    var top = r.bottom + 4;
    if (top + ph > window.innerHeight - 8) top = Math.max(8, r.top - ph - 4);
    popup.style.left = left + 'px';
    popup.style.top = top + 'px';
  }

  function render(d, fallbackName) {
    var h = '<div class="zp-info">Harga Jual: <b>' + rp(d.normal) + '</b>';
    if (d.minimum) h += ' &nbsp;|&nbsp; Min: <b>' + rp(d.minimum) + '</b>';
    if (d.outlet) h += ' &nbsp;|&nbsp; Outlet: <b>' + rp(d.outlet) + '</b>';
    h += '</div>';
    h += '<div class="zp-sub">Harga Jual per Jenis Pelanggan</div>';
    if (!d.jenis.length) {
      h += '<div class="zp-info">Tidak ada data jenis pelanggan.</div>';
    } else {
      h += '<table><thead><tr><th>Jenis</th><th>Diskon</th><th>Harga Jual</th></tr></thead><tbody>';
      d.jenis.forEach(function (j) {
        h += '<tr><td>' + esc(j.nama) + '</td><td>' + (j.diskon ? rp(j.diskon) : '-') +
          '</td><td><b>' + rp(j.harga) + '</b></td></tr>';
      });
      h += '</tbody></table>';
    }
    return h;
  }

  function renderGambar(d) {
    if (!d.gambar || !d.gambar.length) return '<div class="zp-info">Belum ada gambar.</div>';
    var multi = d.gambar.length > 1;
    return '<div class="zp-view">' +
      '<div class="zp-nav zp-prev" title="Sebelumnya"' + (multi ? '' : ' style="visibility:hidden"') + '>‹</div>' +
      '<a class="zp-lnk" target="_blank" rel="noopener" title="Buka ukuran penuh"><img class="zp-main" alt=""></a>' +
      '<div class="zp-nav zp-next" title="Berikutnya"' + (multi ? '' : ' style="visibility:hidden"') + '>›</div>' +
      '</div><div class="zp-cap"></div>' +
      '<div class="zp-meta"><span class="zp-cnt"></span> <span class="zp-cover zp-cov">Sampul</span></div>';
  }

  // satu gambar per tampilan: tombol panah, scroll mouse, atau tombol keyboard kiri/kanan
  function bindGambar(root, d, onChange) {
    var n = d.gambar ? d.gambar.length : 0;
    if (!n) return;
    var i = 0, lastWheel = 0;
    var img = root.querySelector('.zp-main');
    var link = root.querySelector('.zp-lnk');
    var cap = root.querySelector('.zp-cap');
    var cnt = root.querySelector('.zp-cnt');
    var cov = root.querySelector('.zp-cov');
    function show(k) {
      i = ((k % n) + n) % n;
      var g = d.gambar[i];
      img.src = g.src;
      link.href = /^(https?:\/\/|\/(?!\/))/i.test(g.src || '') ? g.src : '#';
      cap.textContent = g.nama;
      cnt.textContent = (i + 1) + ' / ' + n;
      cov.style.display = g.cover ? '' : 'none';
    }
    img.addEventListener('load', onChange);
    root.querySelector('.zp-prev').addEventListener('click', function () { show(i - 1); });
    root.querySelector('.zp-next').addEventListener('click', function () { show(i + 1); });
    if (n > 1) {
      // geser jari kiri/kanan untuk ganti gambar
      var tx = 0, ty = 0;
      var view = root.querySelector('.zp-view');
      view.addEventListener('touchstart', function (e) {
        tx = e.touches[0].clientX; ty = e.touches[0].clientY;
      }, { passive: true });
      view.addEventListener('touchend', function (e) {
        var t = e.changedTouches[0];
        var dx = t.clientX - tx, dy = t.clientY - ty;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) show(i + (dx < 0 ? 1 : -1));
      }, { passive: true });
      root.querySelector('.zp-view').addEventListener('wheel', function (e) {
        e.preventDefault();
        var now = Date.now();
        // satu putaran scroll / flick trackpad = satu gambar (jeda supaya tidak meloncat)
        if (now - lastWheel < 450) return;
        lastWheel = now;
        show(i + (e.deltaY > 0 || e.deltaX > 0 ? 1 : -1));
      }, { passive: false });
      var onKey = function (e) {
        if (!popup || !popup.contains(root)) { document.removeEventListener('keydown', onKey); return; }
        if (e.key === 'ArrowRight') { show(i + 1); e.preventDefault(); }
        else if (e.key === 'ArrowLeft') { show(i - 1); e.preventDefault(); }
      };
      document.addEventListener('keydown', onKey);
    }
    show(0);
  }

  function openPopup(btn, id, nama, mode) {
    closePopup();
    activeBtn = btn;
    btn.classList.add('open');
    if (btn.tagName === 'SPAN') btn.textContent = '▴';
    popup =document.createElement('div');
    popup.id = 'zp-hj-pop';
    popup.innerHTML =
      '<div class="zp-h"><span class="t">' + esc(nama || ('Produk ' + id)) + '</span><span class="zp-x" title="Tutup">✕</span></div>' +
      '<div class="zp-b">Memuat...</div>';
    document.body.appendChild(popup);
    popup.querySelector('.zp-x').addEventListener('click', closePopup);
    place(btn);

    var myPopup = popup;
    loadProduk(id).then(function (d) {
      if (popup !== myPopup) return;
      myPopup.querySelector('.zp-b').innerHTML = mode === 'img' ? renderGambar(d) : render(d, nama);
      if (d.nama) myPopup.querySelector('.t').textContent = d.nama;
      place(btn);
      if (mode === 'img') bindGambar(myPopup, d, function () { place(btn); });
    }).catch(function (e) {
      if (popup !== myPopup) return;
      myPopup.querySelector('.zp-b').innerHTML = '<span class="zp-err">Gagal memuat: ' + esc(e.message) + '</span>';
      place(btn);
    });
  }

  // ---------- tombol di tabel ----------
  function hargaColIndex(table) {
    var ths = table.querySelectorAll('thead th');
    for (var i = 0; i < ths.length; i++) {
      if (/^harga jual$/i.test(ths[i].textContent.trim())) return i;
    }
    return -1;
  }

  function decorate() {
    var table = document.getElementById(TABLE_ID);
    if (!table || !table.tBodies[0]) return;
    var okHarga = bolehFitur('hargaJenis') === true;
    var okGambar = bolehFitur('gambarProduk') === true;
    if (!okHarga && !okGambar) return;   // ditolak, atau nama kasir belum terbaca (dicoba lagi)
    if (!cssTerpasang) { document.head.appendChild(css); cssTerpasang = true; }
    var idx = hargaColIndex(table);
    if (idx < 0) return;
    Array.prototype.forEach.call(table.tBodies[0].rows, function (tr) {
      var cell = tr.cells[idx];
      var idEl = tr.querySelector('span.produk');
      if (!idEl) return;
      var id = idEl.textContent.trim();
      if (!/^\d+$/.test(id)) return;
      // ikon gambar di kiri nama produk
      var namaTd = tr.querySelector('td.nama_produk');
      if (okGambar && namaTd && !namaTd.querySelector('.' + MARK_IMG)) {
        var gi = document.createElement('i');
        gi.className = 'fa fa-picture-o zp-img-icon ' + MARK_IMG;
        gi.title = 'Lihat gambar produk';
        gi.dataset.id = id;
        namaTd.insertBefore(gi, namaTd.firstChild);
      }
      if (!okHarga || !cell || cell.querySelector('.' + MARK)) return;
      // pakai panah bawaan di samping harga "Min" kalau ada
      var icon = cell.querySelector('i.fa-angle-double-down');
      if (icon) {
        icon.classList.add(MARK, 'zp-hj-icon');
        icon.dataset.id = id;
        icon.title = 'Lihat harga jual per jenis pelanggan';
        return;
      }
      var b = document.createElement('span');
      b.className = 'zp-hj-btn ' + MARK;
      b.title = 'Lihat harga jual per jenis pelanggan';
      b.textContent = '▾';
      b.dataset.id = id;
      // sisipkan setelah teks harga utama (sebelum <br>)
      var br = cell.querySelector('br');
      if (br) cell.insertBefore(b, br); else cell.appendChild(b);
    });
  }

  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('.' + MARK + ',.' + MARK_IMG);
    if (btn) {
      e.preventDefault();
      e.stopPropagation();
      if (activeBtn === btn) { closePopup(); return; }
      var tr = btn.closest('tr');
      var namaEl = tr && tr.querySelector('td.nama_produk');
      var nama = namaEl ? (namaEl.getAttribute('title') || namaEl.textContent).trim() : '';
      openPopup(btn, btn.dataset.id, nama, btn.classList.contains(MARK_IMG) ? 'img' : 'harga');
      return;
    }
    if (popup && !popup.contains(e.target)) closePopup();
  }, true);

  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePopup(); });
  // layar sentuh: popup tetap terbuka saat halaman digeser (posisi disesuaikan);
  // desktop: popup ditutup saat scroll/resize
  var coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  window.addEventListener('resize', function () {
    if (coarse && activeBtn) place(activeBtn); else closePopup();
  });
  window.addEventListener('scroll', function (e) {
    // scroll di dalam popup (daftar gambar panjang) tidak menutup popup
    if (popup && e.target && popup.contains(e.target)) return;
    if (coarse && activeBtn) { place(activeBtn); return; }
    closePopup();
  }, true);

  // tabel DataTables digambar ulang saat paging/filter -> pasang ulang tombol
  var timer = null;
  new MutationObserver(function () {
    clearTimeout(timer);
    timer = setTimeout(decorate, 150);
  }).observe(document.body, { childList: true, subtree: true });

  decorate();
  // cadangan bila nama kasir (#info_kasir) terbaca belakangan (maks. 30 detik)
  var cobaLagi = 0;
  var iv = setInterval(function () { decorate(); if (++cobaLagi >= 60) clearInterval(iv); }, 500);
})();
