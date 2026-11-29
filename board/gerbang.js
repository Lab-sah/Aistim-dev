// Gerbang tab baru: saklar "Board" dari popup Aistim Tool (chrome.storage.local, kunci "boardAktif").
//  - aktif (atau belum pernah diatur): memuat script.js Board
//  - nonaktif: tab dialihkan ke halaman kosong (about:blank); script.js tidak dimuat, tanpa permintaan jaringan
//  - bila penyimpanan gagal dibaca: Board tampil (gagal-terbuka)
// Manifest tidak bisa mematikan chrome_url_overrides, jadi tab baru tetap lewat halaman ini lalu dialihkan.
(function () {
  'use strict';
  const tampil = () => {
    document.documentElement.style.visibility = 'visible';
    const muat = () => {
      const s = document.createElement('script');
      s.src = 'script.js';
      document.body.appendChild(s);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', muat, { once: true });
    else muat();
  };
  let aktif = true;
  try {
    chrome.storage.local.get('boardAktif').then((r) => {
      aktif = r.boardAktif !== false;
      if (aktif) tampil(); else location.replace('about:blank');
    }, tampil);
  } catch (e) { tampil(); }
})();
