// ==UserScript==
// @name         ERZAP - Saldo Kasir
// @namespace    erzap-saldokasir
// @version      1.10.2
// @description  Menampilkan Kas/Bank dan saldo di bawah nama outlet (lebar kolom tetap) pada Daftar Data Kasir. Akses: private (role pusat).
// @match        https://*.erzap.com/kasirs*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  const rapih = (t) => (t || '').replace(/\s+/g, ' ').trim();

  // ====== HAK AKSES & FITUR (JSON) ======
  // public  = semua user. private = hanya role yang punya fitur itu ("*" = semua).
  // Fitur: saldoKasir (saldo Kas/Bank per outlet, tombol Refresh, popup Detail Transaksi).
  const AKSES_JSON = `{
    "public": [],
    "private": ["saldoKasir"],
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
      console.error('[saldokasir.js] AKSES_JSON tidak valid -> akses ditutup:', err.message);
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

  // Seluruh fitur dijalankan hanya bila diizinkan. Nama user kadang baru muncul belakangan: tunggu maks. 30 detik.
  function mulai() {
    const MAKS_BERSAMAAN = 2;
    const JEDA_ANTAR = 500; // jeda (milidetik) sebelum slot dipakai permintaan berikutnya, supaya server tidak dibebani
    const cache = new Map();   // url detail -> Promise data saldo
    const antrean = [];
    let aktif = 0;

    function jalankanAntrean() {
      while (aktif < MAKS_BERSAMAAN && antrean.length) {
        aktif++;
        antrean.shift()().finally(() => setTimeout(() => { aktif--; jalankanAntrean(); }, JEDA_ANTAR));
      }
    }

    async function ambilDetail(url) {
      const res = await fetch(url, { credentials: 'same-origin' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
      const tabel = [...doc.querySelectorAll('table')].find((t) => {
        const judul = [...t.querySelectorAll('th')].map((th) => th.textContent.trim());
        return judul.includes('Kas/Bank') && judul.includes('Saldo');
      });
      if (!tabel) throw new Error('Tabel saldo tidak ditemukan');
      return [...tabel.querySelectorAll('tbody tr')]
        .filter((tr) => tr.cells.length >= 3)
        .map((tr) => ({
          kas: tr.cells[1].textContent.trim(),
          saldo: tr.cells[2].textContent.trim(),
          link: tr.cells[2].querySelector('a'),
        }));
    }

    function ambilSaldo(url) {
      if (!cache.has(url)) {
        const janji = new Promise((ok, gagal) => {
          antrean.push(() => ambilDetail(url).then(ok, gagal));
          jalankanAntrean();
        });
        janji.catch(() => cache.delete(url));
        cache.set(url, janji);
      }
      return cache.get(url);
    }

    function isiKotak(kotak, url) {
      kotak.textContent = 'Memuat saldo…';
      return ambilSaldo(url).then((daftar) => {
        kotak.textContent = daftar.length ? '' : 'Belum ada Kas/Bank';
        daftar.forEach((d) => {
          const baris = document.createElement('div');
          // Nama kas di baris atas, saldo di bawahnya, supaya muat tanpa melebarkan kolom
          const nama = document.createElement('div');
          nama.textContent = d.kas;
          // Pakai link asli; kliknya ditangani popup di bawah
          const nilai = d.link ? document.importNode(d.link, true) : document.createElement('span');
          if (!d.link) nilai.textContent = d.saldo;
          nilai.style.fontWeight = '700';
          nilai.style.whiteSpace = 'nowrap';
          if (/-\s*\d|\(/.test(d.saldo)) nilai.style.color = '#d9363e';
          baris.append(nama, nilai);
          kotak.append(baris);
        });
      }).catch(() => {
        kotak.textContent = 'Saldo gagal dimuat. ';
        const ulang = document.createElement('a');
        ulang.href = '#';
        ulang.textContent = 'Coba lagi';
        ulang.addEventListener('click', (e) => { e.preventDefault(); isiKotak(kotak, url); });
        kotak.append(ulang);
      });
    }

    // Tombol Refresh Saldo di sebelah judul halaman
    function pasangTombol() {
      if (document.querySelector('.sk-refresh') || !document.querySelector('.sk-saldo')) return;
      const judul = [...document.querySelectorAll('h1,h2,h3')]
        .find((h) => h.textContent.trim().startsWith('Daftar Data Kasir'));
      if (!judul) return;
      const tombol = document.createElement('button');
      tombol.type = 'button';
      tombol.className = 'sk-refresh';
      tombol.textContent = '↻ Refresh Saldo';
      tombol.style.cssText = 'margin-left:14px;padding:5px 12px;font-size:13px;font-weight:600;line-height:1.4;vertical-align:middle;color:#fff;background:#3498db;border:0;border-radius:4px;cursor:pointer;';
      const info = document.createElement('span');
      info.style.cssText = 'margin-left:10px;font-size:12px;font-weight:400;color:#777;vertical-align:middle;';
      const jam = () => new Date().toLocaleTimeString('id-ID', { hour12: false });

      const muatUlang = async () => {
        tombol.disabled = true;
        tombol.style.opacity = '0.6';
        info.textContent = 'Memuat…';
        cache.clear();
        await Promise.all([...document.querySelectorAll('.sk-saldo')]
          .map((kotak) => isiKotak(kotak, kotak.dataset.url)));
        tombol.disabled = false;
        tombol.style.opacity = '1';
        info.textContent = 'Diperbarui ' + jam();
      };
      tombol.addEventListener('click', muatUlang);
      judul.append(tombol, info);

      // Waktu muat pertama
      Promise.allSettled([...cache.values()]).then(() => {
        if (!info.textContent) info.textContent = 'Diperbarui ' + jam();
      });
    }

    function proses() {
      document.querySelectorAll('table.dataTable').forEach((tabel) => {
        const kepala = [...tabel.querySelectorAll('thead th')];
        const kolom = kepala.findIndex((th) => th.textContent.trim() === 'Outlet');
        if (kolom < 0) return;
        tabel.querySelectorAll('tbody tr').forEach((tr) => {
          const sel = tr.cells[kolom];
          if (!sel || sel.querySelector('.sk-saldo')) return;
          const lihat = [...tr.querySelectorAll('a[href]')]
            .find((a) => /^\/kasirs\/\d+$/.test(a.getAttribute('href')));
          if (!lihat) return;
          const kotak = document.createElement('div');
          kotak.className = 'sk-saldo';
          kotak.dataset.url = lihat.getAttribute('href');
          // width:0 + min-width:100% = teks saldo mengikuti lebar kolom, tidak melebarkannya
          kotak.style.cssText = 'width:0;min-width:100%;white-space:normal;margin-top:4px;font-size:12px;color:#555;';
          sel.append(kotak);
          isiKotak(kotak, kotak.dataset.url);
        });
      });
      pasangTombol();
    }

    // Klik nominal saldo -> Detail Transaksi tampil sebagai popup responsif
    const CSS_POPUP = `
      .sk-popup{position:fixed;inset:0;z-index:2147483000;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;animation:sk-muncul .18s ease-out}
      .sk-popup *{box-sizing:border-box}
      .sk-kotak{width:100%;max-width:1200px;height:100%;background:#fff;border-radius:14px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 24px 60px rgba(0,0,0,.35);animation:sk-naik .2s ease-out}
      .sk-atas{display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px;padding:12px 16px;background:linear-gradient(135deg,#2980b9,#3498db);color:#fff}
      .sk-judul{flex:1 1 220px;min-width:0}
      .sk-judul b{display:block;font-size:16px;line-height:1.3}
      .sk-judul span{font-size:13px;opacity:.9}
      .sk-aksi{display:flex;gap:8px;margin-left:auto}
      .sk-aksi button{border:1px solid rgba(255,255,255,.45);background:rgba(255,255,255,.14);color:#fff;border-radius:8px;padding:7px 12px;font-size:13px;font-weight:600;line-height:1.2;cursor:pointer}
      .sk-aksi button:hover{background:rgba(255,255,255,.3)}
      .sk-ringkas{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;padding:12px 16px;background:#f8fafc;border-bottom:1px solid #e2e8f0}
      .sk-ringkas:empty{display:none}
      .sk-kartu{min-width:0;padding:10px 14px;background:#fff;border:1px solid #e2e8f0;border-left:4px solid var(--warna);border-radius:10px}
      .sk-kartu span{display:block;font-size:12px;color:#64748b}
      .sk-kartu b{display:block;font-size:18px;color:var(--warna);overflow-wrap:anywhere}
      .sk-kartu.sk-bisa{cursor:pointer}
      .sk-kartu small{display:block;font-size:11px;color:#94a3b8}
      .sk-kartu.sk-bisa:hover{background:#f1f5f9}
      .sk-kartu.sk-aktif,.sk-kartu.sk-aktif:hover{border-color:var(--warna);background:#fefce8;box-shadow:0 0 0 1px var(--warna) inset}
      .sk-isi{position:relative;flex:1;min-height:0}
      .sk-isi iframe{width:100%;height:100%;border:0;display:block}
      .sk-muat{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:10px;background:#fff;color:#64748b;font-size:14px}
      .sk-muat i{width:22px;height:22px;border:3px solid #dbeafe;border-top-color:#3498db;border-radius:50%;animation:sk-putar .8s linear infinite}
      @keyframes sk-putar{to{transform:rotate(360deg)}}
      @keyframes sk-muncul{from{opacity:0}}
      @keyframes sk-naik{from{transform:translateY(14px);opacity:0}}
      @media (max-width:700px){.sk-popup{padding:0}.sk-kotak{border-radius:0}.sk-aksi{width:100%}.sk-aksi button{flex:1;padding:8px 4px}.sk-ringkas{grid-template-columns:repeat(2,1fr);gap:6px;padding:8px}.sk-kartu{padding:6px 8px}.sk-kartu b{font-size:13px}}
    `;

    // Gaya untuk isi halaman detail (di dalam popup). Hanya layar, hasil print tetap asli.
    const CSS_ISI = `@media screen{
      html,body,#wrapper,#container,#content_table_data_jurnal_detail{width:auto!important;min-width:0!important;max-width:none!important;height:auto!important;margin:0!important;padding:0!important;overflow:visible!important;background:#fff!important;border:0!important;box-shadow:none!important;float:none!important}
      #container>h1,#container>div:not([id]){display:none!important}
      table.table{width:100%!important;margin:0!important;font-size:13px;border-collapse:separate;border-spacing:0}
      table.table th{position:sticky;top:0;z-index:2;background:#f1f5f9!important;color:#334155;padding:10px 8px!important;border-bottom:2px solid #cbd5e1!important;white-space:nowrap}
      table.table td{padding:8px!important;vertical-align:top}
      table.table tbody tr:hover td{background:#eff6ff!important}
      table.table td:nth-child(5),table.table td:nth-child(6),table.table td:nth-child(7){white-space:nowrap;text-align:right}
      table.table[data-saring="debit"] tr:not(.sk-debit):not(:has(th)){display:none!important}
      table.table[data-saring="kredit"] tr:not(.sk-kredit):not(:has(th)){display:none!important}
      table.table[data-saring="nol"] tr:not(.sk-nol):not(:has(th)){display:none!important}
    }
    @media screen and (max-width:760px){
      html,body{background:#f1f5f9!important}
      table.table,table.table tbody,table.table tfoot{display:block;border:0!important}
      table.table thead,table.table tr:has(th){display:none}
      table.table tr{display:grid;grid-template-columns:1fr 1fr;gap:2px 10px;margin:8px;padding:10px 12px;background:#fff;border:1px solid #e2e8f0;border-radius:10px}
      table.table td{display:block;border:0!important;padding:2px 0!important;background:none!important;text-align:left!important;white-space:normal!important;min-width:0;overflow-wrap:anywhere}
      table.table td:empty{display:none}
      table.table tr:not(:has(td[colspan])) td:nth-child(1){display:none}
      table.table tr:not(:has(td[colspan])) td:nth-child(2){font-weight:700}
      table.table tr:not(:has(td[colspan])) td:nth-child(3){text-align:right!important;color:#64748b}
      table.table tr:not(:has(td[colspan])) td:nth-child(4){display:none}
      table.table tr:not(:has(td[colspan])) td:nth-child(5){grid-column:2;grid-row:2;text-align:right!important;font-weight:700}
      table.table tr:not(:has(td[colspan])) td:nth-child(5)::before{content:'Saldo ';font-weight:400;color:#64748b}
      table.table tr:not(:has(td[colspan])) td:nth-child(6):not(:empty){grid-column:1;grid-row:2;color:#15803d;font-weight:700}
      table.table tr:not(:has(td[colspan])) td:nth-child(6):not(:empty)::before{content:'+ '}
      table.table tr:not(:has(td[colspan])) td:nth-child(7):not(:empty){grid-column:1;grid-row:2;color:#dc2626;font-weight:700}
      table.table tr:not(:has(td[colspan])) td:nth-child(7):not(:empty)::before{content:'− '}
      table.table tr:not(:has(td[colspan])) td:nth-child(8){grid-column:1/-1;grid-row:3;color:#475569}
      table.table tr:has(td[colspan]){font-weight:700;background:#eff6ff}
      table.table tr:has(td[colspan]):has(td:nth-child(4):last-child) td:nth-child(1){grid-column:1/-1}
      table.table tr:has(td[colspan]):has(td:nth-child(4):last-child) td:nth-child(2){color:#15803d}
      table.table tr:has(td[colspan]):has(td:nth-child(4):last-child) td:nth-child(2)::before{content:'Debit: '}
      table.table tr:has(td[colspan]):has(td:nth-child(4):last-child) td:nth-child(3){color:#dc2626;text-align:right!important}
      table.table tr:has(td[colspan]):has(td:nth-child(4):last-child) td:nth-child(3)::before{content:'Kredit: '}
    }`;

    let tutupPopup = null;

    // Kartu ringkasan. Debit, Kredit, dan Posisi Saldo 0 bisa diklik untuk menyaring transaksinya
    function isiRingkasan(doc, wadah) {
      const tabel = doc.querySelector('table.table');
      if (!tabel) return;
      const baris = [...tabel.querySelectorAll('tr')];
      const cari = (label) => baris.find((tr) => tr.cells[0] && tr.cells[0].textContent.trim() === label);
      const total = cari('Sub Total');
      const akhir = cari('Saldo Akhir');
      const angka = (sel) => Number(sel.textContent.replace(/[^\d.-]/g, ''));
      // Baris transaksi saja (Saldo Awal dan baris total tidak ikut)
      const transaksi = baris.filter((tr) => tr.cells.length === 8
        && /^\d+$/.test(tr.cells[0].textContent.trim()));
      const saringan = {
        debit: (tr) => angka(tr.cells[5]) !== 0,
        kredit: (tr) => angka(tr.cells[6]) !== 0,
        nol: (tr) => angka(tr.cells[4]) === 0,
      };
      const jumlah = {};
      Object.entries(saringan).forEach(([kunci, cocok]) => {
        jumlah[kunci] = transaksi.filter((tr) => tr.classList.toggle('sk-' + kunci, cocok(tr))).length;
      });

      wadah.textContent = '';
      const daftar = [];
      const tandai = () => daftar.forEach(({ kunci, kartu, ket }) => {
        const aktif = tabel.dataset.saring === kunci;
        kartu.classList.toggle('sk-aktif', aktif);
        ket.textContent = jumlah[kunci] + ' transaksi · ' + (aktif ? 'klik untuk semua' : 'klik untuk lihat');
      });
      const buat = (label, nilai, warna, kunci) => {
        const kartu = el('div', 'sk-kartu');
        kartu.style.setProperty('--warna', warna);
        kartu.append(el('span', '', label), el('b', '', nilai));
        wadah.append(kartu);
        if (!kunci || !jumlah[kunci]) return;
        const ket = el('small');
        kartu.append(ket);
        kartu.classList.add('sk-bisa');
        kartu.addEventListener('click', () => {
          tabel.dataset.saring = tabel.dataset.saring === kunci ? '' : kunci;
          tandai();
          doc.defaultView.scrollTo(0, 0);
        });
        daftar.push({ kunci, kartu, ket });
      };
      if (akhir) buat('Saldo Akhir', akhir.cells[1].textContent.trim(), '#2563eb');
      if (total) {
        buat('Debit (masuk)', total.cells[1].textContent.trim(), '#15803d', 'debit');
        buat('Kredit (keluar)', total.cells[2].textContent.trim(), '#dc2626', 'kredit');
        buat('Posisi Saldo 0', jumlah.nol + ' kali', '#d97706', 'nol');
      }
      tandai();
    }

    function el(tag, kelas, teks) {
      const e = document.createElement(tag);
      if (kelas) e.className = kelas;
      if (teks) e.textContent = teks;
      return e;
    }

    function bukaPopup(url, info) {
      if (tutupPopup) tutupPopup();
      if (!document.getElementById('sk-gaya')) {
        const gaya = el('style');
        gaya.id = 'sk-gaya';
        gaya.textContent = CSS_POPUP;
        document.head.append(gaya);
      }
      const latar = el('div', 'sk-popup');
      const kotak = el('div', 'sk-kotak');
      const atas = el('div', 'sk-atas');
      const judul = el('div', 'sk-judul');
      const nama = el('b', '', 'Detail Transaksi');
      judul.append(nama, el('span', '', info));
      const aksi = el('div', 'sk-aksi');
      const tombol = (teks, judulTombol, kerja) => {
        const b = el('button', '', teks);
        b.type = 'button';
        b.title = judulTombol;
        b.addEventListener('click', kerja);
        aksi.append(b);
      };
      const ringkas = el('div', 'sk-ringkas');
      const isi = el('div', 'sk-isi');
      const bingkai = el('iframe');
      const muat = el('div', 'sk-muat');
      muat.append(el('i'), el('span', '', 'Memuat transaksi…'));

      const tekan = (e) => { if (e.key === 'Escape') tutup(); };
      const gulir = document.body.style.overflow;
      function tutup() {
        latar.remove();
        document.removeEventListener('keydown', tekan);
        document.body.style.overflow = gulir;
        tutupPopup = null;
      }
      tutupPopup = tutup;

      tombol('↓ Terbaru', 'Lompat ke transaksi paling bawah', () => {
        const w = bingkai.contentWindow;
        w.scrollTo(0, w.document.documentElement.scrollHeight);
      });
      tombol('⎙ Print', 'Print', () => bingkai.contentWindow.print());
      tombol('↗ Tab baru', 'Buka di tab baru', () => window.open(url, '_blank'));
      tombol('✕ Tutup', 'Tutup (Esc)', tutup);

      bingkai.addEventListener('load', () => {
        const doc = bingkai.contentDocument;
        muat.remove();
        if (!doc) return;
        const h1 = doc.querySelector('#container>h1');
        // Kalau bukan halaman detail (mis. sesi habis), tampilkan apa adanya
        if (doc.querySelector('#content_table_data_jurnal_detail')) {
          const gaya = doc.createElement('style');
          gaya.textContent = CSS_ISI;
          doc.head.append(gaya);
          if (h1) nama.textContent = h1.textContent.trim();
          isiRingkasan(doc, ringkas);
          // Ikut diperbarui kalau isi tabel berubah (mis. Muat Lebih Banyak)
          new MutationObserver(() => isiRingkasan(doc, ringkas))
            .observe(doc.querySelector('#content_table_data_jurnal_detail'), { childList: true, subtree: true, characterData: true });
        }
        doc.addEventListener('keydown', tekan);
      });
      latar.addEventListener('click', (e) => { if (e.target === latar) tutup(); });
      document.addEventListener('keydown', tekan);

      bingkai.src = url;
      atas.append(judul, aksi);
      isi.append(bingkai, muat);
      kotak.append(atas, ringkas, isi);
      latar.append(kotak);
      document.body.style.overflow = 'hidden';
      document.body.append(latar);
    }

    document.addEventListener('click', (e) => {
      const link = e.target.closest('.sk-saldo a[href*="table_data_jurnal_detail"]');
      if (!link || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      e.stopPropagation();
      const kas = link.previousElementSibling ? link.previousElementSibling.textContent : '';
      bukaPopup(link.getAttribute('href'), kas + ' · Saldo ' + link.textContent.trim());
    }, true);

    let jeda;
    new MutationObserver(() => {
      clearTimeout(jeda);
      jeda = setTimeout(proses, 200);
    }).observe(document.body, { childList: true, subtree: true });
    proses();
  }

  let percobaan = 0;
  (function tunggu() {
    if (namaUser()) {
      if (bolehFitur('saldoKasir')) mulai();
      return;
    }
    if (++percobaan < 60) setTimeout(tunggu, 500);
  })();
})();
