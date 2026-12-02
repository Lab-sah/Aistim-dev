// ==UserScript==
// @name         ERZAP Uppercase Semua Input
// @namespace    partdistro.erzap
// @version      2.5.0
// @description  Semua input text & textarea otomatis HURUF BESAR saat diketik / paste
// @match        https://*.erzap.com/*
// @match        https://erzap.com/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  // ====== HAK AKSES & FITUR (JSON) ======
  // "public"  -> fitur yang boleh dipakai SEMUA user.
  // "private" -> fitur yang HANYA boleh dipakai role yang punya fitur itu (atau "*" = semua). Nama fitur: uppercase.
  // "role"    -> "nama" = teks yang dicocokkan dengan #info_kasir (tanpa membedakan huruf besar/kecil, cukup sebagian nama),
  //              "fitur" = fitur private yang boleh dipakai role itu.
  // Saat ini "uppercase" ada di "public" (semua user). Untuk membatasi: pindahkan "uppercase" ke "private" lalu isi "role".
  // Catatan: ini hanya pengaturan tampilan di browser, BUKAN pengamanan.
  // Jika JSON salah ketik, akses ditutup (uppercase tidak aktif untuk siapa pun).
  const AKSES_JSON = `{
    "public": ["uppercase"],
    "private": [],
    "role": {
      "pusat": {
        "nama": ["SURYO", "SENTOT", "PUGUH", "DIMAS", "MANAJEMEN PUSAT"],
        "fitur": ["*"]
      }
    }
  }`;
  const rapihNama = (t) => (t || '').replace(/\s+/g, ' ').trim();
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
      console.error('[uppercase.js] AKSES_JSON tidak valid -> akses ditutup:', err.message);
      return { public: [], role: [] };
    }
  }
  const AKSES = bacaAkses();
  // Cadangan bila #info_kasir tidak ada: elemen daun berpola "NAMA (JABATAN)", mis. "SENTOT ARI HANDOKO (STAF IT)"
  const RE_LABEL_USER = /^[A-Z][A-Z.' -]{2,60}\([^()]{2,40}\)$/;
  function namaUser() {
    const kasir = document.getElementById('info_kasir');
    if (kasir) return rapihNama(kasir.textContent).toLowerCase();
    for (const e of document.querySelectorAll('label, a, span, div, button')) {
      if (e.children.length) continue;
      const t = rapihNama(e.textContent);
      if (RE_LABEL_USER.test(t)) return t.toLowerCase();
    }
    return '';
  }
  // true = boleh, false = tidak boleh, null = nama kasir belum terbaca (nama bisa dimuat belakangan)
  function cekAkses(fitur) {
    if (AKSES.public.indexOf(fitur) !== -1) return true;
    const n = namaUser();
    if (!n) return null;
    for (const r of AKSES.role) {
      if (r.nama.some((u) => n.indexOf(u.toLowerCase()) !== -1)) return r.fitur.indexOf('*') !== -1 || r.fitur.indexOf(fitur) !== -1;
    }
    return false;
  }

  // Halaman yang dijalankan uppercase: awal path URL (tanpa domain, tanpa ?query). Berlaku untuk semua subdomain erzap.com.
  // Contoh: '/pelanggans' = daftar pelanggan dan halaman di bawahnya (/pelanggans/12). '/servis_elektroniks/new' = form servis baru.
  // Tambah / hapus baris untuk mengatur halaman yang jalan. Daftar kosong = semua halaman.
  const HALAMAN = [
    '/servis_elektroniks/new',
    '/pelanggans',
  ];
  function halamanCocok() {
    if (!HALAMAN.length) return true;
    const p = location.pathname.replace(/\/+$/, '');
    return HALAMAN.some((h) => p === h || p.indexOf(h + '/') === 0);
  }
  // Tandai <html> supaya tampilan huruf besar (CSS) hanya aktif di halaman yang cocok, juga setelah pindah halaman tanpa reload
  function perbarui() {
    if (halamanCocok()) document.documentElement.setAttribute('data-uppercase-on', '1');
    else document.documentElement.removeAttribute('data-uppercase-on');
  }

  // Field yang dikecualikan (tambahkan sesuai kebutuhan): cocok ke id / name / class
  const EXCLUDE_PATTERN = /pass|email|e-mail|url|website|username|user_name|login|token|search|cari|captcha|kode_verif/i;

  function isTarget(el) {
    if (!el || !el.tagName) return false;
    perbarui();
    if (!halamanCocok()) return false;
    const tag = el.tagName;
    if (tag === 'TEXTAREA') {
      /* lanjut */
    } else if (tag === 'INPUT') {
      if ((el.type || 'text').toLowerCase() !== 'text') return false; // hanya type=text
    } else {
      return false;
    }
    if (el.readOnly || el.disabled) return false;
    if (el.hasAttribute('data-no-upper')) return false;
    if (EXCLUDE_PATTERN.test((el.id || '') + ' ' + (el.name || ''))) return false;
    return true;
  }

  function toUpper(el) {
    const old = el.value;
    const up = old.toUpperCase();
    if (old === up) return;
    let s = null, e = null;
    try { s = el.selectionStart; e = el.selectionEnd; } catch (_) {}
    el.value = up;
    if (s !== null) { try { el.setSelectionRange(s, e); } catch (_) {} }
  }

  function mulai() {
  ['input', 'change', 'blur', 'paste'].forEach(function (evt) {
    document.addEventListener(evt, function (ev) {
      const el = ev.target;
      if (!isTarget(el)) return;
      if (evt === 'paste') {
        setTimeout(function () { toUpper(el); }, 0);
      } else {
        toUpper(el);
      }
    }, true);
  });

  // Saat form disimpan: semua field target di form itu dipastikan huruf besar (nilai asli, bukan hanya tampilan),
  // termasuk yang terisi lewat script lain / otomatis tanpa diketik.
  document.addEventListener('submit', function (ev) {
    const form = ev.target;
    if (!form || !form.elements) return;
    [].forEach.call(form.elements, function (el) {
      if (isTarget(el)) toUpper(el);
    });
  }, true);

  // Tampilan huruf besar untuk semua field text (kecuali yang dikecualikan lewat atribut)
  const style = document.createElement('style');
  style.textContent = 'html[data-uppercase-on] input[type="text"]:not([data-no-upper]), html[data-uppercase-on] textarea:not([data-no-upper]) { text-transform: uppercase; }';
  document.head.appendChild(style);
  perbarui();
  ['popstate', 'turbolinks:load', 'turbo:load', 'pageshow'].forEach(function (evt) { window.addEventListener(evt, perbarui); document.addEventListener(evt, perbarui); });
  }

  // Aktif hanya untuk yang punya fitur "uppercase". Nama kasir bisa dimuat belakangan, jadi selama nama belum
  // terbaca (null) dicoba lagi; setelah diputuskan (boleh / tidak) pemeriksaan berhenti.
  function coba() {
    const akses = cekAkses('uppercase');
    if (akses === null) return false;
    if (akses) mulai();
    return true;
  }
  if (!coba()) {
    const t0 = Date.now();
    const iv = setInterval(() => {
      if (coba() || Date.now() - t0 > 30000) clearInterval(iv);
    }, 300);
  }
})();
