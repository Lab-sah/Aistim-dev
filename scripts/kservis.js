// ==UserScript==
// @name         Erzap - Kelola Servis v2
// @namespace    erzap.wapelanggan
// @version      2.1.0
// @description  Ikon WhatsApp di sebelah telp pelanggan dan nama unit di bawah kode SR, status Lacak Servis di bawah Proses Servis (lewat jembatan x-fetch ekstensi)
// @match        https://*.erzap.com/servis_elektroniks/*
// @world        main
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  // ====================== HAK AKSES (JSON) ======================
  // public  = semua user. private = hanya role yang punya fitur itu ("*" = semua fitur).
  // Fitur: ikonWa (ikon WhatsApp telp), namaUnit (nama unit di bawah kode servis),
  //        statusServis (status Lacak Servis di bawah Proses Servis).
  // Nama dicocokkan dengan #info_kasir sebagai potongan teks (tanpa membedakan huruf besar/kecil).
  // JSON salah -> akses ditutup. Hanya tampilan, bukan pengamanan.
  const AKSES_JSON = `{
    "public": ["ikonWa", "namaUnit", "statusServis"],
    "private": [],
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
        pub: Array.isArray(a.public) ? a.public.map(String) : [],
        role: Object.keys(role).map((k) => {
          const r = role[k] || {};
          return {
            nama: Array.isArray(r.nama) ? r.nama.map(String) : [],
            fitur: Array.isArray(r.fitur) ? r.fitur.map(String) : [],
          };
        }),
      };
    } catch (err) {
      console.error('[kservis.js] AKSES_JSON tidak valid -> akses ditutup:', err.message);
      return { pub: [], role: [] };
    }
  }

  const rapihNama = (t) => String(t == null ? '' : t).replace(/\s+/g, ' ').trim().toLowerCase();

  // true = boleh, false = tidak boleh, null = nama user belum terbaca.
  // Role dicocokkan urut dari atas; role pertama yang namanya cocok yang menentukan.
  function bolehFitur(fitur) {
    const ak = bacaAkses();
    if (ak.pub.indexOf(fitur) !== -1) return true;
    const el = document.getElementById('info_kasir');
    const nama = el ? rapihNama(el.textContent) : '';
    if (!nama) return null;
    for (const r of ak.role) {
      const cocok = r.nama.some((u) => { u = rapihNama(u); return u !== '' && nama.indexOf(u) !== -1; });
      if (cocok) return r.fitur.indexOf('*') !== -1 || r.fitur.indexOf(fitur) !== -1;
    }
    return false;
  }

  const POLA = /(?:\+?62|0|8)[\d .-]{7,16}\d/g;

  function nomorWa(t) {
    let n = t.replace(/\D/g, '');
    if (n.startsWith('0')) n = '62' + n.slice(1);
    else if (n.startsWith('8')) n = '62' + n;
    return /^628\d{7,12}$/.test(n) ? n : null;
  }

  function ikon(n) {
    const a = document.createElement('a');
    a.className = 'erzap-wa';
    a.href = 'https://wa.me/' + n;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.title = 'Chat WhatsApp +' + n;
    a.style.cssText = 'color:#25D366;font-size:18px;margin-left:6px;vertical-align:middle;';
    a.innerHTML = '<i class="fa fa-whatsapp"></i>';
    a.addEventListener('click', (e) => e.stopPropagation());
    return a;
  }

  // Nomor tidak valid (bukan 08 / 628): tanda WA merah, tanpa link
  function ikonSalah() {
    const a = document.createElement('span');
    a.className = 'erzap-wa';
    a.title = 'Nomor tidak valid, cek lagi';
    a.style.cssText = 'color:#e53935;font-size:18px;margin-left:6px;vertical-align:middle;cursor:help;';
    a.innerHTML = '<i class="fa fa-whatsapp"></i>';
    return a;
  }

  function proses(td) {
    const walker = document.createTreeWalker(td, NodeFilter.SHOW_TEXT);
    const daftar = [];
    while (walker.nextNode()) daftar.push(walker.currentNode);
    let setelahTelp = false;
    daftar.forEach((node) => {
      const teks = node.nodeValue;
      if (teks.includes('Telp')) setelahTelp = true;
      if (!setelahTelp) return;
      const cocok = [...teks.matchAll(POLA)];
      if (!cocok.length) return;
      const frag = document.createDocumentFragment();
      let pos = 0;
      cocok.forEach((m) => {
        const akhir = m.index + m[0].length;
        const sela = teks.slice(pos, m.index);
        // Nomor kedua dst. (dipisah "/" atau ",") turun ke baris baru
        if (pos && /^\s*[\/,]\s*$/.test(sela)) frag.append(document.createElement('br'), 'Telp. ');
        else frag.append(sela);
        frag.append(m[0]);
        const n = nomorWa(m[0]);
        frag.append(n ? ikon(n) : ikonSalah());
        pos = akhir;
      });
      frag.append(teks.slice(pos));
      node.replaceWith(frag);
    });
  }

  function pasang() {
    document.querySelectorAll('table td').forEach((td) => {
      if (td.querySelector('.erzap-wa, table') || !td.textContent.includes('Telp')) return;
      proses(td);
    });
  }

  // ---- Nama barang di bawah "Edit Penerimaan" (dibaca dari halaman kode servis) ----
  const cache = new Map();
  const antrean = [];
  let aktif = 0;

  async function ambilBarang(url) {
    const res = await fetch(url, { credentials: 'same-origin' });
    if (!res.ok) throw new Error(res.status);
    const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
    const nama = [];
    const unit = new Set(); // di nota tutup servis, unit berulang di tiap baris sparepart
    doc.querySelectorAll('table').forEach((tabel) => {
      if (tabel.querySelector('table') || !tabel.rows.length) return;
      // Nota tutup servis: nama HP ada di kolom "Unit" ("Nama Barang" berisi sparepart)
      const judul = [...tabel.rows[0].cells].map((c) => c.textContent.trim());
      const idx = judul.indexOf(judul.includes('Unit') ? 'Unit' : 'Nama Barang');
      if (idx < 0) return;
      [...tabel.rows].slice(1).forEach((r) => {
        const sel = r.cells[idx];
        if (!sel) return;
        // Baris pertama sel = nama barang; setelah <br> = kelengkapan & kondisi
        const teks = [...sel.childNodes];
        const br = teks.findIndex((n) => n.nodeName === 'BR');
        const n = teks.slice(0, br < 0 ? teks.length : br).map((x) => x.textContent).join('').trim();
        if (!n) return;
        if (judul[idx] === 'Unit') unit.add(n);
        else nama.push(n);
      });
    });
    return nama.length ? nama : [...unit];
  }

  function jalankan() {
    while (aktif < 4 && antrean.length) {
      const { url, box } = antrean.shift();
      aktif++;
      if (!cache.has(url)) cache.set(url, ambilBarang(url));
      cache.get(url)
        .then((daftar) => {
          // Satu unit satu baris, masing-masing dengan ikon HP
          if (!daftar.length) { box.textContent = '-'; return; }
          box.replaceChildren(...daftar.map((n) => {
            const baris = document.createElement('div');
            const i = document.createElement('i');
            i.className = 'fa fa-mobile';
            i.style.cssText = 'font-size:15px;color:#1c84c6;margin-right:4px;';
            baris.append(i, n);
            return baris;
          }));
        })
        .catch(() => { cache.delete(url); box.textContent = '(gagal dimuat)'; })
        .finally(() => { aktif--; jalankan(); });
    }
  }

  function pasangBarang() {
    document.querySelectorAll('table tbody tr').forEach((tr) => {
      const links = [...tr.querySelectorAll('a')];
      // Kalau ada kode garansi (-GR), pakai yang GR (nomor GR terbesar)
      const noGr = (a) => Number((a.textContent.trim().match(/-GR(\d+)$/) || [0, 0])[1]);
      const kode = links
        .filter((a) => /^[A-Z]{2,}\d+-\d+(-[A-Z]+\d+)*$/.test(a.textContent.trim()))
        .sort((a, b) => noGr(b) - noGr(a))[0];
      if (!kode || tr.querySelector('.erzap-barang')) return;
      const box = document.createElement('div');
      box.className = 'erzap-barang';
      box.style.cssText = 'margin-top:4px;font-size:11px;font-weight:600;color:#333;line-height:1.3;width:0;min-width:100%;text-align:left;white-space:normal;overflow-wrap:anywhere;';
      box.textContent = 'memuat...';
      kode.closest('td').appendChild(box);
      antrean.push({ url: kode.href, box });
    });
    jalankan();
  }

  // ---- Status dari Lacak Servis, otomatis di bawah Proses Servis ----
  // Sengaja pelan: hanya baris yang terlihat, satu per satu, karena server
  // memblokir (403) permintaan beruntun. Hasil disimpan 15 menit.
  const JEDA = 4000, SIMPAN = 15 * 60000, ISTIRAHAT = 30 * 60000;
  const antreanStatus = [];
  const TEKS_TOLAK = 'Status perlu update ekstensi Aistim';
  let jembatanTolak = false;

  // Permintaan lintas domain lewat jembatan x-fetch ekstensi Aistim (host dibatasi di background).
  // Script ini harus @world main agar postMessage sampai ke content script.
  function xfetch(url) {
    return new Promise((resolve, reject) => {
      const id = 'ks' + Date.now() + Math.random().toString(36).slice(2);
      const habis = setTimeout(() => { window.removeEventListener('message', terima); reject(new Error('waktu habis')); }, 25000);
      function terima(ev) {
        const r = ev.data && ev.data.aistimFetchResult;
        if (ev.source !== window || ev.origin !== location.origin || !r || r.id !== id) return;
        clearTimeout(habis);
        window.removeEventListener('message', terima);
        resolve(r);
      }
      window.addEventListener('message', terima);
      window.postMessage({ aistimFetch: { id, url, opts: { method: 'GET' } } }, location.origin);
    });
  }
  let sibuk = false;

  const baca = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const tulis = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* abaikan */ } };

  function tampil(box, daftar) {
    box.replaceChildren(...daftar.map((st) => {
      const label = document.createElement('span');
      label.textContent = st || 'Belum ada status';
      label.style.cssText = 'display:block;white-space:normal;overflow-wrap:anywhere;padding:1px 5px;border-radius:3px;margin-top:3px;color:#fff;background:' +
        (!st ? '#999' : /selesai/i.test(st) ? '#2e9e44' : '#e68a00') + ';';
      return label;
    }));
  }

  function lanjut() {
    if (sibuk) return;
    const item = antreanStatus.shift();
    if (!item) return;
    const { box, url } = item;
    if (!box.isConnected) return lanjut();
    if (jembatanTolak) { box.textContent = TEKS_TOLAK; return lanjut(); }
    const lama = baca('erzapStatus:' + url);
    if (lama && Date.now() - lama.waktu < SIMPAN) { tampil(box, lama.daftar); return lanjut(); }
    if (Date.now() < (baca('erzapStatusBlokir') || 0)) { box.textContent = 'Diblokir server, coba nanti'; return lanjut(); }

    sibuk = true;
    const selesai = () => setTimeout(() => { sibuk = false; lanjut(); }, JEDA);
    const gagal = () => { box.textContent = 'Status gagal dimuat'; selesai(); };
    xfetch(url).then((res) => {
      if (res.error && /host tidak diizinkan/.test(res.error)) { jembatanTolak = true; box.textContent = TEKS_TOLAK; sibuk = false; return lanjut(); }
      if (res.status === 403) {
        tulis('erzapStatusBlokir', Date.now() + ISTIRAHAT); // berhenti meminta dulu
        box.textContent = 'Diblokir server, coba nanti';
        return selesai();
      }
      const doc = new DOMParser().parseFromString(res.text || '', 'text/html');
      // Satu nota bisa berisi beberapa unit, masing-masing punya status
      const daftar = [...doc.querySelectorAll('b')]
        .filter((b) => b.textContent.trim() === 'Status')
        .map((b) => (b.nextElementSibling ? b.nextElementSibling.textContent.trim() : ''));
      if (res.status !== 200 || !daftar.length) return gagal();
      tulis('erzapStatus:' + url, { waktu: Date.now(), daftar });
      tampil(box, daftar);
      selesai();
    }).catch(gagal);
  }

  const pengintai = new IntersectionObserver((entri) => {
    entri.filter((e) => e.isIntersecting).forEach((e) => {
      pengintai.unobserve(e.target);
      antreanStatus.push({ box: e.target, url: e.target.dataset.url });
    });
    lanjut();
  });

  function pasangStatus() {
    document.querySelectorAll('table tbody tr').forEach((tr) => {
      if (tr.querySelector('.erzap-status')) return;
      const noGr = (a) => Number((a.textContent.trim().match(/-GR(\d+)$/) || [0, 0])[1]);
      const links = [...tr.querySelectorAll('a')];
      const link = links
        .filter((a) => /^[A-Z]{2,}\d+-\d+(-[A-Z]+\d+)*$/.test(a.textContent.trim()))
        .sort((a, b) => noGr(b) - noGr(a))[0];
      const tanggal = (tr.textContent.match(/\d{2}-\d{2}-\d{4}/) || [])[0]; // Tanggal Terima
      if (!link || !tanggal) return;
      const box = document.createElement('div');
      box.className = 'erzap-status';
      box.style.cssText = 'margin-top:4px;font-size:11px;font-weight:600;line-height:1.3;width:0;min-width:100%;min-height:14px;text-align:left;white-space:normal;';
      const proses = links.find((a) => a.textContent.trim() === 'Proses Servis');
      (proses || link).closest('td').appendChild(box);
      if (document.documentElement.getAttribute('data-aistim-xfetch') !== '1') { box.textContent = TEKS_TOLAK; return; }
      box.textContent = '...';
      box.dataset.url = 'https://track.lacakservis.com/services/cek_status?kode_service=' +
        encodeURIComponent(link.textContent.trim()) + '&extra=' + tanggal;
      pengintai.observe(box);
    });
  }

  function pasangSemua() {
    if (bolehFitur('ikonWa') === true) pasang();
    if (bolehFitur('namaUnit') === true) pasangBarang();
    if (bolehFitur('statusServis') === true) pasangStatus();
  }

  pasangSemua();
  new MutationObserver(pasangSemua).observe(document.body, { childList: true, subtree: true });
})();
