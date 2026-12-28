// ==UserScript==
// @name         Erzap - Kelola Servis v2
// @namespace    erzap.wapelanggan
// @version      2.1.2
// @description  Ikon WhatsApp di sebelah telp pelanggan
// @match        https://*.erzap.com/servis_elektroniks/*
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  // ====================== HAK AKSES (JSON) ======================
  // public  = semua user. private = hanya role yang punya fitur itu ("*" = semua fitur).
  // Fitur: ikonWa (ikon WhatsApp telp).
  // Nama dicocokkan dengan #info_kasir sebagai potongan teks (tanpa membedakan huruf besar/kecil).
  // JSON salah -> akses ditutup. Hanya tampilan, bukan pengamanan.
  const AKSES_JSON = `{
    "public": ["ikonWa"],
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

  function pasangSemua() {
    if (bolehFitur('ikonWa') === true) pasang();
  }

  pasangSemua();
  new MutationObserver(pasangSemua).observe(document.body, { childList: true, subtree: true });
})();
