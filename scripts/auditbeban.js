// ==UserScript==
// @name         ERZAP Audit Beban
// @namespace    erzap.auditbeban
// @version      1.36.0
// @description  Panel Audit Beban di Laporan Rekap Beban: semua outlet via fetch, banding periode sebelumnya, temuan, dan rincian per outlet
// @match        https://*.erzap.com/laporans/rekap_beban/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';
  const rapih = (t) => (t || '').replace(/\s+/g, ' ').trim();

  // ====== HAK AKSES & FITUR (JSON) ======
  // public  = semua user. private = hanya role yang punya fitur itu ("*" = semua).
  // Fitur: auditBeban (panel Audit Beban di Laporan Rekap Beban).
  const AKSES_JSON = `{
    "public": [],
    "private": ["auditBeban"],
    "role": {
      "pusat": {
        "nama": ["SENTOT", "SURYO"],
        "fitur": ["*"]
      }
    }
  }`;
  function bacaAkses() {
    try {
      const a = JSON.parse(AKSES_JSON) || {};
      const role = a.role && typeof a.role === 'object' ? a.role : {};
      return {
        public: Array.isArray(a.public) ? a.public.map(String) : [],
        role: Object.keys(role).map((k) => {
          const r = role[k] || {};
          return {
            nama: Array.isArray(r.nama) ? r.nama.map(String) : [],
            fitur: Array.isArray(r.fitur) ? r.fitur.map(String) : [],
          };
        }),
      };
    } catch (err) {
      console.error('[auditbeban.js] AKSES_JSON tidak valid -> akses ditutup:', err.message);
      return { public: [], role: [] };
    }
  }
  const AKSES = bacaAkses();
  const RE_LABEL_USER = /^[A-Z][A-Z.' -]{2,60}\([^()]{2,40}\)$/;
  function namaUser() {
    const kasir = document.getElementById('info_kasir');
    if (kasir) return rapih(kasir.textContent).toLowerCase();
    const semua = document.querySelectorAll('label, a, span, div, button');
    for (const e of semua) {
      if (e.children.length) continue;
      const t = rapih(e.textContent);
      if (RE_LABEL_USER.test(t)) return t.toLowerCase();
    }
    return '';
  }
  const cocokNama = (daftar) => { const n = namaUser(); return !!n && daftar.some((u) => n.indexOf(u.toLowerCase()) !== -1); };
  function bolehFitur(fitur) {
    if (AKSES.public.indexOf(fitur) !== -1) return true;
    for (const r of AKSES.role) {
      if (cocokNama(r.nama)) return r.fitur.indexOf('*') !== -1 || r.fitur.indexOf(fitur) !== -1;
    }
    return false;
  }
  var VER = '1.36.0';
  var form = document.querySelector('#pencarian_rekap_beban');
  var judul = document.querySelector('h1');
  if (!form || !judul || document.getElementById('abb')) return;

  var S = { outlet: [], pilih: {}, data: null, tab: 'ringkasan', rinci: null, akunPilih: '', periode: 'bulan', cache: {}, jalan: false, abort: null };

  function $(s) { return document.querySelector('#abb ' + s); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function num(s) { var n = parseFloat(String(s).replace(/[^0-9.]/g, '')) || 0; return /-|\(/.test(s) ? -n : n; }
  function rp(n) { return (n < -0.004 ? '-' : '') + 'Rp ' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function dmy(s) { return s.split('-').reverse().join('-'); }
  function tgl(s) { var a = s.split('-'); return new Date(+a[0], a[1] - 1, +a[2]); }

  var PRD = { hari: 'Hari ini', minggu: 'Minggu ini', bulan: 'Bulan ini', manual: 'Manual' };
  // isi tanggal sesuai pilihan periode; minggu dimulai hari Senin
  function aturPeriode(k) {
    S.periode = k;
    $('#abb-prb').textContent = PRD[k];
    $('.prd').hidden = k !== 'manual';
    if (k === 'manual') return;
    var n = new Date(), y = n.getFullYear(), m = n.getMonth(), d = n.getDate();
    var a = k === 'hari' ? n : k === 'minggu' ? new Date(y, m, d - (n.getDay() + 6) % 7) : new Date(y, m, 1);
    $('#abb-dari').value = iso(a); $('#abb-sampai').value = iso(n);
  }

  // periode pembanding: mulai tanggal 1 di bulan yang sama -> tanggal yang sama bulan lalu; selain itu -> rentang sepanjang itu sebelumnya
  function sebelum(dari, sampai) {
    var a = tgl(dari), b = tgl(sampai);
    if (a.getDate() === 1 && a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()) {
      var akhirLalu = new Date(a.getFullYear(), a.getMonth(), 0).getDate();
      var penuh = new Date(b.getFullYear(), b.getMonth() + 1, 0).getDate() === b.getDate();
      return [iso(new Date(a.getFullYear(), a.getMonth() - 1, 1)),
        iso(new Date(a.getFullYear(), a.getMonth() - 1, penuh ? akhirLalu : Math.min(b.getDate(), akhirLalu)))];
    }
    var hari = Math.round((b - a) / 864e5) + 1;
    return [iso(new Date(a.getFullYear(), a.getMonth(), a.getDate() - hari)), iso(new Date(a.getFullYear(), a.getMonth(), a.getDate() - 1))];
  }

  async function muatOutlet() {
    var r = await fetch('/outlets/list_nama_outlet/new?exclude=&term=&scope=', { credentials: 'same-origin' });
    var d = new DOMParser().parseFromString(await r.text(), 'text/html');
    return Array.from(d.querySelectorAll('tr.data_outlet'), function (t) { return { id: t.dataset.idoutlet, nama: t.dataset.nama }; });
  }

  // satu permintaan bisa memuat banyak outlet (id dipisah koma); tabel transaksi hanya ada bila 1 outlet
  function idAkun(nama) {
    var o = Array.from(form.querySelectorAll('#laporan_idperkiraan option')).filter(function (x) { return x.value && x.text.trim() === nama; })[0];
    return o ? o.value : '';
  }

  async function ambil(outlets, dari, sampai, jenis, akun) {
    var fd = new FormData(form);
    fd.set('laporan[idoutlet_own]', outlets.map(function (o) { return o.id; }).join(','));
    fd.set('outlet[nama]', outlets[0].nama);
    fd.set('laporan[jenis_tanggal]', jenis);
    fd.set('laporan[tanggal_dari]', dmy(dari));
    fd.set('laporan[tanggal_sampai]', dmy(sampai));
    ['laporan[idperkiraan_grup]', 'laporan[idperkiraan]', 'laporan[keterangan]', 'jenis_pembayaran[nama]', 'jenis_pembayaran[ids]']
      .forEach(function (k) { fd.set(k, ''); });
    fd.set('laporan[idperkiraan]', idAkun(akun));
    var body = new URLSearchParams();
    fd.forEach(function (v, k) { if (k) body.append(k, v); });
    var r = await fetch(form.getAttribute('action'), {
      method: 'POST', credentials: 'same-origin', signal: S.abort.signal,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body
    });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    var d = new DOMParser().parseFromString(await r.text(), 'text/html');
    var t = d.querySelectorAll('table.data_table');
    if (!d.querySelector('#pencarian_rekap_beban')) throw new Error('Halaman laporan tidak terbaca (sesi habis?)');
    var out = { akun: {}, trx: [] };
    if (!t.length) return out;
    var head = Array.from(t[0].rows[0].cells, function (c) { return c.textContent.trim(); });
    Array.from(t[0].rows).slice(1).forEach(function (tr) {
      var c = Array.from(tr.cells, function (x) { return x.textContent.trim(); });
      if (c.length !== head.length || c[0] === 'Total') return;
      var v = {};
      if (outlets.length === 1) v[outlets[0].nama] = num(c[c.length - 1]);
      else for (var i = 1; i < c.length - 1; i++) v[head[i]] = num(c[i]);
      out.akun[c[0]] = v;
    });
    if (outlets.length === 1 && t[1]) {
      Array.from(t[1].rows).slice(1).forEach(function (tr) {
        var c = Array.from(tr.cells, function (x) { return x.textContent.trim().replace(/\s+/g, ' '); });
        if (c.length >= 5 && c[0] !== 'Total') out.trx.push({ no: c[0], tgl: c[1], akun: c[2], jml: num(c[3]), ket: c[4] });
      });
    }
    return out;
  }

  function nilai(rep, akun, outlet) { return rep && rep.akun[akun] ? rep.akun[akun][outlet] || 0 : 0; }
  function daftarAkun() {
    var o = Object.assign({}, S.data.lalu ? S.data.lalu.akun : {}, S.data.kini.akun);
    return Object.keys(o);
  }
  function jumlah(rep, outlet) { return daftarAkun().reduce(function (s, a) { return s + nilai(rep, a, outlet); }, 0); }
  function ubah(k, l) {
    if (!S.data.lalu) return '<td class="n">-</td><td class="n">-</td>';
    var d = k - l, cls = d > 0.004 ? 'naik' : d < -0.004 ? 'turun' : 'nol';
    return '<td class="n ' + cls + '">' + rp(d) + '</td><td class="n ' + cls + '">' + (l ? (d / Math.abs(l) * 100).toFixed(1) + '%' : k ? 'baru' : '-') + '</td>';
  }

  function temuan() {
    var pct = +$('#abb-pct').value || 0, min = +$('#abb-min').value.replace(/\D/g, '') || 0, f = [];
    S.data.outlet.forEach(function (o) {
      if (!jumlah(S.data.kini, o.nama)) f.push({ o: o, jenis: 'Tidak ada beban', akun: '-', k: 0, l: jumlah(S.data.lalu, o.nama), lv: 'err' });
      daftarAkun().forEach(function (a) {
        var k = nilai(S.data.kini, a, o.nama), l = nilai(S.data.lalu, a, o.nama);
        var x = { o: o, akun: a, k: k, l: l };
        if (k < -0.004) { x.jenis = 'Beban negatif'; x.lv = 'err'; }
        else if (!S.data.lalu) return;
        else if (!l && k >= min) { x.jenis = 'Beban baru'; x.lv = 'warn'; }
        else if (!k && l >= min) { x.jenis = 'Belum dicatat'; x.lv = 'warn'; }
        else if (l > 0 && k - l >= min && (k - l) / l * 100 >= pct) { x.jenis = 'Naik tajam'; x.lv = 'err'; }
        else return;
        f.push(x);
      });
    });
    return f.sort(function (a, b) { return (a.lv === b.lv ? 0 : a.lv === 'err' ? -1 : 1) || Math.abs(b.k - b.l) - Math.abs(a.k - a.l); });
  }

  function tabel(head, rows) {
    return '<div class="sc"><table><thead><tr>' + head.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows + '</tbody></table></div>';
  }
  function td(n) { return '<td class="n' + (n ? '' : ' nol') + '">' + rp(n) + '</td>'; }

  function render() {
    if (!S.data) return;
    var D = S.data, f = temuan(), tk = 0, tl = 0;
    D.outlet.forEach(function (o) { tk += jumlah(D.kini, o.nama); tl += jumlah(D.lalu, o.nama); });
    var tabs = [['ringkasan', 'Ringkasan'], ['akun', 'Per Akun'], ['matriks', 'Matriks'], ['temuan', 'Temuan (' + f.length + ')'], ['rinci', 'Rincian Outlet']];
    if (!S.rinci && S.tab !== 'rinci') tabs.pop();
    var isi = '';
    if (S.tab === 'ringkasan') {
      var rows = D.outlet.map(function (o) {
        var k = jumlah(D.kini, o.nama), l = jumlah(D.lalu, o.nama), top = '-', max = 0;
        daftarAkun().forEach(function (a) { var v = nilai(D.kini, a, o.nama); if (v > max) { max = v; top = a; } });
        var n = f.filter(function (x) { return x.o.id === o.id; }).length;
        return { k: k, h: '<tr class="klik" data-o="' + o.id + '"><td>' + esc(o.nama) + '</td>' + td(k) + (D.lalu ? td(l) : '<td class="n">-</td>') + ubah(k, l) + '<td>' + esc(top) + '</td><td class="n">' + n + '</td></tr>' };
      }).sort(function (a, b) { return b.k - a.k; }).map(function (x) { return x.h; }).join('');
      isi = tabel(['Outlet', 'Beban', 'Periode lalu', 'Selisih', '%', 'Beban terbesar', 'Temuan'], rows);
    } else if (S.tab === 'akun') {
      // satu baris per beban; klik baris membuka transaksinya
      var baris = daftarAkun().map(function (a) {
        var k = 0, l = 0;
        D.outlet.forEach(function (o) { k += nilai(D.kini, a, o.nama); l += nilai(D.lalu, a, o.nama); });
        return { a: a, k: k, l: l };
      }).filter(function (x) { return x.k || x.l; }).sort(function (x, y) { return y.k - x.k || y.l - x.l; });
      isi = baris.length ? tabel(['Beban', 'Periode ini', 'Periode lalu'], baris.map(function (x) {
        return '<tr class="klik" data-akun="' + esc(x.a) + '"><td>' + esc(x.a) + '</td>' + td(x.k) + (D.lalu ? td(x.l) : '<td class="n">-</td>') + '</tr>';
      }).join('')) : '<p>Tidak ada beban.</p>';
    } else if (S.tab === 'matriks') {
      isi = tabel(['Beban'].concat(D.outlet.map(function (o) { return o.nama; })), daftarAkun().map(function (a) {
        return '<tr><td>' + esc(a) + '</td>' + D.outlet.map(function (o) { return td(nilai(D.kini, a, o.nama)); }).join('') + '</tr>';
      }).join(''));
    } else if (S.tab === 'temuan') {
      isi = f.length ? tabel(['Outlet', 'Jenis', 'Beban', 'Periode ini', 'Periode lalu'], f.map(function (x) {
        return '<tr class="klik" data-o="' + x.o.id + '" data-a="' + esc(x.akun) + '"><td>' + esc(x.o.nama) + '</td><td><span class="bd ' + x.lv + '">' + x.jenis + '</span></td><td>' + esc(x.akun) + '</td>' + td(x.k) + (D.lalu ? td(x.l) : '<td class="n">-</td>') + '</tr>';
      }).join('')) : '<p>Tidak ada temuan.</p>';
    } else isi = rincian();
    // filter kartu (dobel / Rp 0.00) tidak boleh terbawa ke tab atau tampilan lain
    $('#abb-hasil').classList.remove('hanya-dobel', 'hanya-nol');
    $('#abb-hasil').innerHTML = '<div class="cards"><div><span>Total beban periode ini</span><b>' + rp(tk) + '</b></div><div><span>Periode lalu</span><b>' + (D.lalu ? rp(tl) : '-') +
      '</b></div><div><span>Selisih</span><b class="' + (tk > tl ? 'naik' : 'turun') + '">' + (D.lalu ? rp(tk - tl) : '-') + '</b></div><div><span>Temuan</span><b>' + f.length + '</b></div></div><div class="tabs">' +
      tabs.map(function (t) { return '<button type="button" data-tab="' + t[0] + '" class="' + (S.tab === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') + '</div>' + isi;
    pasangKartu();
    pasangCari();
  }

  function outletPunya(a) {
    return S.data.outlet.filter(function (o) { return nilai(S.data.kini, a, o.nama) || nilai(S.data.lalu, a, o.nama); });
  }
  function pilihOutlet(a) {
    var D = S.data;
    return '<p><b>' + esc(a) + '</b> · klik outlet untuk melihat transaksinya.</p>' + tabel(['Outlet', 'Periode ini', 'Periode lalu'], outletPunya(a)
      .sort(function (x, y) { return nilai(D.kini, a, y.nama) - nilai(D.kini, a, x.nama); }).map(function (o) {
        return '<tr class="klik" data-o="' + o.id + '" data-a="' + esc(a) + '"><td>' + esc(o.nama) + '</td>' + td(nilai(D.kini, a, o.nama)) + (D.lalu ? td(nilai(D.lalu, a, o.nama)) : '<td class="n">-</td>') + '</tr>';
      }).join(''));
  }

  function rincian() {
    var r = S.rinci;
    if (!r) return S.akunPilih ? pilihOutlet(S.akunPilih) : '<p>Klik baris beban di Per Akun, atau baris outlet di Ringkasan atau Temuan.</p>';
    var t = '<p><b>' + esc(r.o.nama) + '</b>' + (r.akun ? ' <button type="button" data-semua="1">Tampilkan semua akun</button><span class="nm">' + esc(r.akun) + '</span>' : '') + '</p>';
    if (r.err) return t + '<p class="naik">' + esc(r.err) + '</p>';
    if (!r.trx) return t + '<p class="muat">Memuat transaksi... (bisa 1-2 menit untuk outlet dengan banyak transaksi)</p>';
    var hit = {};
    r.trx.forEach(function (x) { if (x.jml) { var k = [x.tgl, x.akun, x.jml, x.ket].join('|'); hit[k] = (hit[k] || 0) + 1; } });
    var list = r.trx.filter(function (x) { return x.jml && (!r.akun || x.akun === r.akun); }).sort(function (a, b) { return b.jml - a.jml; });
    return t + '<p>' + list.length + ' transaksi (Rp 0.00 disembunyikan), urut dari terbesar. Kuning = kemungkinan dobel.</p>' +
      tabel(['No Voucher', 'Tanggal', 'Akun', 'Jumlah', 'Keterangan'], list.concat(r.trx.filter(function (x) { return !x.jml && (!r.akun || x.akun === r.akun); })).map(function (x) {
        return '<tr' + (!x.jml ? ' class="kosong"' : hit[[x.tgl, x.akun, x.jml, x.ket].join('|')] > 1 ? ' class="dobel"' : '') + '><td>' + esc(x.no) + '</td><td>' + esc(x.tgl) + '</td><td>' + esc(x.akun) + '</td>' + td(x.jml) + '<td>' + esc(x.ket) + '</td></tr>';
      }).join(''));
  }

  var cariAkun = '';
  // kotak Cari akun di Rincian Outlet (menyaring tombol akun atau kolom Akun)
  function pasangCari() {
    var hasil = document.getElementById('abb-hasil');
    var tab = hasil.querySelector('.tabs button.on');
    if (!tab || tab.dataset.tab !== 'rinci' || hasil.querySelector('#abb-akun')) return;
    var pil = hasil.querySelector('.pil');
    var th = Array.from(hasil.querySelectorAll('th')).filter(function (x) { return x.textContent === 'Akun'; })[0];
    if (!pil && !th) return;
    var i = document.createElement('input');
    i.type = 'text'; i.id = 'abb-akun'; i.placeholder = 'Cari akun...'; i.autocomplete = 'off';
    i.value = cariAkun; i.style.cssText = 'width:280px;max-width:100%;margin-bottom:8px;display:block';
    // di atas kartu rincian (kartu setelah tab), kalau belum ada kartu di atas tabel
    var sasaran = pil || hasil.querySelector('.tabs ~ .cards') || hasil.querySelector('.sc');
    sasaran.parentNode.insertBefore(i, sasaran);
    function saring() {
      cariAkun = i.value;
      var q = cariAkun.trim().toLowerCase();
      var els = pil ? pil.querySelectorAll('button') : hasil.querySelectorAll('.sc tbody tr');
      Array.from(els).forEach(function (el) {
        var teks = pil ? el.textContent : el.cells[th.cellIndex].textContent;
        el.style.display = teks.toLowerCase().indexOf(q) >= 0 ? '' : 'none';
      });
    }
    i.addEventListener('input', saring);
    saring();
    // ikon kaca pembesar di samping nama outlet; diklik -> kotak cari muncul di situ, ikonnya berada di dalam kotak
    var judulOutlet = hasil.querySelector('.tabs + p');
    if (!judulOutlet) return;
    var ikon = document.createElement('button');
    ikon.type = 'button'; ikon.id = 'abb-ikon'; ikon.title = 'Cari akun'; ikon.setAttribute('aria-label', 'Cari akun');
    ikon.innerHTML = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="6.5" cy="6.5" r="4.5"/><path d="M10 10l4 4"/></svg>';
    var kotak = document.createElement('span');
    kotak.className = 'kotak';
    i.style.cssText = '';
    kotak.appendChild(i); kotak.appendChild(ikon);
    // tepat setelah nama outlet, sehingga nama beban dan tombol berada di kanan cari
    judulOutlet.insertBefore(kotak, judulOutlet.querySelector('b').nextSibling);
    i.hidden = !cariAkun;
    kotak.classList.toggle('buka', !i.hidden);
    ikon.addEventListener('click', function () {
      i.hidden = !i.hidden;
      kotak.classList.toggle('buka', !i.hidden);
      if (i.hidden) { i.value = ''; saring(); } else i.focus();
    });
  }

  // baris keterangan transaksi dijadikan kartu
  function pasangKartu() {
    var hasil = document.getElementById('abb-hasil');
    var p = Array.from(hasil.querySelectorAll('p')).filter(function (x) { return /^\d+ transaksi \(Rp 0\.00/.test(x.textContent); })[0];
    if (!p) return;
    var total = 0, dobel = 0;
    Array.from(hasil.querySelectorAll('.sc tbody tr')).forEach(function (tr) {
      total += parseFloat(tr.cells[3].textContent.replace(/[^0-9.\-]/g, '')) || 0;
      if (tr.className === 'dobel') dobel++;
    });
    var d = document.createElement('div');
    d.className = 'cards';
    d.innerHTML = '<div><span>Transaksi</span><b>' + parseInt(p.textContent, 10) + '</b><small style="display:block">urut terbesar · tanpa Rp 0.00</small></div>' +
      '<div><span>Total</span><b>' + (total < 0 ? '-' : '') + 'Rp ' + Math.abs(total).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</b></div>' +
      '<div><span>Kemungkinan dobel</span><b>' + dobel + '</b><small style="display:block">baris kuning di tabel</small></div>' +
      '<div><span>Rp 0.00</span><b>' + hasil.querySelectorAll('.sc tr.kosong').length + '</b><small style="display:block">transaksi bernilai nol</small></div>';
    p.replaceWith(d);
    // klik kartu: tampilkan transaksinya (Kemungkinan dobel = hanya baris kuning)
    var kartu = Array.from(d.children);
    function pilih(i) {
      hasil.classList.toggle('hanya-dobel', i === 2);
      hasil.classList.toggle('hanya-nol', i === 3);
      kartu.forEach(function (k, n) { k.style.borderColor = n === i ? '#3fa0d9' : ''; });
    }
    kartu.forEach(function (k, i) {
      k.style.cursor = 'pointer';
      k.title = 'Klik untuk menampilkan transaksinya';
      k.addEventListener('click', function () {
        pilih(i);
        var sc = hasil.querySelector('.sc');
        sc.scrollTop = 0;
        sc.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      });
    });
    pilih(-1);
  }

  function pesan(t) { $('#abb-msg').textContent = t; }

  async function bukaRincian(id, akun) {
    if (S.jalan) return;
    var o = S.data.outlet.filter(function (x) { return x.id === id; })[0];
    akun = akun && akun !== '-' ? akun : '';
    var kunci = id + '|' + akun;
    var r = { o: o, akun: akun, trx: S.cache[kunci] || S.cache[id + '|'] || null };
    S.rinci = r; S.tab = 'rinci'; render();
    if (r.trx) return;
    S.abort = new AbortController();
    try { r.trx = S.cache[kunci] = (await ambil([o], S.data.dari, S.data.sampai, S.data.jenis, akun)).trx; }
    catch (e) { r.err = 'Gagal memuat: ' + e.message; }
    if (S.tab === 'rinci' && S.rinci === r) render();
  }

  async function jalankan() {
    var tombol = $('#abb-go');
    if (S.jalan) { S.abort.abort(); return; }
    var outlet = S.outlet.filter(function (o) { return S.pilih[o.id]; });
    var dari = $('#abb-dari').value, sampai = $('#abb-sampai').value;
    if (!outlet.length) return pesan('Pilih minimal satu outlet.');
    if (!dari || !sampai || dari > sampai) return pesan('Periksa tanggalnya.');
    var jenis = document.querySelector('input[name="abb-jenis"]:checked').value;
    var lalu = $('#abb-lalu').checked ? sebelum(dari, sampai) : null;
    S.jalan = true; S.abort = new AbortController(); S.data = null; S.cache = {}; S.rinci = null; S.tab = 'ringkasan'; S.akunPilih = '';
    tombol.textContent = 'Batal'; tombol.className = 'go stop'; $('#abb-hasil').innerHTML = ''; $('#abb-msg').classList.add('muat');
    var mulai = Date.now(), langkah = '';
    var jam = setInterval(function () { pesan(langkah + ' · ' + Math.round((Date.now() - mulai) / 1000) + ' detik'); }, 1000);
    try {
      langkah = 'Memuat periode ini (' + dmy(dari) + ' s/d ' + dmy(sampai) + ')'; pesan(langkah);
      var kini = await ambil(outlet, dari, sampai, jenis), sblm = null;
      if (lalu) {
        langkah = 'Memuat periode pembanding (' + dmy(lalu[0]) + ' s/d ' + dmy(lalu[1]) + ')'; pesan(langkah);
        sblm = await ambil(outlet, lalu[0], lalu[1], jenis);
      }
      if (outlet.length === 1) S.cache[outlet[0].id + '|'] = kini.trx;
      S.data = { outlet: outlet, kini: kini, lalu: sblm, dari: dari, sampai: sampai, jenis: jenis };
      clearInterval(jam);
      pesan('Selesai dalam ' + Math.round((Date.now() - mulai) / 1000) + ' detik. ' + outlet.length + ' outlet, ' + dmy(dari) + ' s/d ' + dmy(sampai) + (lalu ? ', dibanding ' + dmy(lalu[0]) + ' s/d ' + dmy(lalu[1]) : '') + '.');
      render();
    } catch (e) {
      clearInterval(jam);
      pesan(e.name === 'AbortError' ? 'Dibatalkan.' : 'Gagal: ' + e.message);
    }
    S.jalan = false; tombol.textContent = 'Ambil Laporan'; tombol.className = 'go'; $('#abb-msg').classList.remove('muat');
  }

  function label() {
    var p = S.outlet.filter(function (o) { return S.pilih[o.id]; });
    $('#abb-msb').textContent = (p.length === S.outlet.length ? 'Semua outlet (' + p.length + ')' : p.length === 1 ? p[0].nama : p.length + ' outlet');
  }
  function isiOutlet() {
    var q = $('#abb-cari').value.toLowerCase();
    $('#abb-list').innerHTML = S.outlet.filter(function (o) { return o.nama.toLowerCase().indexOf(q) >= 0; }).map(function (o) {
      return '<label><input type="checkbox" data-id="' + o.id + '"' + (S.pilih[o.id] ? ' checked' : '') + '> ' + esc(o.nama) + '</label>';
    }).join('');
  }

  var css = '#abb{margin:12px 0;border:1px solid #d5dbe3;border-radius:8px;background:#fff;font-size:13px;color:#2b3340}#abb *{box-sizing:border-box}' +
    '#abb .hd{padding:10px 14px;background:#369bd7;color:#fff;border-radius:8px 8px 0 0;cursor:pointer;user-select:none}#abb-tgl{float:right}#abb.tutup .bdy{display:none}#abb.tutup .hd{border-radius:8px}#abb .hd small{opacity:.75;margin-left:8px}#abb .bdy{padding:12px 14px}' +
    '#abb .bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:10px}#abb label{margin:0;font-weight:normal;cursor:pointer}#abb input[type=radio],#abb input[type=checkbox]{margin:0 4px 0 0}' +
    '#abb input[type=date],#abb input[type=number],#abb input[type=text],#abb .msb{height:26px;border:1px solid #c0c0c0;border-radius:4px;padding:0 8px;background:#fff;color:#2b3340}#abb input[type=number],#abb #abb-min{width:100px}' +
    '#abb .ms{position:relative}#abb .msb{width:193px;padding:2px 20px 2px 5px;text-align:left;position:relative;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:13px}#abb .msb::after{content:"⌄";position:absolute;right:6px;top:1px}#abb .dd .msp{width:193px}#abb .dd{position:relative}#abb .dd .msp{padding:4px 0}#abb .dd a{display:block;padding:4px 10px;cursor:pointer;color:#2b3340}#abb .dd a:hover{background:#f2f7ff}#abb .prd[hidden]{display:none!important}#abb .tabs + p{margin:0 0 6px;padding:0;line-height:26px}#abb #abb-ikon{width:26px;height:26px;margin-left:8px;padding:0;vertical-align:middle;display:inline-flex;align-items:center;justify-content:center;border:1px solid #c0c0c0;border-radius:4px;background:#fff;color:#3fa0d9;cursor:pointer}#abb #abb-akun[hidden]{display:none!important}#abb .tabs + p > b{display:inline-block;height:26px;line-height:24px;padding:0 10px;vertical-align:middle;border:1px solid #b9d4fb;border-radius:4px;background:#e8f1ff;color:#1d5fc4}#abb .bar #abb-msg{flex:1 1 260px;display:flex;align-items:center;min-height:32px;padding:1px 10px;font-size:12px;line-height:14px}#abb .bar #abb-msg::before{flex:0 0 auto}#abb .tabs + p [data-semua]{height:26px;margin-left:8px;padding:0 10px;vertical-align:middle;border:1px solid #3fa0d9;border-radius:4px;background:#fff;color:#3fa0d9;cursor:pointer}#abb .tabs + p .nm{display:inline-block;height:26px;line-height:24px;margin-left:8px;padding:0 10px;vertical-align:middle;border:1px solid #f0d666;border-radius:4px;background:#fff1a8}#abb .kotak{margin-right:4px}#abb .kotak{display:inline-block;position:relative;margin-left:8px;vertical-align:middle;line-height:0}#abb .kotak #abb-ikon{margin:0}#abb .kotak input{width:240px;max-width:100%;padding-right:30px}#abb .kotak.buka #abb-ikon{position:absolute;right:0;top:0;border:0;background:transparent}#abb .opsi{display:inline-flex;flex-wrap:wrap;gap:8px;align-items:center}#abb .msp{display:none;position:absolute;top:30px;left:0;z-index:50;width:320px;padding:8px;background:#fff;border:1px solid #c5ccd6;border-radius:6px;box-shadow:0 6px 18px rgba(0,0,0,.15)}#abb .msp.buka{display:block}#abb .msp input[type=text]{width:100%}' +
    '#abb-list{max-height:260px;overflow:auto}#abb-list label{display:block;padding:3px 4px}#abb .msp a{margin-right:12px;cursor:pointer}' +
    '#abb .go{height:32px;padding:0 12px;border:0;border-radius:4px;background:#3fa0d9;color:#fff;font-weight:bold}#abb .go.stop{background:#d93636}#abb-msg,#abb .muat{padding:10px 12px;border:1px solid #b9d4fb;border-radius:4px;background:#e8f1ff;color:#1d5fc4}#abb .muat::before{content:"";display:inline-block;width:14px;height:14px;margin-right:8px;vertical-align:-2px;border:2px solid #cfe3f3;border-top-color:#3fa0d9;border-radius:50%;animation:abb-putar .8s linear infinite}@keyframes abb-putar{to{transform:rotate(360deg)}}' +
    '#abb .cards{display:flex;flex-wrap:wrap;gap:10px;margin:10px 0}#abb .cards>div{flex:1 1 150px;border:1px solid #e0e5ec;border-radius:6px;padding:8px 12px;background:#f8fafc}#abb .cards span{display:block;font-size:11px;color:#6b7686;text-transform:uppercase}#abb .cards b{font-size:17px}' +
    '#abb .tabs{display:flex;flex-wrap:wrap;gap:6px;border-bottom:2px solid #3fa0d9;margin-bottom:10px}#abb .tabs button{height:32px;padding:0 12px;font-size:13px;border:1px solid #b9d4fb;border-bottom:0;border-radius:4px 4px 0 0;background:#e8f1ff;color:#1d5fc4;font-weight:600}#abb .tabs button.on{background:#3fa0d9;color:#fff}' +
    '#abb .sc{max-height:480px;overflow:auto;border:1px solid #e0e5ec;border-radius:6px}#abb table{width:100%;border-collapse:separate;border-spacing:0}#abb th{position:sticky;top:0;z-index:3;background:#eef2f7;padding:6px 8px;white-space:nowrap}#abb td{padding:5px 8px;border-bottom:1px solid #eef1f5;background:#fff}' +
    '#abb td:first-child,#abb th:first-child{position:sticky;left:0;z-index:2;box-shadow:1px 0 0 #d5dbe3}#abb th:first-child{z-index:4}#abb td.n{text-align:right;white-space:nowrap}#abb .nol{color:#b3bac5}#abb .naik{color:#d93636}#abb .turun{color:#1b9a50}' +
    '#abb tr.klik{cursor:pointer}#abb tr.klik:hover td{background:#f2f7ff}#abb tr.dobel td{background:#fff1a8}#abb-hasil.hanya-dobel .sc tbody tr:not(.dobel){display:none}#abb .sc tbody tr.kosong{display:none}#abb #abb-hasil.hanya-nol .sc tbody tr.kosong{display:table-row}#abb-hasil.hanya-nol .sc tbody tr:not(.kosong){display:none}#abb .kecil{padding:2px 10px;border:1px solid #3fa0d9;border-radius:4px;background:#fff;color:#3fa0d9;white-space:nowrap}#abb .pil{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}#abb .pil button{padding:3px 10px;border:1px solid #c5ccd6;border-radius:12px;background:#fff}#abb .pil button.on{background:#3fa0d9;border-color:#3fa0d9;color:#fff}#abb .bd{padding:1px 8px;border-radius:10px;font-size:11px;color:#fff;white-space:nowrap}#abb .bd.err{background:#d93636}#abb .bd.warn{background:#e8a317}';

  async function mulai() {
    var st = document.createElement('style'); st.textContent = css + '#abb{container-type:inline-size;position:relative;z-index:5}\n@container (max-width:640px){\n#abb .bdy{padding:10px}\n#abb .bar{gap:8px}\n#abb .ms,#abb input[type=date]{flex:1 1 calc(100% - 80px);min-width:0}\n#abb .msb{width:100%;text-align:left}\n#abb .msp{width:100%;min-width:220px}\n#abb .opsi{flex:1 1 100%}\n#abb .go{width:100%}\n#abb .cards{gap:8px}\n#abb .cards>div{flex:1 1 calc(50% - 8px);min-width:0;padding:6px 8px}\n#abb .cards b{font-size:14px;overflow-wrap:anywhere}\n#abb .tabs{flex-wrap:nowrap;overflow-x:auto}\n#abb .tabs button{flex:0 0 auto;padding:0 10px}\n#abb .sc{max-height:65vh}\n#abb table{font-size:12px}\n#abb td,#abb th{padding:4px 6px}\n#abb td:first-child,#abb th:first-child{min-width:104px;max-width:140px;overflow-wrap:break-word;white-space:normal}#abb td:nth-child(2),#abb td:nth-child(3){white-space:nowrap}#abb td:nth-child(5){min-width:180px}\n}\n' + '#abb .prd{display:inline-flex;align-items:center;gap:8px;height:26px;border:1px solid #c0c0c0;border-radius:4px;padding:0 8px;background:#fff}#abb .prd input[type=date]{border:0;height:22px;padding:0;min-width:0}@container (max-width:640px){#abb .prd{flex:1 1 calc(100% - 80px);min-width:0}#abb .prd input[type=date]{flex:1 1 0;width:0}}'; document.head.appendChild(st);
    var p = document.createElement('div'); p.id = 'abb';
    var now = new Date();
    p.innerHTML = '<div class="hd"><b>AUDIT BEBAN</b><small>v' + VER + '</small><span id="abb-tgl">Sembunyikan</span></div><div class="bdy"><div class="bar">' +
      'Outlet: <div class="ms"><button type="button" class="msb" id="abb-msb">Memuat outlet...</button><div class="msp" id="abb-msp"><input type="text" id="abb-cari" placeholder="Cari outlet..."><div><a data-all="1">Semua</a><a data-all="0">Kosongkan</a></div><div id="abb-list"></div></div></div>' +
      'Periode: <div class="dd"><button type="button" class="msb" id="abb-prb">Bulan ini</button><div class="msp" id="abb-prp">' +
      Object.keys(PRD).map(function (k) { return '<a data-pr="' + k + '">' + PRD[k] + '</a>'; }).join('') + '</div></div><span class="prd" hidden><input type="date" id="abb-dari" aria-label="Dari tanggal" value="' + iso(new Date(now.getFullYear(), now.getMonth(), 1)) + '">s/d<input type="date" id="abb-sampai" aria-label="Sampai tanggal" value="' + iso(now) + '"></span>' +
      '<span class="opsi"><label><input type="radio" name="abb-jenis" value="tanggal_jurnal" checked>Tanggal Jurnal</label><label><input type="radio" name="abb-jenis" value="created_at">Tanggal Transaksi</label>' +
      '<label><input type="checkbox" id="abb-lalu" checked>Bandingkan periode lalu</label></span></div>' +
      '<div class="bar">Temuan naik tajam bila naik ≥ <input type="number" id="abb-pct" value="50">% dan ≥ Rp <input type="text" inputmode="numeric" id="abb-min" value="500,000"><button type="button" class="go" id="abb-go">Ambil Laporan</button><div id="abb-msg">Pilih outlet dan periode, lalu klik Ambil Laporan. Semua outlet sebulan bisa memakan beberapa menit.</div></div>' +
      '<div id="abb-hasil"></div></div>';
    var kolom = judul.parentElement;
    kolom.appendChild(p);

    p.addEventListener('click', function (e) {
      var t = e.target;
      if (t.closest('.hd')) { $('#abb-tgl').textContent = p.classList.toggle('tutup') ? 'Tampilkan' : 'Sembunyikan'; return; }
      if (t.id === 'abb-msb') $('#abb-msp').classList.toggle('buka');
      else if (!t.closest('.ms')) $('#abb-msp').classList.remove('buka');
      if (t.dataset.all) { S.outlet.forEach(function (o) { S.pilih[o.id] = t.dataset.all === '1'; }); isiOutlet(); label(); return; }
      if (t.id === 'abb-prb') $('#abb-prp').classList.toggle('buka');
      else $('#abb-prp').classList.remove('buka');
      if (t.dataset.pr) return aturPeriode(t.dataset.pr);
      if (t.id === 'abb-go') { if (!S.jalan && S.periode !== 'manual') aturPeriode(S.periode); return void jalankan(); }
      if (t.dataset.tab) { S.tab = t.dataset.tab; return render(); }
      if (t.dataset.semua) return void bukaRincian(S.rinci.o.id, '');
      var ak = t.closest('tr[data-akun]');
      if (ak) {
        var a = ak.dataset.akun, punya = outletPunya(a);
        if (punya.length === 1) return void bukaRincian(punya[0].id, a);
        S.akunPilih = a; S.rinci = null; S.tab = 'rinci'; return render();
      }
      var tr = t.closest('tr[data-o]');
      if (tr) {
        bukaRincian(tr.dataset.o, tr.dataset.a);
      }
    });
    p.addEventListener('input', function (e) {
      if (e.target.id === 'abb-cari') isiOutlet();
      // nilai rupiah ditampilkan dengan koma pemisah ribuan
      if (e.target.id === 'abb-min') { var angka = e.target.value.replace(/\D/g, ''); e.target.value = angka ? (+angka).toLocaleString('en-US') : ''; }
      if (e.target.id === 'abb-pct' || e.target.id === 'abb-min') render();
    });
    p.addEventListener('change', function (e) {
      if (e.target.dataset.id) { S.pilih[e.target.dataset.id] = e.target.checked; label(); }
    });
    try {
      S.outlet = await muatOutlet();
      S.outlet.forEach(function (o) { S.pilih[o.id] = true; });
      isiOutlet(); label();
    } catch (e) { pesan('Gagal memuat daftar outlet: ' + e.message); }
  }
  // Panel hanya dibuat bila diizinkan. Nama user kadang baru muncul belakangan: tunggu maks. 30 detik.
  var percobaan = 0;
  (function tunggu() {
    if (namaUser()) {
      if (bolehFitur('auditBeban')) mulai();
      return;
    }
    if (++percobaan < 60) setTimeout(tunggu, 500);
  })();
})();
