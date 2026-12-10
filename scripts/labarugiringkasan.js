// ==UserScript==
// @name         ERZAP - Laba Rugi Ringkasan (Lipat, Persen, Pajak, Flow)
// @namespace    partdistro.erzap
// @version      1.5.1
// @description  Di Laporan Laba Rugi: kartu Ringkasan bisa dilipat (seperti HPP), persentase terhadap Penjualan di bawah angka, persen per cabang di semua kartu (nilai cabang / total penjualan, jumlahnya sama dengan persen di judul kartu), kartu PAJAK (PPh) (Sebelum - Setelah Pajak) di paling bawah, dan nominal di tabel Rincian berwarna hijau (berkurung = merah), dan 2 tab di Beranda: Ringkasan dan Flow (diagram Sankey Penjualan sampai Laba Bersih).
// @match        https://*.erzap.com/laporans/laporan_laba_rugi*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=erzap.com
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  var TAX_COLOR = '#e0a800';

  function num(s) {
    var n = parseFloat(String(s).replace(/[^0-9.]/g, '')) || 0;
    if (!n) return 0;
    return /[(\-]/.test(s) ? -n : n;
  }

  function fmt(n) {
    var t = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return n < 0 ? '(Rp ' + t + ')' : 'Rp ' + t;
  }

  function fmtPct(n) {
    return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';
  }

  function titleOf(card) {
    var s = card.querySelector(':scope > summary');
    return s && s.firstElementChild ? s.firstElementChild.textContent.trim() : '';
  }

  // 1) kartu div.bcard -> details.bcard (sama seperti HARGA POKOK PENJUALAN)
  function foldCards(wrap) {
    var ref = wrap.querySelector(':scope > details.bcard');
    var sumCls = ref ? ref.querySelector('summary').className : 'bhead bsumm';
    var refCls = ref ? ref.className : 'bcard';
    Array.prototype.slice.call(wrap.querySelectorAll(':scope > div.bcard')).forEach(function (card) {
      var head = card.querySelector(':scope > .bhead');
      if (!head) return;
      var det = document.createElement('details');
      det.className = refCls;
      det.setAttribute('style', card.getAttribute('style') || '');
      var sum = document.createElement('summary');
      sum.className = sumCls;
      while (head.firstChild) sum.appendChild(head.firstChild);
      det.appendChild(sum);
      Array.prototype.slice.call(card.children).forEach(function (c) {
        if (c !== head) det.appendChild(c);
      });
      card.replaceWith(det);
      det.open = false;
    });
  }

  // 2) kartu "PAJAK (PPh)" = Sebelum Pajak - Setelah Pajak (total dan per outlet)
  function addTax(wrap) {
    if (wrap.querySelector(':scope > .bpajak')) return;
    var cards = Array.prototype.slice.call(wrap.querySelectorAll(':scope > details.bcard'));
    var pre = null, post = null;
    cards.forEach(function (c) {
      var t = titleOf(c);
      if (/Sebelum Pajak/i.test(t)) pre = c;
      else if (/Setelah Pajak/i.test(t)) post = c;
    });
    if (!pre || !post) return;

    var tax = post.cloneNode(true);
    tax.classList.add('bpajak');
    tax.open = false;
    var bd = tax.querySelector(':scope > .bdetails');
    if (bd) bd.remove();

    var preMap = {};
    Array.prototype.forEach.call(pre.querySelectorAll(':scope > .brow'), function (r) {
      preMap[r.querySelector('.bname').textContent.trim()] = num(r.querySelector('.bval').textContent);
    });
    var postMap = {};
    Array.prototype.forEach.call(post.querySelectorAll(':scope > .brow'), function (r) {
      postMap[r.querySelector('.bname').textContent.trim()] = num(r.querySelector('.bval').textContent);
    });

    var rows = Array.prototype.slice.call(tax.querySelectorAll(':scope > .brow'));
    var diffs = rows.map(function (r) {
      var k = r.querySelector('.bname').textContent.trim();
      return (preMap[k] || 0) - (postMap[k] || 0);
    });
    var mx = 1;
    diffs.forEach(function (d) { if (Math.abs(d) > mx) mx = Math.abs(d); });
    rows.forEach(function (r, i) {
      var d = diffs[i];
      r.querySelector('.bval').textContent = Math.abs(d) < 0.005 ? 'Rp 0.00' : fmt(d);
      var f = r.querySelector('.bfill');
      if (f) {
        f.style.width = (Math.abs(d) / mx * 100) + '%';
        f.style.background = TAX_COLOR;
      }
    });

    var total = num(pre.querySelector(':scope > summary .btotal').textContent) -
                num(post.querySelector(':scope > summary .btotal').textContent);
    var ts = tax.querySelector(':scope > summary');
    ts.firstElementChild.textContent = 'PAJAK (PPh)';
    var tt = ts.querySelector('.btotal');
    tt.textContent = fmt(total);
    tt.classList.remove('neg');
    wrap.appendChild(tax);
  }

  // 3) persentase terhadap PENJUALAN di bawah angka total
  function addPercent(wrap) {
    var cards = Array.prototype.slice.call(wrap.querySelectorAll(':scope > details.bcard'));
    var base = 0;
    cards.forEach(function (c) {
      if (/^PENJUALAN$/i.test(titleOf(c))) {
        base = num(c.querySelector(':scope > summary .btotal').textContent);
      }
    });
    if (!base) return;
    cards.forEach(function (c) {
      var s = c.querySelector(':scope > summary');
      var t = s.querySelector('.btotal');
      if (!t || s.querySelector('.bpct')) return;
      var pct = document.createElement('span');
      pct.className = 'bpct';
      pct.textContent = fmtPct(num(t.textContent) / base * 100);
      pct.style.cssText = 'display:block;text-align:right;font-size:11px;font-weight:bold;color:#777;';
      var box = document.createElement('span');
      box.className = 'bpct-box';
      box.style.cssText = 'display:inline-flex;flex-direction:column;align-items:flex-end;line-height:1.3;margin-left:auto;';
      t.before(box);
      box.appendChild(t);
      box.appendChild(pct);
      s.style.alignItems = 'center';
    });
  }

  // Gaya kolom persen per cabang lewat CSS (bukan inline) supaya layar kecil tetap rapi.
  // Desktop: 4 kolom (nama, bar, nominal, persen); jarak nominal ke persen = 2 spasi (2ch), gap grid 10px.
  // HP (<=640px): ikut tata letak 2 kolom auditlaporan.js; persen tampil di bawah nominal.
  function ensureStyle() {
    if (document.getElementById('lr-ringkasan-style')) return;
    var st = document.createElement('style');
    st.id = 'lr-ringkasan-style';
    st.textContent =
      '.brow.lr-cols{grid-template-columns:minmax(120px,220px) minmax(0,1fr) 150px 6ch;}' +
      '.brow.lr-cols .bval{padding-right:calc(2ch - 10px);}' +
      '@media (max-width:640px){' +
        '.brow.lr-cols{grid-template-columns:minmax(0,1fr) minmax(0,1fr);}' +
        '.brow.lr-cols .bval{padding-right:0;}' +
        '.brow.lr-cols .bpct-row{grid-column:2;}' +
      '}';
    document.head.appendChild(st);
  }

  // 4) persen per cabang di tiap kartu = nilai cabang / TOTAL penjualan semua cabang.
  //    Jumlah persen semua cabang = persen di judul kartu (mis. HPP -76.97% dipecah per cabang).
  function addBranchPercent(wrap) {
    ensureStyle();
    var cards = Array.prototype.slice.call(wrap.querySelectorAll(':scope > details.bcard'));
    var base = 0;
    cards.forEach(function (c) {
      if (/^PENJUALAN$/i.test(titleOf(c))) base = num(c.querySelector(':scope > summary .btotal').textContent);
    });
    if (!base) return;
    cards.forEach(function (card) {
      Array.prototype.forEach.call(card.querySelectorAll(':scope > .brow'), function (r) {
        if (r.querySelector(':scope > .bpct-row')) return;
        var v = r.querySelector('.bval');
        if (!v) return;
        var p = num(v.textContent) / base * 100;
        if (Math.abs(p) < 0.005) p = 0;
        var d = document.createElement('div');
        d.className = 'bpct-row';
        d.textContent = fmtPct(p);
        d.style.cssText = 'text-align:right;font-weight:bold;color:#777;font-family:inherit;white-space:nowrap;';
        r.classList.add('lr-cols');
        r.appendChild(d);
      });
    });
  }

  // 5) tabel Rincian: nominal hijau, nominal berkurung (negatif) merah
  function colorDetails(wrap) {
    Array.prototype.forEach.call(wrap.querySelectorAll('table.bdet td.n'), function (td) {
      var t = td.textContent.trim();
      if (!/\d/.test(t) || !/Rp/.test(t)) return;
      var neg = /^\(/.test(t) || /^-/.test(t) || /\(Rp/.test(t);
      td.style.color = neg ? '#c0392b' : '#1e8449';
    });
  }

  // 6) Dua tab di Beranda: "Ringkasan" (kartu) dan "Flow" (diagram Sankey Penjualan -> Laba Bersih).
  function cardTotal(wrap, re) {
    var found = null;
    Array.prototype.forEach.call(wrap.querySelectorAll(':scope > details.bcard'), function (c) {
      if (re.test(titleOf(c))) found = c;
    });
    if (!found) return null;
    var t = found.querySelector(':scope > summary .btotal');
    return t ? num(t.textContent) : null;
  }

  function sankeySvg(d) {
    var W = 1100, H = 460, NW = 14, PADX = 14, PADY = 16, GAP = 30, LABW = 250;
    var nodes = [], byId = {}, links = [];
    function N(id, col, label, signed, base, color) {
      var n = { id: id, col: col, label: label, signed: signed, base: Math.max(0, base), color: color, inS: 0, outS: 0, h: 0, y: 0, x: 0 };
      nodes.push(n); byId[id] = n; return n;
    }
    function L(a, b, v, color) {
      v = Math.max(0, v);
      if (v <= 0.005) return;
      links.push({ a: byId[a], b: byId[b], v: v, color: color || byId[b].color });
    }
    var other = d.lsp - d.lo;
    N('S', 0, 'Penjualan', d.sales, d.sales, '#1d5f8a');
    N('H', 1, 'Harga Pokok Penjualan', -d.hpp, d.hpp, '#e53935');
    N('LK', 1, 'Laba Kotor Penjualan', d.lk, d.lk, '#2e9e5b');
    N('B', 2, 'Beban', d.beban, d.beban, '#e67e22');
    N('LO', 2, 'Laba/Rugi Operasional', d.lo, d.lo, '#2e9e5b');
    if (Math.abs(other) >= 0.005) N('O', 3, other >= 0 ? 'Pendapatan Lain-lain' : 'Beban Lain-lain', other, Math.abs(other), '#7f8c8d');
    N('LSP', 3, 'Laba/Rugi Sebelum Pajak', d.lsp, d.lsp, '#2e9e5b');
    N('T', 4, 'Pajak', d.tax, d.tax, '#e0a800');
    N('LB', 4, 'Laba/Rugi Setelah Pajak', d.lb, d.lb, '#1e8449');
    L('S', 'H', d.hpp); L('S', 'LK', d.lk);
    L('LK', 'B', d.beban); L('LK', 'LO', d.lo);
    if (byId.O) {
      if (other >= 0) { L('LO', 'LSP', d.lo); L('O', 'LSP', other, '#7f8c8d'); }
      else { L('LO', 'O', -other, '#7f8c8d'); L('LO', 'LSP', d.lo + other); }
    } else {
      L('LO', 'LSP', d.lo);
    }
    L('LSP', 'T', d.tax); L('LSP', 'LB', d.lb);

    links.forEach(function (l) { l.a.outS += l.v; l.b.inS += l.v; });
    nodes.forEach(function (n) { n.size = Math.max(n.base, n.inS, n.outS); });

    var cols = [[], [], [], [], []];
    nodes.forEach(function (n) { cols[n.col].push(n); });
    var scale = Infinity;
    cols.forEach(function (c) {
      var sum = 0; c.forEach(function (n) { sum += n.size; });
      if (sum > 0) scale = Math.min(scale, (H - 2 * PADY - (c.length - 1) * GAP) / sum);
    });
    if (!isFinite(scale) || scale <= 0) return '';
    var stepX = (W - 2 * PADX - NW - LABW) / 4;
    cols.forEach(function (c, ci) {
      var total = 0;
      c.forEach(function (n) { n.h = Math.max(n.size * scale, 3); total += n.h; });
      total += (c.length - 1) * GAP;
      var y = PADY + (H - 2 * PADY - total) / 2;
      c.forEach(function (n) { n.x = PADX + ci * stepX; n.y = y; y += n.h + GAP; });
    });

    nodes.forEach(function (n) {
      var outs = links.filter(function (l) { return l.a === n; }).sort(function (p, q) { return p.b.y - q.b.y; });
      var ins = links.filter(function (l) { return l.b === n; }).sort(function (p, q) { return p.a.y - q.a.y; });
      var off = 0; outs.forEach(function (l) { l.sy = n.y + off; l.lh = l.v * scale; off += l.lh; });
      off = 0; ins.forEach(function (l) { l.ty = n.y + off; off += l.v * scale; });
    });

    function pct(v) { return d.sales ? fmtPct(v / d.sales * 100) : ''; }
    var out = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" style="display:block;font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;" xmlns="http://www.w3.org/2000/svg">';
    links.forEach(function (l) {
      var x0 = l.a.x + NW, x1 = l.b.x, xm = (x0 + x1) / 2, h = l.lh;
      var dd = 'M' + x0 + ',' + l.sy + ' C' + xm + ',' + l.sy + ' ' + xm + ',' + l.ty + ' ' + x1 + ',' + l.ty +
               ' L' + x1 + ',' + (l.ty + h) + ' C' + xm + ',' + (l.ty + h) + ' ' + xm + ',' + (l.sy + h) + ' ' + x0 + ',' + (l.sy + h) + ' Z';
      out += '<path d="' + dd + '" fill="' + l.color + '" fill-opacity="0.3"><title>' + l.a.label + ' → ' + l.b.label + ': ' + fmt(l.v) + ' (' + pct(l.v) + ' dari penjualan)</title></path>';
    });
    nodes.forEach(function (n) {
      out += '<rect x="' + n.x + '" y="' + n.y + '" width="' + NW + '" height="' + n.h + '" rx="2" fill="' + n.color + '"><title>' + n.label + ': ' + fmt(n.signed) + ' (' + pct(n.signed) + ')</title></rect>';
      var ty = n.y + n.h / 2, tx = n.x + NW + 6;
      var neg = n.signed < 0;
      out += '<text x="' + tx + '" y="' + (ty - 2) + '" font-size="12" font-weight="700" fill="#1d3b53" stroke="#fff" stroke-width="3" paint-order="stroke">' + n.label + '</text>';
      out += '<text x="' + tx + '" y="' + (ty + 13) + '" font-size="11" font-weight="600" fill="' + (neg ? '#c0392b' : '#1e8449') + '" stroke="#fff" stroke-width="3" paint-order="stroke">' + fmt(n.signed) + '  ·  ' + pct(n.signed) + '</text>';
    });
    out += '</svg>';
    return out;
  }

  function buildFlow(wrap) {
    var d = {
      sales: cardTotal(wrap, /^PENJUALAN$/i),
      hpp: cardTotal(wrap, /^HARGA POKOK PENJUALAN$/i),
      lk: cardTotal(wrap, /^Laba Kotor Penjualan$/i),
      beban: cardTotal(wrap, /^BEBAN$/i),
      lo: cardTotal(wrap, /^Laba\/Rugi Operasional$/i),
      lsp: cardTotal(wrap, /Sebelum Pajak$/i),
      lb: cardTotal(wrap, /Setelah Pajak$/i)
    };
    var ok = Object.keys(d).every(function (k) { return d[k] !== null; });
    if (!ok || !(d.sales > 0)) return '<div style="padding:16px;color:#777;font-size:13px;">Data belum cukup untuk membuat diagram Flow.</div>';
    d.hpp = Math.abs(d.hpp);
    d.tax = d.lsp - d.lb;
    var svg = sankeySvg(d);
    if (!svg) return '<div style="padding:16px;color:#777;font-size:13px;">Data belum cukup untuk membuat diagram Flow.</div>';
    return '<div style="border:1px solid #e3eaf1;border-radius:8px;padding:10px 6px;background:#fff;">' + svg +
           '<div style="padding:4px 12px 2px;font-size:11px;color:#777;">Lebar aliran sebanding dengan nominal. Persen = terhadap total penjualan. Nilai negatif ditampilkan tanpa lebar aliran.</div></div>';
  }

  function applyTab(wrap) {
    var tab = wrap.dataset.lrTab || 'ringkasan';
    var flow = wrap.querySelector(':scope > .lrflow');
    Array.prototype.forEach.call(wrap.querySelectorAll(':scope > details.bcard'), function (c) {
      c.style.display = tab === 'flow' ? 'none' : '';
    });
    if (flow) flow.style.display = tab === 'flow' ? 'block' : 'none';
    Array.prototype.forEach.call(wrap.querySelectorAll(':scope > .lrtabs button'), function (b) {
      var on = b.dataset.tab === tab;
      b.style.cssText = 'padding:4px 16px;font-size:12px;font-weight:600;border-radius:6px;cursor:pointer;border:1px solid #1d5f8a;' +
        (on ? 'background:#1d5f8a;color:#fff;' : 'background:#fff;color:#1d5f8a;');
    });
  }

  function setTab(wrap, tab) {
    wrap.dataset.lrTab = tab;
    if (tab === 'flow') {
      var flow = wrap.querySelector(':scope > .lrflow');
      if (flow) flow.innerHTML = buildFlow(wrap);
    }
    applyTab(wrap);
  }

  function addTabs(wrap) {
    var sub = wrap.querySelector(':scope > .bsub');
    if (!sub) return;
    if (!wrap.querySelector(':scope > .lrtabs')) {
      var bar = document.createElement('div');
      bar.className = 'lrtabs';
      bar.style.cssText = 'display:flex;gap:6px;margin:6px 16px 12px;';
      [['ringkasan', 'Ringkasan'], ['flow', 'Flow']].forEach(function (t) {
        var b = document.createElement('button');
        b.type = 'button';
        b.dataset.tab = t[0];
        b.textContent = t[1];
        b.addEventListener('click', function (e) { e.stopPropagation(); setTab(wrap, t[0]); });
        bar.appendChild(b);
      });
      sub.after(bar);
      var flow = document.createElement('div');
      flow.className = 'lrflow';
      flow.style.cssText = 'margin:0 16px 12px;display:none;';
      bar.after(flow);
      wrap.dataset.lrTab = 'ringkasan';
    }
    applyTab(wrap);
  }

  function enhance() {
    var wraps = document.querySelectorAll('.bwrap');
    Array.prototype.forEach.call(wraps, function (wrap) {
      if (!wrap.querySelector(':scope > .bsum')) return;
      try {
        foldCards(wrap);
        addTax(wrap);
        addPercent(wrap);
        addBranchPercent(wrap);
        colorDetails(wrap);
        addTabs(wrap);
        // Beranda awal: semua kartu tertutup (sekali saja per render, supaya klik buka/tutup user tidak ditimpa)
        if (!wrap.dataset.lrInit && wrap.querySelector(':scope > .bpajak')) {
          Array.prototype.forEach.call(wrap.querySelectorAll(':scope > details.bcard'), function (c) { c.open = false; });
          wrap.dataset.lrInit = '1';
        }
      } catch (e) {
        console.error('[Laba Rugi Ringkasan]', e);
      }
    });
  }

  var timer = null;
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(enhance, 150);
  }

  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  enhance();
})();
