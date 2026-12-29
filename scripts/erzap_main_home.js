// ==UserScript==
// @name         Erzap - Main Home
// @namespace    http://tampermonkey.net/
// @version      1.31.0
// @description  Home: tombol menu tambahan (Lihat stok, Data PO, Proses Pesanan, Smart Repair, Neraca, Transfer Kas/Bank, Kirim Barang, Data Hutang, Data Piutang, Lihat Saldo, Beban Baru, Transaksi Kas, Data Retur Pembelian, Data Retur Penjualan, Data Pesanan Pembelian, Data Pesanan Penjualan, Cek Saldo Kasir, LOG Hitung Kas) dan tombol Detail (popup) di kartu Penjualan + Servis, Beban, Dana Masuk, Dana Keluar.
// @match        https://*.erzap.com/*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=erzap.com
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    if (window.top !== window) return;
    if (/[?&]layout=/.test(location.search) || /\/nota/i.test(location.pathname)) return;
    if (document.querySelector('input[type="password"]')) return;
    if (location.pathname !== '/') return;
    if (window.__aistimHome) return;
    window.__aistimHome = true;
    console.log('[erzap_main_home.js] v1.31.0 aktif di ' + location.pathname);

    const rapih = (t) => (t || '').replace(/\s+/g, ' ').trim();

    // ====== HAK AKSES & FITUR (JSON) ======
    // public  = semua user. private = hanya role yang punya fitur itu ("*" = semua).
    // Fitur: tombolMenu (tombol menu tambahan di beranda), detailKartu (tombol Detail di kartu dashboard).
    const AKSES_JSON = `{
        "public": ["tombolMenu", "detailKartu"],
        "private": [],
        "role": {
            "pusat": {
                "nama": ["SURYO", "SENTOT", "PUGUH", "DIMAS", "MANAJEMEN PUSAT"],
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
                role: Object.keys(role).map(k => {
                    const r = role[k] || {};
                    return {
                        nama: Array.isArray(r.nama) ? r.nama.map(String) : [],
                        fitur: Array.isArray(r.fitur) ? r.fitur.map(String) : [],
                    };
                }),
            };
        } catch (err) {
            console.error('[erzap_main_home.js] AKSES_JSON tidak valid -> akses ditutup:', err.message);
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

    // ====== TOMBOL MENU BERANDA ======
    if (bolehFitur('tombolMenu')) {
      const EXTRA = [
        { after: 'Produk',       icon: 'fa-archive',        text: 'Lihat stok',        href: '/produk_gudangs/lihat_stok/new' },
        { after: 'Pembelian',    icon: 'fa-file-text',      text: 'Data PO',           href: '/pemesanans' },
        { after: 'Penjualan',    icon: 'fa-check-square-o', text: 'Proses Pesanan',    href: '/pesanan_penjualans/index_proses_pesanan_start/new' },
        { after: 'POS',          icon: 'fa-wrench',         text: 'Smart Repair',      href: '/servis_elektroniks/new' },
        { after: 'Laba Rugi',    icon: 'fa-balance-scale',  text: 'Neraca',            href: '/laporans/neraca/new' },
        { after: 'Hitung Kas',   icon: 'fa-exchange',       text: 'Transfer Kas/Bank', href: '/jurnals/form_transfer_kas_bank/new' },
        // Baris ke-3 (di bawah baris Lihat stok dst.), urutan kolom 1..6
        { after: 'Lihat stok',        icon: 'fa-truck',          text: 'Kirim Barang',    href: '/pemindahan_barangs/new' },
        { after: 'Data PO',           icon: 'fa-money',          text: 'Data Hutang',     href: '/main/index_hutang/new' },
        { after: 'Proses Pesanan',    icon: 'fa-credit-card',    text: 'Data Piutang',    href: '/main/index_piutang/new' },
        { after: 'Smart Repair',      icon: 'fa-university',     text: 'Lihat Saldo',     href: '/jurnals/perkiraan_saldo/new' },
        { after: 'Neraca',            icon: 'fa-plus-circle',    text: 'Beban Baru',      href: '/jurnals/transaksi_beban/new' },
        { after: 'Transfer Kas/Bank', icon: 'fa-exchange',       text: 'Transaksi Kas',   href: '/jurnals/index_transaksi_kas/new' },
        // Baris ke-4 (dulu di detailtransaksi.user.js), urutan kolom 1..6
        { after: 'Kirim Barang',   icon: 'fa-reply',         text: 'Data Retur Pembelian',   href: '/pengembalian_barangs' },
        { after: 'Data Hutang',    icon: 'fa-undo',          text: 'Data Retur Penjualan',   href: '/retur_penjualans' },
        { after: 'Data Piutang',   icon: 'fa-shopping-cart', text: 'Data Pesanan Pembelian', href: '/pemesanans' },
        { after: 'Lihat Saldo',    icon: 'fa-shopping-bag',  text: 'Data Pesanan Penjualan', href: '/pesanan_penjualans' },
        { after: 'Beban Baru',     icon: 'fa-calculator',    text: 'Cek Saldo Kasir',        href: '/kasirs' },
        { after: 'Transaksi Kas',  icon: 'fa-history',       text: 'LOG Hitung Kas',         href: '/perkiraans/log_hitung_saldo_kas/new' }
      ];
      const ALL_TILES = ['Produk', 'Pembelian', 'Penjualan', 'POS', 'Laba Rugi', 'Hitung Kas',
        'Lihat stok', 'Data PO', 'Proses Pesanan', 'Smart Repair', 'Neraca', 'Transfer Kas/Bank',
        'Kirim Barang', 'Data Hutang', 'Data Piutang', 'Lihat Saldo', 'Beban Baru', 'Transaksi Kas',
        'Data Retur Pembelian', 'Data Retur Penjualan', 'Data Pesanan Pembelian', 'Data Pesanan Penjualan', 'Cek Saldo Kasir', 'LOG Hitung Kas'];
      const LABEL_PANJANG = ['Transfer Kas/Bank', 'Data Retur Pembelian', 'Data Retur Penjualan', 'Data Pesanan Pembelian', 'Data Pesanan Penjualan'];
      const findLink = (text) =>
        [...document.querySelectorAll('a')].find(a => a.querySelector('span')?.textContent.trim() === text);
      function addButtons() {
        EXTRA.forEach(item => {
          const id = 'erzap-btn-' + item.text.toLowerCase().replace(/[^a-z]+/g, '-');
          if (document.getElementById(id)) return;
          const anchor = findLink(item.after);
          if (!anchor) return;
          const panel = anchor.closest('.panel');
          if (!panel) return;
          const clone = panel.cloneNode(true);
          const a = clone.querySelector('a');
          a.id = id;
          a.href = item.href;
          a.querySelector('i').className = 'fa ' + item.icon;
          a.querySelector('span').textContent = item.text;
          panel.insertAdjacentElement('afterend', clone);
        });
      }
      function normalizeTiles() {
        ALL_TILES.forEach(t => {
          const a = findLink(t);
          if (!a) return;
          const panel = a.closest('.panel');
          const body = panel.querySelector('.panel-body');
          body.style.cssText = 'height:98px;box-sizing:border-box;padding:0 6px;overflow:hidden;display:flex;align-items:center;justify-content:center;';
          a.style.cssText = 'display:flex;flex-direction:column;align-items:center;justify-content:center;width:100%;height:100%;text-align:center;';
          const s = a.querySelector('span');
          if (LABEL_PANJANG.indexOf(t) !== -1) {
            s.style.cssText = 'font-size:13px;line-height:16px;white-space:normal;word-break:break-word;display:block;margin-top:4px;padding:0 4px;';
          } else {
            s.style.cssText = 'font-size:14px;line-height:20px;white-space:nowrap;display:block;margin-top:4px;';
          }
          a.querySelector('i').style.fontSize = '25px';
        });
      }
      const idTombol = (item) => 'erzap-btn-' + item.text.toLowerCase().replace(/[^a-z]+/g, '-');
      const adaYangKurang = () => !!findLink('Produk') && EXTRA.some(item => !document.getElementById(idTombol(item)));
      function run() { addButtons(); normalizeTiles(); }
      run();
      // Dashboard bisa dirender terlambat / dirender ulang: pasang ulang tombol yang hilang (debounce 400 ms)
      let tunda = null;
      new MutationObserver(() => {
        if (tunda) return;
        tunda = setTimeout(() => { tunda = null; if (adaYangKurang()) run(); }, 400);
      }).observe(document.body, { childList: true, subtree: true });
      document.addEventListener('click', () => {
        setTimeout(() => { if (adaYangKurang()) run(); }, 300);
      }, true);
    }

    // ====== TOMBOL DETAIL DI KARTU DASHBOARD (dari detailtransaksi.user.js v1.58.0) ======
    if (bolehFitur('detailKartu')) {
    const VERSI = '1.58.0'; // versi asal detailtransaksi.user.js

      const LINK = 'a[href*="table_data_transaksi_hari_ini"][href*="target=0"]';

      // CSS responsif untuk halaman di dalam panel
      const CSS = `
        html, body { min-width: 0 !important; }
        .wrapper, .container, #container { width: auto !important; max-width: 100% !important; min-width: 0 !important; margin: 0 !important; }
        .container { padding: 10px !important; }
        .thi_kartu_grid { display: grid !important; grid-template-columns: repeat(3, minmax(0, 1fr)) !important; gap: 8px !important; }
        .thi_kartu { min-width: 0 !important; margin: 0 !important; }
        .thi_kartu_nilai { font-size: 18px !important; overflow-wrap: anywhere; }
        .thi_bilah, .thi_bilah_kiri, .thi_bilah > *, .thi_tab { flex-wrap: wrap !important; gap: 6px; }
        #content_table_data_jurnal_detail { overflow-x: auto; }
        @media (max-width: 1200px) {
          .thi_wrap table { width: 100% !important; }
          .thi_wrap td, .thi_wrap th { padding-left: 6px !important; padding-right: 6px !important; font-size: 12px !important; }
        }
        /* desktop: teks panjang turun baris, tabel tidak melebar keluar popup */
        @media (min-width: 601px) {
          .thi_wrap td, .thi_wrap th { white-space: normal !important; }
          .thi_wrap td:last-child, .thi_wrap th:last-child { white-space: nowrap !important; }
          .container { padding-bottom: 0 !important; }
        }
        /* layar HP: tiap baris tabel jadi kartu */
        @media (max-width: 600px) {
          .container { padding: 6px !important; }
          h1 { font-size: 18px !important; }
          .thi_kartu_grid { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
          .thi_kartu { padding: 8px !important; }
          .thi_kartu_nilai { font-size: 14px !important; }
          .thi_wrap table, .thi_wrap tbody { display: block !important; width: 100% !important; }
          .thi_wrap thead { display: none !important; }
          .thi_wrap tbody tr:not([style*="none"]):not(.hidden) { display: flex !important; flex-wrap: wrap; align-items: center; border-bottom: 1px solid #ddd; padding: 6px 4px; }
          .thi_wrap tbody td { display: block !important; border: 0 !important; padding: 1px 4px !important; white-space: normal !important; background: transparent !important; }
          .thi_wrap tbody td:first-child:not(:last-child) { display: none !important; }
          .thi_wrap tbody td:nth-child(2):not(:last-child) { order: -2; flex: 1; }
          .thi_wrap tbody td:last-child { order: -1; text-align: right; }
          .thi_wrap tbody tr::after { content: ''; order: -1; width: 100%; }
        }
      `;

      // desktop: hanya isi tabel yang di-scroll, ringkasan dan tab tetap di tempat
      function aturScroll(frame) {
        const w = frame.contentWindow;
        const d = w.document;
        const fit = () => {
          const box = [...d.querySelectorAll('.thi_tabel_bungkus')].find(b => b.offsetParent);
          if (!box) return;
          if (w.innerWidth <= 600) { // di HP tetap scroll biasa
            box.style.maxHeight = box.style.overflow = '';
            return;
          }
          const tinggi = Math.max(220, w.innerHeight - (box.getBoundingClientRect().top + w.scrollY) - 28) + 'px';
          if (box.style.maxHeight !== tinggi) {
            box.style.maxHeight = tinggi;
            box.style.overflow = 'auto';
          }
        };
        // halaman asli memuat baris berikutnya saat window di-scroll, jadi teruskan sinyalnya
        d.addEventListener('scroll', e => {
          const b = e.target;
          if (b.classList && b.classList.contains('thi_tabel_bungkus') && b.scrollTop + b.clientHeight >= b.scrollHeight - 120) {
            w.dispatchEvent(new w.Event('scroll'));
          }
        }, true);
        d.addEventListener('click', () => setTimeout(fit, 150));
        w.addEventListener('resize', fit);
        new w.MutationObserver(fit).observe(d.body, { childList: true, subtree: true });
        fit();
      }

      // tab Riwayat (daftar transaksi) dan Analisa (angka dari halaman yang sama)
      function pasangTab(ov) {
        const box = ov.querySelector('#dt-box');
        const frame = ov.querySelector('#dt-frame');
        const bar = document.createElement('div');
        bar.style.cssText = 'display:flex;border-bottom:1px solid #ddd;background:#f7f7f7';
        const isi = document.createElement('div');
        isi.style.cssText = 'flex:1;position:relative;min-height:0';
        const grafik = document.createElement('div');
        grafik.style.cssText = 'position:absolute;inset:0;overflow:auto;background:#fff;padding:14px;display:none;color:#444;font-size:13px';
        const waktu = document.createElement('div');
        waktu.style.cssText = 'height:calc(min(760px,100vh - 24px) - 170px);min-height:320px;overflow-x:auto';
        let janji = null; // hasil ambil transaksi
        let pelapor = () => {};
        let nomorSemua = 0;
        let outletGrafik = []; // outlet yang diceklis di grafik
        const perOutletCache = new Map();
        let namaDipilih = '';
        box.insertBefore(bar, frame);
        box.insertBefore(isi, frame);
        frame.style.cssText = 'width:100%;height:100%;border:0;display:block';

        function el(tag, css, teks) {
          const e = document.createElement(tag);
          e.style.cssText = css || '';
          if (teks !== undefined) e.textContent = teks;
          return e;
        }
        const angka = t => Math.abs(parseFloat(String(t).replace(/[^0-9.-]/g, '')) || 0);
        const teks = (root, sel) => (root.querySelector(sel)?.textContent || '').replace(/\s+/g, ' ').trim();

        function panel(judul, data, warna, onPilih) {
          const p = el('div', 'border:1px solid #ddd;border-radius:6px;padding:12px;min-width:0');
          p.appendChild(el('div', 'font-weight:700;font-size:15px;margin-bottom:10px', judul));
          // gabungan "N lainnya" tidak ikut jadi skala, supaya batang outlet tetap terbaca
          const lain = d => /lainnya$/i.test(d.nama);
          const max = Math.max(1, ...data.filter(d => !lain(d)).map(d => angka(d.nilai)));
          // tampil 15 dulu, sisanya dimuat saat di-scroll sampai mentok bawah
          let jumlah = 0;
          const sisa = el('div', 'color:#3498d4;text-align:center;font-size:12px');
          p.appendChild(sisa);
          p.tambah = () => {
          data.slice(jumlah, jumlah + 15).forEach(d => {
            const atas = el('div', 'display:flex;justify-content:space-between;gap:8px');
            atas.append(el('span', '', d.nama), el('b', 'white-space:nowrap', d.nilai));
            const jalur = el('div', 'height:10px;background:#eef1f4;border-radius:5px;margin:4px 0 2px');
            jalur.appendChild(el('div', 'height:100%;border-radius:5px;background:' + (lain(d) ? '#b8c2cc' : d.warna || warna) + ';width:' + Math.min(100, angka(d.nilai) / max * 100) + '%'));
            const ket = el('div', 'color:#888;font-size:11px;margin-bottom:10px', d.ket);
            if (onPilih && !lain(d)) {
              [atas, jalur, ket].forEach(x => {
                x.style.cursor = 'pointer';
                x.title = 'Klik untuk melihat grafik outlet ini';
                x.addEventListener('click', () => onPilih(d.nama.replace(/^\d+\.\s*/, '')));
              });
            }
            sisa.before(atas, jalur, ket);
          });
          jumlah = Math.min(data.length, jumlah + 15);
          sisa.textContent = jumlah < data.length ? 'Scroll ke bawah untuk memuat ' + (data.length - jumlah) + ' lainnya' : '';
          };
          p.adaLagi = () => jumlah < data.length;
          p.tambah();
          return p;
        }

        let aktif = 0; // sub-tab grafik yang sedang dipilih
        let semua = null; // hasil hitung semua outlet
        // Analisis ERZAP hanya memberi 5 outlet teratas, jadi semua outlet dijumlahkan dari daftar transaksi
        const JEDA_OUTLET = 1000; // jeda antar permintaan data outlet (milidetik)
        async function ambilTransaksi(lapor, idOutlet, batal) {
          const w = frame.contentWindow;
          const d = w.document;
          const $ = w.jQuery;
          let dasar = $('#thi_form').serialize();
          if (idOutlet) {
            const p = new URLSearchParams(dasar);
            p.set('filter[outlet]', idOutlet);
            dasar = p.toString();
          }
          const antre = [];
          const akhirHalaman = {};
          d.querySelectorAll('.thi_pane').forEach(p => {
            const flag = p.id.replace('thi_pane_', '');
            // jumlah baris per outlet belum diketahui: mulai dari 1 halaman, lanjut selama masih penuh
            const halaman = idOutlet ? 1 : Math.ceil((parseInt(p.dataset.total, 10) || 0) / 100);
            akhirHalaman[flag] = Math.max(1, halaman);
            for (let page = 1; page <= akhirHalaman[flag]; page++) antre.push({ flag, page });
          });
          let total = antre.length;
          const baris = new Map(); // kunci nomor faktur, supaya transaksi baru tidak membuat hitungan dobel
          let selesai = 0;
          async function pekerja() {
            while (antre.length) {
              if (batal && batal()) return;
              const { flag, page } = antre.shift();
              const ambil = () => $.ajax({ url: '/main/table_data_transaksi_hari_ini/new', method: 'GET', dataType: 'text', data: dasar + '&flag=' + flag + '&page=' + page });
              let html;
              try { html = await ambil(); } catch (e) { await new Promise(r => setTimeout(r, JEDA_OUTLET * 4)); html = await ambil(); }
              const t = document.createElement('template');
              t.innerHTML = '<table><tbody>' + html + '</tbody></table>';
              t.content.querySelectorAll('tr').forEach(tr => {
                if (tr.cells.length < 8) return;
                const uang = tr.cells[7].textContent.match(/(-?)\s*Rp\s*([\d,]+(\.\d+)?)/);
                if (!uang) return;
                baris.set(flag + '|' + tr.cells[1].textContent.trim(), {
                  outlet: tr.cells[2].textContent.trim(),
                  jam: parseInt(tr.cells[6].textContent, 10),
                  nilai: (uang[1] ? -1 : 1) * parseFloat(uang[2].replace(/,/g, ''))
                });
              });
              // transaksi baru menggeser yang lama ke halaman berikutnya, jadi lanjut selama halaman terakhir masih penuh
              if (page === akhirHalaman[flag] && t.content.querySelectorAll('tr').length >= 100) {
                antre.push({ flag, page: ++akhirHalaman[flag] });
                total++;
              }
              lapor(++selesai, total);
              if (antre.length) await new Promise(r => setTimeout(r, JEDA_OUTLET));
            }
          }
          await pekerja(); // satu permintaan sekali jalan, supaya tidak kena limit request
          // dihentikan: jangan kembalikan (dan jangan simpan) data yang baru sebagian
          if (batal && batal()) throw new Error('dibatalkan');
          return [...baris.values()];
        }

        // satu kali ambil, dipakai bersama oleh kedua tab
        function dataTransaksi(lapor) {
          pelapor = lapor;
          if (!janji) {
            const n = nomorSemua; // berubah saat tombol Stop ditekan
            const baru = ambilTransaksi((h, total) => pelapor(h, total), null, () => n !== nomorSemua);
            janji = baru;
            baru.catch(() => { if (janji === baru) janji = null; });
          }
          return janji;
        }

        const rp = n => (n < 0 ? '-' : '') + 'Rp ' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

        async function hitungSemuaOutlet(lapor) {
          const baris = await dataTransaksi(lapor);
          const outlet = {};
          let bersih = 0;
          baris.forEach(b => {
            const o = outlet[b.outlet] || (outlet[b.outlet] = { nilai: 0, jumlah: 0 });
            o.nilai += b.nilai;
            o.jumlah++;
            bersih += b.nilai;
          });
          return Object.entries(outlet).sort((a, b) => b[1].nilai - a[1].nilai).map(([nama, o], i) => ({
            nama: (i + 1) + '. ' + nama,
            nilai: rp(o.nilai),
            ket: (bersih ? (o.nilai / bersih * 100).toFixed(1) : '0.0') + '% dari total bersih, ' + o.jumlah.toLocaleString('en-US') + ' transaksi'
          }));
        }

        // Daftar outlet berceklis (bisa dicari). Halaman ERZAP membatalkan klik pada <select> bawaan,
        // jadi dibuat sendiri. Data baru diambil setelah tombol Tampilkan diklik.
        function pilihOutlet(daftarOutlet, terpilih, onTerapkan) {
          const MAKS = 5;
          let tanda = terpilih.slice();
          const wadah = el('div', 'position:relative;max-width:100%');
          const tombol = el('button', 'min-width:230px;max-width:100%;padding:6px 10px;border:1px solid #3498d4;border-radius:5px;background:#fff;color:#333;font-size:13px;text-align:left;cursor:pointer');
          const panel = el('div', 'display:none;position:absolute;top:calc(100% + 4px);left:0;width:290px;max-width:90vw;background:#fff;border:1px solid #cfd8dc;border-radius:6px;box-shadow:0 8px 24px rgba(0,0,0,.18);z-index:5;padding:6px');
          const cari = el('input', 'width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid #cfd8dc;border-radius:4px;font-size:13px');
          const daftar = el('div', 'max-height:300px;overflow-y:auto;margin:4px 0');
          const bawah = el('div', 'display:flex;gap:6px;align-items:center;border-top:1px solid #eee;padding-top:6px');
          const hitung = el('span', 'flex:1;color:#888;font-size:11px');
          const hapus = el('button', 'padding:5px 10px;border:1px solid #cfd8dc;border-radius:4px;background:#fff;cursor:pointer', 'Hapus');
          const terap = el('button', 'padding:5px 12px;border:0;border-radius:4px;background:#3498d4;color:#fff;cursor:pointer;font-weight:600', 'Tampilkan');
          tombol.type = hapus.type = terap.type = 'button';
          cari.type = 'text';
          cari.placeholder = 'Cari outlet...';
          bawah.append(hitung, hapus, terap);
          panel.append(cari, daftar, bawah);
          wadah.append(tombol, panel);

          const nama = id => (daftarOutlet.find(o => o.id === id) || {}).nama || id;
          const judul = () => {
            tombol.textContent = (!tanda.length ? 'Pilih outlet...' : tanda.length === 1 ? nama(tanda[0]) : tanda.length + ' outlet dipilih') + '  \u25BE';
            hitung.textContent = tanda.length + ' dipilih (maks. ' + MAKS + ')';
          };
          const isiDaftar = () => {
            const kata = cari.value.trim().toLowerCase();
            daftar.textContent = '';
            daftarOutlet.filter(o => o.nama.toLowerCase().includes(kata)).forEach(o => {
              const baris = el('label', 'display:flex;gap:8px;align-items:center;margin:0;padding:6px 8px;cursor:pointer;font-weight:400;font-size:13px');
              const cek = el('input', 'margin:0;width:15px;height:15px;flex:0 0 auto');
              cek.type = 'checkbox';
              cek.checked = tanda.includes(o.id);
              // "Semua outlet" berdiri sendiri, tidak digabung dengan outlet lain
              cek.disabled = !cek.checked && o.id !== 'semua' && tanda.filter(x => x !== 'semua').length >= MAKS;
              cek.addEventListener('change', () => {
                if (!cek.checked) tanda = tanda.filter(x => x !== o.id);
                else if (o.id === 'semua') tanda = ['semua'];
                else tanda = tanda.filter(x => x !== 'semua').concat(o.id);
                judul();
                const gulir = daftar.scrollTop;
                isiDaftar();
                daftar.scrollTop = gulir;
                cari.focus();
              });
              baris.append(cek, el('span', '', o.nama));
              daftar.appendChild(baris);
            });
            if (!daftar.firstChild) daftar.appendChild(el('div', 'padding:7px 8px;color:#888', 'Tidak ditemukan.'));
          };
          const tutupDaftar = () => { panel.style.display = 'none'; };
          tombol.addEventListener('click', () => {
            if (panel.style.display === 'block') return tutupDaftar();
            panel.style.display = 'block';
            cari.value = '';
            isiDaftar();
            cari.focus();
          });
          cari.addEventListener('input', isiDaftar);
          cari.addEventListener('keydown', e => {
            if (e.key === 'Escape') { e.stopPropagation(); tutupDaftar(); }
          });
          hapus.addEventListener('click', () => { tanda = []; judul(); isiDaftar(); });
          terap.addEventListener('click', () => { tutupDaftar(); onTerapkan(tanda.slice()); });
          judul();
          return wadah;
        }

        // grafik kolom: total bersih (penjualan + servis - retur) per jam, bisa membandingkan beberapa outlet.
        async function gambarWaktu() {
          let doc = null;
          try { doc = frame.contentDocument; } catch (e) {}
          if (!doc || !doc.querySelector('.thi_pane')) {
            waktu.textContent = 'Memuat data...';
            return;
          }
          waktu.textContent = 'Memuat daftar outlet...';
          const daftarOutlet = [{ id: 'semua', nama: 'Semua outlet (lebih lama)' }];
          try {
            const html = await frame.contentWindow.jQuery.ajax({ url: '/outlets/list_nama_outlet/new', dataType: 'text', data: { exclude: '', term: '', scope: '' } });
            const t = document.createElement('template');
            t.innerHTML = html;
            t.content.querySelectorAll('.data_outlet').forEach(tr => daftarOutlet.push({ id: tr.dataset.idoutlet, nama: tr.dataset.nama }));
          } catch (e) {
            waktu.textContent = 'Daftar outlet gagal dimuat, buka ulang tab Grafik.';
            return;
          }
          const dariDaftar = !!namaDipilih;
          if (namaDipilih) { // datang dari klik di daftar Per Outlet
            const cocok = daftarOutlet.find(o => o.nama === namaDipilih);
            if (cocok) outletGrafik = [cocok.id];
            namaDipilih = '';
          }

          const WARNA = ['#3498d4', '#f39c12', '#27ae60', '#9b59b6', '#e74c3c'];
          const nama = id => id === 'semua' ? 'Semua outlet' : (daftarOutlet.find(o => o.id === id) || {}).nama || id;
          const ringkas = n => Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(1) + ' jt' : Math.round(n / 1e3) + ' rb';
          const atas = el('div', 'display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:8px');
          const info = el('div', 'display:flex;flex-wrap:wrap;gap:6px 18px;margin-bottom:8px;color:#555');
          const tempat = el('div', 'flex:1;min-height:180px;overflow-x:auto;overflow-y:hidden', 'Ceklis outlet lalu klik Tampilkan.');
          let urutan = 0;
          const stop = el('button', 'display:none;padding:6px 18px;border:0;border-radius:5px;background:#dc3545;color:#fff;cursor:pointer;font-weight:600;font-size:13px', 'Stop');
          stop.type = 'button';
          const setSedang = v => { stop.style.display = v ? 'inline-block' : 'none'; };
          stop.addEventListener('click', () => {
            urutan++; // pengambilan yang sedang berjalan ikut dihentikan
            setSedang(false);
            tempat.textContent = 'Dihentikan. Buka daftar outlet lalu klik Tampilkan untuk mengambil lagi.';
          });
          // tabel nilai per jam, nilai tertinggi tiap jam diberi latar hijau
          const tabel = el('div', 'overflow:auto;flex:0 1 auto;min-height:132px;max-height:36%;margin-top:10px'); // gulir atas-bawah hanya di tabel
          function buatTabel(ids, deretData, awal, akhir) {
            const jamKe = [];
            for (let h = awal; h <= akhir; h++) jamKe.push(h);
            const t = el('table', 'width:100%;border-collapse:separate;border-spacing:0;border-left:1px solid #e0e6ea;font-size:13px;white-space:nowrap');
            const sel = (tag, teks, gaya) => el(tag, 'border:solid #e0e6ea;border-width:0 1px 1px 0;padding:6px 8px;text-align:right;' + (gaya || ''), teks);
            const STICKY_ATAS = 'position:sticky;top:0;z-index:1;background:#f3f6f8;border-top-width:1px';
            const kepala = el('tr', 'background:#f3f6f8');
            kepala.appendChild(sel('th', 'Outlet', 'text-align:left;position:sticky;top:0;left:0;z-index:2;background:#f3f6f8;border-top-width:1px'));
            jamKe.forEach(h => kepala.appendChild(sel('th', String(h).padStart(2, '0') + ':00', STICKY_ATAS)));
            kepala.appendChild(sel('th', 'Total', STICKY_ATAS));
            t.appendChild(kepala);
            const tertinggi = jamKe.map(h => Math.max(...deretData.map(d => (d.jam[h] || { nilai: 0 }).nilai)));
            deretData.forEach((d, i) => {
              const tr = el('tr', '');
              // kolom Outlet tetap terlihat saat tabel digeser
              const judul = sel('td', '', 'text-align:left;font-weight:600;position:sticky;left:0;z-index:1;background:#fff');
              judul.append(el('span', 'display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:6px;background:' + WARNA[i]), document.createTextNode(nama(ids[i])));
              tr.appendChild(judul);
              jamKe.forEach((h, k) => {
                const nilai = (d.jam[h] || { nilai: 0 }).nilai;
                const unggul = nilai > 0 && nilai === tertinggi[k];
                tr.appendChild(sel('td', nilai ? ringkas(nilai) : '-', unggul ? 'background:#e3f4e8;font-weight:700' : ''));
              });
              tr.appendChild(sel('td', ringkas(d.bersih), 'font-weight:700'));
              t.appendChild(tr);
            });
            tabel.appendChild(t);
          }

          function lukis(ids, data) {
            const semuaJam = data.flat().map(x => x.jam).filter(h => !isNaN(h));
            info.textContent = '';
            if (!semuaJam.length) {
              tempat.textContent = 'Belum ada transaksi.';
              return;
            }
            const awal = Math.min(...semuaJam);
            const akhir = Math.max(...semuaJam);
            const deretData = data.map(baris => {
              const jam = {};
              let bersih = 0;
              let jumlah = 0;
              baris.forEach(x => {
                if (isNaN(x.jam)) return;
                const j = jam[x.jam] || (jam[x.jam] = { nilai: 0, jumlah: 0 });
                j.nilai += x.nilai;
                j.jumlah++;
                bersih += x.nilai;
                jumlah++;
              });
              return { jam, bersih, jumlah };
            });
            const status = frame.contentDocument.getElementById('thi_status');
            if (status && status.value) info.appendChild(el('span', 'color:#888', '(hanya status ' + status.options[status.selectedIndex].text + ')'));

            const max = Math.max(1, ...deretData.flatMap(d => Object.values(d.jam).map(j => j.nilai)));
            const n = ids.length;
            const deret = el('div', 'display:flex;align-items:flex-end;gap:0;height:100%;min-width:' + (akhir - awal + 1) * (n === 1 ? 48 : n <= 3 ? n * 32 + 14 : n * 24 + 14) + 'px');
            for (let h = awal; h <= akhir; h++) {
              // garis pembatas antar jam
              const kolom = el('div', 'flex:1;min-width:0;height:100%;display:flex;flex-direction:column;align-items:center;border-right:1px solid #dde3e8' + (h === awal ? ';border-left:1px solid #dde3e8' : ''));
              const area = el('div', 'flex:1;width:100%;min-height:0;display:flex;align-items:stretch;justify-content:center;gap:2px;padding:0 6px;box-sizing:border-box;border-bottom:2px solid #9bb8cc'); // garis dasar tersambung antar kolom
              let trx = 0;
              deretData.forEach((d, i) => {
                const j = d.jam[h] || { nilai: 0, jumlah: 0 };
                trx += j.jumlah;
                const satu = el('div', 'flex:1;min-width:0;display:flex;flex-direction:column;justify-content:flex-end;align-items:center');
                satu.title = nama(ids[i]) + '\nJam ' + h + ':00, ' + rp(j.nilai) + ', ' + j.jumlah + ' transaksi';
                // makin banyak outlet, angka makin kecil; 4-5 outlet tanpa "jt" supaya tidak bertumpuk
                satu.appendChild(el('div', 'font-size:' + (n <= 2 ? 11 : n === 3 ? 9 : 8) + 'px;font-weight:700;white-space:nowrap;letter-spacing:-.2px', n > 3 ? ringkas(j.nilai).replace(' jt', '') : ringkas(j.nilai)));
                satu.appendChild(el('div', 'width:' + (n === 1 ? 80 : 100) + '%;flex:0 0 auto;border-radius:4px 4px 0 0;background:' + WARNA[i] + ';height:' + Math.max(0, j.nilai / max * 90) + '%'));
                area.appendChild(satu);
              });
              kolom.append(area, el('div', 'font-weight:600;margin-top:4px', String(h).padStart(2, '0') + ':00'));
              kolom.appendChild(el('div', 'color:#888;font-size:11px', trx.toLocaleString('en-US') + ' trx'));
              deret.appendChild(kolom);
            }
            tempat.textContent = '';
            tempat.appendChild(deret);
            if (n >= 2) buatTabel(ids, deretData, awal, akhir);
          }

          async function pindai(ids) {
            outletGrafik = ids;
            const nomor = ++urutan;
            const batal = () => nomor !== urutan;
            info.textContent = '';
            tabel.textContent = '';
            if (!ids.length) {
              setSedang(false);
              tempat.textContent = 'Ceklis outlet lalu klik Tampilkan.';
              return;
            }
            setSedang(true);
            const data = [];
            // progress bar untuk seluruh outlet yang dipilih
            const teks = el('div', 'margin-bottom:6px;color:#555');
            const jalur = el('div', 'height:12px;background:#eef1f4;border-radius:6px;overflow:hidden');
            const isi = el('div', 'height:100%;width:0;background:#3498d4;border-radius:6px;transition:width .3s');
            const angka = el('div', 'margin-top:4px;color:#666;font-size:12px', '0%');
            jalur.appendChild(isi);
            tempat.textContent = '';
            tempat.append(teks, jalur, angka);
            let persen = 0;
            try {
              for (let i = 0; i < ids.length; i++) {
                const id = ids[i];
                const lapor = (n, total) => {
                  if (batal()) return;
                  teks.textContent = 'Mengambil data ' + nama(id) + ' (' + (i + 1) + ' dari ' + ids.length + '), halaman ' + n + '/' + total + '...';
                  // jumlah halaman bisa bertambah saat ada transaksi baru, bar tidak boleh mundur
                  persen = Math.max(persen, Math.floor((i + (total > 0 ? n / total : 0)) / ids.length * 100));
                  isi.style.width = persen + '%';
                  angka.textContent = persen + '%';
                };
                lapor(0, '?');
                if (id === 'semua') {
                  if (!janji) {
                    const baru = await ambilTransaksi(lapor, null, batal);
                    janji = Promise.resolve(baru);
                    data.push(baru);
                  } else data.push(await dataTransaksi(lapor));
                } else {
                  if (!perOutletCache.has(id)) perOutletCache.set(id, await ambilTransaksi(lapor, id, batal));
                  data.push(perOutletCache.get(id));
                }
                if (batal()) return;
              }
              setSedang(false);
              lukis(ids, data);
            } catch (e) {
              if (batal()) return;
              setSedang(false);
              tempat.textContent = 'Gagal mengambil data, klik Tampilkan lagi.';
            }
          }

          atas.append(el('div', 'font-weight:700;font-size:15px', 'Total Bersih per Jam'), pilihOutlet(daftarOutlet, outletGrafik, pindai), stop);
          waktu.textContent = '';
          // susunan kolom: grafik mengisi sisa tinggi, walau keterangan outlet lebih dari satu baris
          const susun = el('div', 'display:flex;flex-direction:column;height:100%');
          susun.append(atas, info, tempat, tabel);
          waktu.appendChild(susun);
          if (outletGrafik.length) {
            // langsung tampil bila datang dari Per Outlet atau datanya sudah tersimpan
            if (dariDaftar || outletGrafik.every(id => (id === 'semua' ? janji : perOutletCache.has(id)))) pindai(outletGrafik);
            else tempat.textContent = 'Buka daftar outlet lalu klik Tampilkan.';
          }
        }

        // Per Outlet: mentok bawah memuat outlet berikutnya (atau mengambil semua outlet dulu)
        function muatOutlet(e) {
          const gulir = grafik;
          if (e.type === 'wheel' && e.deltaY <= 0) return;
          if (gulir.scrollTop + gulir.clientHeight < gulir.scrollHeight - 40) return;
          const p = grafik.querySelector('[data-outlet]');
          if (!p || p.style.display === 'none') return;
          if (p.adaLagi()) return p.tambah();
          const tombol = p.querySelector('button');
          // tombol yang sedang gagal / berjalan tidak dipicu otomatis
          if (tombol && !tombol.dataset.dihentikan && tombol.textContent === 'Tampilkan semua outlet') tombol.click();
        }

        function tombolSemuaOutlet(isiPanel) {
          const b = el('button', 'padding:7px 16px;border:0;border-radius:5px;background:#3498d4;color:#fff;cursor:pointer;font-weight:600', 'Tampilkan semua outlet');
          b.type = 'button';
          // progress bar selama pengambilan data
          const proses = el('div', 'display:none;margin-top:8px');
          const jalur = el('div', 'height:12px;background:#eef1f4;border-radius:6px;overflow:hidden');
          const isi = el('div', 'height:100%;width:0;background:#3498d4;border-radius:6px;transition:width .3s');
          const teks = el('div', 'color:#666;font-size:12px;margin-top:4px');
          jalur.appendChild(isi);
          proses.append(jalur, teks);
          let persen = 0;
          const maju = (n, total) => {
            // jumlah halaman bisa bertambah saat ada transaksi baru, bar tidak boleh mundur
            persen = Math.max(persen, Math.floor(n / total * 100));
            isi.style.width = persen + '%';
            teks.textContent = persen + '% (halaman ' + n + ' dari ' + total + ')';
          };
          let berjalan = false;
          const awal = label => {
            berjalan = false;
            b.textContent = label;
            b.style.background = '#3498d4';
          };
          b.addEventListener('click', async () => {
            if (berjalan) { // Stop
              nomorSemua++;
              janji = null;
              b.dataset.dihentikan = '1'; // jangan dimulai lagi otomatis saat scroll
              awal('Tampilkan semua outlet');
              teks.textContent = 'Dihentikan di ' + persen + '%.';
              return;
            }
            const n = nomorSemua;
            berjalan = true;
            delete b.dataset.dihentikan;
            b.textContent = 'Stop';
            b.style.background = '#dc3545';
            persen = 0;
            isi.style.width = '0';
            teks.textContent = '0%';
            proses.style.display = 'block';
            const maju2 = (h, total) => { if (n === nomorSemua) maju(h, total); };
            try {
              const hasil = await hitungSemuaOutlet(maju2);
              if (n !== nomorSemua) return;
              semua = hasil;
              const gulir = grafik;
              const posisi = gulir.scrollTop;
              gambar();
              gulir.scrollTop = posisi;
            } catch (e) {
              if (n !== nomorSemua) return;
              proses.style.display = 'none';
              awal('Gagal mengambil data, klik untuk coba lagi');
            }
          });
          isiPanel.append(b, proses);
        }

        function gambar() {
          grafik.textContent = '';
          let doc = null;
          try { doc = frame.contentDocument; } catch (e) {}
          const kartu = doc ? [...doc.querySelectorAll('.thi_kartu')] : [];
          if (!kartu.length) {
            grafik.textContent = 'Memuat data...';
            return;
          }
          const daftar = []; // [judul tab, panel]
          const warna = { PENJUALAN: '#3498d4', SERVIS: '#27ae60', RETUR: '#dc3545', 'BELUM LUNAS': '#f0ad4e' };
          const ringkas = kartu.map(k => ({
            nama: teks(k, '.thi_kartu_judul'),
            nilai: teks(k, '.thi_kartu_nilai'),
            ket: teks(k, '.thi_kartu_hint')
          })).filter(d => warna[d.nama.toUpperCase()]);
          ringkas.forEach(d => { d.warna = warna[d.nama.toUpperCase()]; });
          daftar.push(['Ringkasan Hari Ini', panel('Ringkasan Hari Ini', ringkas, '#3498d4')]);
          // panel Analisis bisa dipindah ke body oleh halaman, jadi cari di seluruh dokumen
          doc.querySelectorAll('#thi_modal_analisis .thi_panel').forEach(pn => {
            const data = [...pn.querySelectorAll('.thi_kelompok')].map(k => ({
              nama: teks(k, '.thi_kelompok_nama'),
              nilai: teks(k, '.thi_kelompok_nilai'),
              ket: teks(k, '.thi_kelompok_hint')
            }));
            const judul = teks(pn, '.thi_panel_judul');
            const perOutlet = /outlet/i.test(judul);
            const isiPanel = panel(judul, perOutlet && semua ? semua : data, '#3498d4', perOutlet && (nama => {
              namaDipilih = nama;
              tabs[daftar.findIndex(x => x[1] === waktu)].click();
            }));
            if (perOutlet) isiPanel.dataset.outlet = '1';
            if (perOutlet && !semua) tombolSemuaOutlet(isiPanel);
            daftar.push([judul, isiPanel]);
          });

          waktu.textContent = '';
          daftar.push(['Grafik', waktu]); // grafik per jam, di sebelah Per Metode Pembayaran
          const deret = el('div', 'display:flex;flex-wrap:wrap;gap:6px;position:sticky;top:-14px;z-index:6;background:#fff;margin:-14px -14px 4px;padding:14px 14px 8px'); // tombol sub-tab tetap di atas saat digulir
          const wadah = el('div', 'width:100%');
          const tabs = daftar.map(([judul, isiPanel], i) => {
            if (isiPanel !== waktu) isiPanel.firstChild.style.display = 'none'; // judul sudah ada di tab
            const b = el('button', 'padding:7px 16px;border:1px solid #3498d4;border-radius:5px;cursor:pointer;font-weight:600', judul);
            b.type = 'button';
            b.addEventListener('click', () => buka(i));
            deret.appendChild(b);
            wadah.appendChild(isiPanel);
            return b;
          });
          function buka(i) {
            aktif = i;
            tabs.forEach((b, j) => {
              b.style.background = i === j ? '#3498d4' : '#fff';
              b.style.color = i === j ? '#fff' : '#3498d4';
              daftar[j][1].style.display = i === j ? 'block' : 'none';
            });
            if (daftar[i][1] === waktu) gambarWaktu();
          }
          grafik.append(deret, wadah);
          buka(aktif < daftar.length ? aktif : 0);
        }

        isi.append(frame, grafik);
        grafik.addEventListener('scroll', muatOutlet);
        grafik.addEventListener('wheel', muatOutlet, { passive: true });
        const tombol = ['Riwayat', 'Analisa'].map((nama, i) => {
          const b = el('button', 'flex:0 0 auto;padding:9px 22px;border:0;border-bottom:3px solid transparent;background:none;cursor:pointer;font-weight:600', nama);
          b.type = 'button';
          b.addEventListener('click', () => pilih(i));
          bar.appendChild(b);
          return b;
        });
        function pilih(i) {
          tombol.forEach((b, j) => {
            b.style.borderBottomColor = i === j ? '#3498d4' : 'transparent';
            b.style.color = i === j ? '#3498d4' : '#666';
          });
          grafik.style.display = i === 1 ? 'block' : 'none';
          if (i === 1) gambar();
        }
        frame.addEventListener('load', () => {
          semua = null;
          janji = null;
          perOutletCache.clear();
          if (grafik.style.display === 'block') gambar();
        });
        pilih(0);
      }

      // loading gaya Google (lingkaran empat warna) selama halaman di dalam panel dimuat
      function pasangLoading(ov) {
        const frame = ov.querySelector('#dt-frame');
        const tirai = document.createElement('div');
        tirai.id = 'dt-putar';
        tirai.style.cssText = 'position:absolute;inset:0;z-index:20;background:#fff;display:flex;flex-direction:column;gap:14px;align-items:center;justify-content:center;color:#5f6368;font-size:13px';
        tirai.innerHTML = '<style>' +
          '#dt-putar svg{animation:dt-muter 1.4s linear infinite}' +
          '#dt-putar circle{fill:none;stroke-width:6;stroke-linecap:round;stroke-dasharray:187;transform-origin:center;animation:dt-garis 1.4s ease-in-out infinite,dt-warna 5.6s ease-in-out infinite}' +
          '@keyframes dt-muter{to{transform:rotate(270deg)}}' +
          '@keyframes dt-garis{0%{stroke-dashoffset:187}50%{stroke-dashoffset:47;transform:rotate(135deg)}100%{stroke-dashoffset:187;transform:rotate(450deg)}}' +
          '@keyframes dt-warna{0%,100%{stroke:#4285F4}25%{stroke:#EA4335}50%{stroke:#FBBC05}75%{stroke:#34A853}}' +
          '</style><svg width="56" height="56" viewBox="0 0 66 66"><circle cx="33" cy="33" r="30"></circle></svg><div>Memuat data...</div>';
        frame.parentElement.appendChild(tirai);
        frame.addEventListener('load', () => {
          let w = null;
          try { w = frame.contentWindow; } catch (e) {}
          if (w && w.location.href === 'about:blank') return;
          tirai.style.display = 'none';
          // muncul lagi saat halaman dimuat ulang (mis. setelah Filter diterapkan)
          try { w.addEventListener('beforeunload', () => { tirai.style.display = 'flex'; }); } catch (e) {}
        });
      }

      // ===== Beban, Dana Masuk, Dana Keluar (daftar jurnal) =====

      const CSS_BEBAN = `
        html, body { min-width: 0 !important; background: #fff !important; }
        .wrapper, .container, #container { width: auto !important; max-width: 100% !important; min-width: 0 !important; margin: 0 !important; }
        .container { padding: 8px !important; }
        h1 { display: none !important; }
        table.data_table { width: 100% !important; font-size: 12px !important; }
        table.data_table td, table.data_table th { padding: 5px !important; white-space: normal !important; }
        table.data_table td:last-child { min-width: 220px; overflow-wrap: anywhere; }
        #content_table_data_jurnal_detail { overflow-x: auto; }
      `;

      const buat = (tag, gaya, teks) => {
        const e = document.createElement(tag);
        e.style.cssText = gaya || '';
        if (teks !== undefined) e.textContent = teks;
        return e;
      };
      const rupiah = n => (n < 0 ? '-' : '') + 'Rp ' + Math.round(Math.abs(n)).toLocaleString('en-US');
      const angkaRp = t => {
        const m = String(t).replace(/,/g, '').match(/(-?)\s*Rp\s*(-?[\d.]+)/);
        return m ? (m[1] ? -1 : 1) * parseFloat(m[2]) : 0;
      };

      // rincian teks Keterangan untuk pengelompokan
      function rinciBeban(teks) {
        const ket = teks.replace(/^Beban (?=Beban )/i, '');
        const mdr = /^Beban MDR atas/i.test(ket);
        const akun = mdr ? 'Beban MDR' : ket.split(/,| : | atas /)[0].trim();
        const sumber = (ket.split(' : ')[0].match(/,(.+)$/) || [])[1];
        return { ket, akun: akun || 'Tanpa keterangan', sumber: sumber ? sumber.trim() : (mdr ? 'MDR otomatis' : 'Lainnya') };
      }

      const JENIS_DANA = /^(Penerimaan Piutang Usaha|Pembayaran Piutang Usaha|Penjualan Tunai|Transaksi Beban|Pembayaran untuk retur penjualan|Pengembalian saldo dari Retur Penjualan|Pengurangan Deposit Pelanggan|Pembatalan - Penjualan Tunai|Pembelian Tunai|Penyesuaian Piutang Usaha|Uang Muka Pesanan Pembelian)/i;

      function rinciDana(ket) {
        const jenis = (ket.match(JENIS_DANA) || [])[0] || ket.split(/,| \(| : | No |\. /)[0].trim();
        const beban = ket.match(/^Transaksi Beban \(([^:)]+)/i);
        const pihak = ket.match(/ (?:dari|ke) (?!Retur)([^,.]+)/i);
        return { ket, akun: jenis || 'Tanpa keterangan', sumber: (beban || pihak || [0, 'Lainnya'])[1].trim() };
      }

      // baris jurnal: No, No Jurnal, Tgl Jurnal, Tgl Transaksi, Posisi Saldo, Debit, Kredit, Keterangan
      function bacaJurnal(doc, cfg) {
        return [...doc.querySelectorAll('table.data_table tr')].filter(r => r.cells.length >= 8).map(r => {
          const c = [...r.cells].map(x => x.textContent.replace(/\s+/g, ' ').trim());
          if (!/^\d+$/.test(c[0])) return null;
          const jam = c[3].match(/ (\d{2}):/);
          return {
            no: c[1],
            ...cfg.rinci(c[7]),
            jam: jam ? +jam[1] : null,
            nilai: cfg.arah * (angkaRp(c[5]) - angkaRp(c[6])),
          };
        }).filter(Boolean);
      }

      function kelompok(data, kunci) {
        const m = new Map();
        data.forEach(d => {
          const k = d[kunci];
          const v = m.get(k) || { nama: k, nilai: 0, jumlah: 0 };
          v.nilai += d.nilai;
          v.jumlah++;
          m.set(k, v);
        });
        return [...m.values()];
      }

      function daftarBilah(judul, isi, warna) {
        const kotak = buat('div', 'border:1px solid #ddd;border-radius:6px;padding:12px');
        kotak.appendChild(buat('div', 'font-weight:700;font-size:15px;margin-bottom:10px', judul));
        const maks = Math.max(1, ...isi.map(i => Math.abs(i.nilai)));
        // tampil 15 dulu, sisanya dimuat saat daftar di-scroll sampai mentok bawah
        let jumlah = 0;
        const sisa = buat('div', 'color:#3498d4;text-align:center;font-size:12px');
        const tambah = () => {
        isi.slice(jumlah, jumlah + 15).forEach(i => {
          const atas = buat('div', 'display:flex;justify-content:space-between;gap:8px');
          atas.append(buat('span', 'min-width:0;overflow-wrap:anywhere', i.nama), buat('b', 'white-space:nowrap', rupiah(i.nilai)));
          const jalur = buat('div', 'height:10px;background:#eef1f4;border-radius:5px;margin:4px 0 2px');
          jalur.appendChild(buat('div', 'height:100%;border-radius:5px;background:' + warna + ';width:' + Math.min(100, Math.abs(i.nilai) / maks * 100) + '%'));
          kotak.append(atas, jalur, buat('div', 'color:#888;font-size:11px;margin-bottom:10px', i.ket));
        });
        jumlah = Math.min(isi.length, jumlah + 15);
        kotak.dataset.jumlah = jumlah;
        sisa.textContent = jumlah < isi.length ? 'Scroll ke bawah untuk memuat ' + (isi.length - jumlah).toLocaleString('en-US') + ' lainnya' : '';
        kotak.appendChild(sisa);
        };
        kotak.sampai = n => { while (jumlah < Math.min(n, isi.length)) tambah(); };
        tambah();
        kotak.addEventListener('scroll', () => {
          if (jumlah < isi.length && kotak.scrollTop + kotak.clientHeight >= kotak.scrollHeight - 40) tambah();
        });
        if (!isi.length) kotak.appendChild(buat('div', 'color:#888', 'Belum ada data.'));
        return kotak;
      }

      function daftarNol(isi) {
        const kotak = buat('div', 'border:1px solid #ddd;border-radius:6px;padding:12px');
        kotak.appendChild(buat('div', 'font-weight:700;font-size:15px;margin-bottom:8px', 'Jurnal Rp 0 (' + isi.length.toLocaleString('en-US') + ')'));
        isi.forEach((d, i) => {
          const baris = buat('div', 'border-top:1px solid #eee;padding:6px 0');
          baris.append(
            buat('div', 'overflow-wrap:anywhere', (i + 1) + '. ' + d.ket),
            buat('div', 'color:#888;font-size:11px', d.no + (d.jam === null ? '' : ', jam ' + String(d.jam).padStart(2, '0') + ':00')));
          kotak.appendChild(baris);
        });
        if (!isi.length) kotak.appendChild(buat('div', 'color:#888', 'Tidak ada.'));
        return kotak;
      }

      function isiAnalisa(wadah, data, sub, pilihSub, cfg) {
        const total = data.reduce((a, d) => a + d.nilai, 0);
        const persen = v => (total ? (v / total * 100).toFixed(1) : '0.0') + '% dari total, ';
        const urut = kunci => kelompok(data, kunci).sort((a, b) => b.nilai - a.nilai)
          .map(i => ({ ...i, ket: persen(i.nilai) + i.jumlah.toLocaleString('en-US') + ' jurnal' }));
        const judul = ['Ringkasan Hari Ini', cfg.akun, cfg.sumber, 'Per Jam'];
        // posisi gulir daftar dipertahankan saat angka diperbarui di tab yang sama
        const kunci = sub + (wadah.dataset.nol || '');
        const sama = wadah.dataset.sub === kunci && wadah.lastChild;
        const gulir = sama ? wadah.lastChild.scrollTop : 0;
        const termuat = sama ? +wadah.lastChild.dataset.jumlah || 0 : 0;
        wadah.dataset.sub = kunci;
        wadah.textContent = '';
        const baris = buat('div', 'display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px');
        judul.forEach((j, i) => {
          const b = buat('button', 'padding:7px 16px;border:1px solid #3498d4;border-radius:5px;cursor:pointer;font-weight:600;background:' + (i === sub ? '#3498d4' : '#fff') + ';color:' + (i === sub ? '#fff' : '#3498d4'), j);
          b.type = 'button';
          b.addEventListener('click', () => pilihSub(i));
          baris.appendChild(b);
        });
        wadah.appendChild(baris);
        if (sub === 0) {
          const kisi = buat('div', 'display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-bottom:12px');
          const bernilai = data.filter(d => d.nilai !== 0);
          [['Total ' + cfg.nama, rupiah(total)],
            ['Jumlah Jurnal', data.length.toLocaleString('en-US')],
            ['Jurnal Rp 0', (data.length - bernilai.length).toLocaleString('en-US')],
            ['Rata-rata (selain Rp 0)', rupiah(bernilai.length ? total / bernilai.length : 0)],
          ].forEach(([n, v]) => {
            const k = buat('div', 'border:1px solid #ddd;border-radius:6px;padding:10px;text-align:center');
            k.append(buat('div', 'color:#666', n), buat('div', 'font-size:18px;font-weight:700;color:#3498d4;overflow-wrap:anywhere', v));
            if (n === 'Jurnal Rp 0') { // klik kartu: tampilkan jurnal bernilai 0, klik lagi: kembali
              const aktif = !!wadah.dataset.nol;
              k.style.cursor = 'pointer';
              k.style.border = '1px solid #3498d4';
              k.style.background = aktif ? '#eaf4fc' : '#fff';
              k.title = aktif ? 'Klik untuk kembali' : 'Klik untuk melihat daftarnya';
              k.addEventListener('click', () => { wadah.dataset.nol = aktif ? '' : '1'; pilihSub(0); });
            }
            kisi.appendChild(k);
          });
          const besar = [...data].sort((a, b) => b.nilai - a.nilai).slice(0, 10)
            .map(d => ({ nama: d.ket, nilai: d.nilai, ket: d.no + (d.jam === null ? '' : ', jam ' + String(d.jam).padStart(2, '0') + ':00') }));
          wadah.append(kisi, wadah.dataset.nol
            ? daftarNol(data.filter(d => d.nilai === 0))
            : daftarBilah('10 ' + cfg.nama + ' Terbesar', besar, '#e67e22'));
        } else if (sub === 1) {
          wadah.appendChild(daftarBilah(cfg.akun, urut('akun'), '#3498d4'));
        } else if (sub === 2) {
          wadah.appendChild(daftarBilah(cfg.sumber, urut('sumber'), '#27ae60'));
        } else {
          const jam = kelompok(data.filter(d => d.jam !== null), 'jam').sort((a, b) => a.nama - b.nama)
            .map(i => ({ nama: String(i.nama).padStart(2, '0') + ':00', nilai: i.nilai, ket: i.jumlah.toLocaleString('en-US') + ' jurnal' }));
          wadah.appendChild(daftarBilah('Total ' + cfg.nama + ' per Jam', jam, '#9b59b6'));
        }
        [...wadah.children].forEach(e => { e.style.flex = '0 0 auto'; });
        const daftar = wadah.lastChild;
        if (daftar.sampai) daftar.sampai(termuat);
        daftar.style.flex = '1 1 0';
        daftar.style.minHeight = '220px';
        daftar.style.overflow = 'auto';
        daftar.scrollTop = gulir;
      }

      // Selama memuat, halaman menampilkan baris "Loading..." dan menyembunyikan "Muat Lebih Banyak".
      // Data baru dianggap habis bila dua-duanya tersembunyi.
      const tampak = el => !!el && el.style.display !== 'none';
      const sedangMuat = doc => tampak(doc.getElementById('new_tr_tabel_jurnal_detail'));
      const masihAda = doc => {
        const a = doc.getElementById('load_more_manual');
        return sedangMuat(doc) || (!!a && tampak(a.closest('tr') || a));
      };

      // tekan "Muat Lebih Banyak" bawaan halaman sampai semua jurnal termuat
      const JEDA_JURNAL = 4000; // jeda antar muatan jurnal (milidetik), besarkan bila ingin lebih pelan

      async function muatSemua(frame, lapor, batal, cfg) {
        const doc = frame.contentDocument;
        const jumlah = () => doc.querySelectorAll('table.data_table tr').length;
        while (!batal() && masihAda(doc)) {
          const sebelum = jumlah();
          if (!sedangMuat(doc)) doc.getElementById('load_more_manual').click();
          const mulai = Date.now();
          while (sedangMuat(doc) || (jumlah() <= sebelum && masihAda(doc))) {
            if (batal()) return;
            if (Date.now() - mulai > 60000) throw new Error('server tidak menjawab');
            await new Promise(r => setTimeout(r, 300));
          }
          lapor(bacaJurnal(doc, cfg));
          // jeda sebelum mengambil lanjutan, supaya server tidak dibebani terus-menerus
          for (let t = 0; t < JEDA_JURNAL && !batal() && masihAda(doc); t += 500) {
            await new Promise(r => setTimeout(r, 500));
          }
        }
      }

      function bukaJurnal(url, kartu, cfg) {
        const lama = document.getElementById(cfg.panel);
        if (lama) {
          const tampil = lama.style.display === 'none';
          if (tampil) lama.bukaAnalisa();
          return tampilkan(lama, tampil);
        }
        const ov = document.createElement('div');
        ov.id = cfg.panel;
        ov.innerHTML =
          '<div style="width:100%;height:min(760px,calc(100vh - 24px));border:1px solid #3498d4;border-radius:8px;box-sizing:border-box;background:#fff;overflow:hidden;display:flex;flex-direction:column">' +
          '<div style="padding:8px 14px;background:#3498d4;color:#fff;font-weight:600">Detail ' + cfg.nama + ' <span style="font-weight:400;font-size:11px;opacity:.85">v' + VERSI + '</span></div></div>';
        jadikanPopup(ov);
        const box = ov.firstChild;
        const tab = buat('div', 'display:flex;border-bottom:1px solid #ddd;background:#f7f7f7');
        const badan = buat('div', 'flex:1;position:relative;min-height:0');
        const frame = buat('iframe', 'width:100%;height:100%;border:0;display:block');
        frame.id = 'dt-frame';
        const analisa = buat('div', 'position:absolute;inset:0;overflow:auto;background:#fff;padding:14px;display:none;flex-direction:column;color:#444;font-size:13px');
        const status = buat('div', 'flex:0 0 auto;margin-bottom:10px');
        const teks = buat('div', 'margin-bottom:6px;color:#555');
        const jalur = buat('div', 'height:12px;background:#eef1f4;border-radius:6px;overflow:hidden');
        const isiJalur = buat('div', 'height:100%;width:0;background:#3498d4;border-radius:6px;transition:width .3s');
        const aksi = buat('button', 'margin-top:8px;padding:6px 18px;border:0;border-radius:5px;color:#fff;cursor:pointer;font-weight:600');
        aksi.type = 'button';
        const hasil = buat('div', 'flex:1 1 0;min-height:260px;display:flex;flex-direction:column');
        jalur.appendChild(isiJalur);
        status.append(teks, jalur, aksi);
        analisa.append(status, hasil);
        badan.append(frame, analisa);
        box.append(tab, badan);
        pasangLoading(ov);

        let sub = 0, sedang = false, nomor = 0, siap = false;
        const gambar = () => siap && isiAnalisa(hasil, bacaJurnal(frame.contentDocument, cfg), sub, i => { sub = i; gambar(); }, cfg);
        const lengkap = () => siap && !masihAda(frame.contentDocument);
        const tombolAksi = () => {
          aksi.textContent = sedang ? 'Stop' : 'Muat semua data';
          aksi.style.background = sedang ? '#dc3545' : '#3498d4';
          aksi.style.display = !sedang && lengkap() ? 'none' : 'inline-block';
        };
        const lapor = data => {
          const total = data.reduce((a, d) => a + d.nilai, 0);
          // patokan progress: nilai yang tertulis di kartu
          const target = angkaRp((kartu.textContent.match(/Rp\s*[\d,.]+/) || [''])[0]);
          const p = lengkap() ? 100 : target ? Math.min(99, Math.floor(total / target * 100)) : 0;
          isiJalur.style.width = p + '%';
          jalur.style.display = lengkap() ? 'none' : 'block';
          teks.textContent = (lengkap() ? 'Semua data termuat: ' : 'Data sebagian (' + p + '%): ') + data.length.toLocaleString('en-US') + ' jurnal, ' + rupiah(total) + (target ? ' dari ' + rupiah(target) + ' di kartu' : '');
          gambar();
        };
        async function ambil() {
          if (!siap || sedang || lengkap()) return;
          const n = ++nomor;
          sedang = true;
          tombolAksi();
          let gagal = false;
          try { await muatSemua(frame, d => { if (n === nomor) lapor(d); }, () => n !== nomor, cfg); } catch (e) { gagal = true; }
          if (n !== nomor) return;
          sedang = false;
          lapor(bacaJurnal(frame.contentDocument, cfg));
          if (gagal) teks.textContent = 'Gagal memuat lanjutan, klik "Muat semua data" lagi. ' + teks.textContent;
          tombolAksi();
        }
        aksi.addEventListener('click', () => {
          if (!sedang) return ambil();
          nomor++;
          sedang = false;
          tombolAksi();
        });

        const tombolTab = ['Riwayat', 'Analisa'].map((n, i) => {
          const b = buat('button', 'flex:0 0 auto;padding:9px 22px;border:0;border-bottom:3px solid transparent;background:none;cursor:pointer;font-weight:600', n);
          b.type = 'button';
          b.addEventListener('click', () => pilih(i));
          if (i === 1) b.style.order = '-1'; // Analisa tampil di sebelah kiri
          tab.appendChild(b);
          return b;
        });
        function pilih(i) {
          tombolTab.forEach((b, j) => {
            b.style.borderBottomColor = i === j ? '#3498d4' : 'transparent';
            b.style.color = i === j ? '#3498d4' : '#666';
          });
          analisa.style.display = i === 1 ? 'flex' : 'none';
          if (i !== 1) return;
          if (!siap) { teks.textContent = 'Memuat data...'; aksi.style.display = 'none'; return; }
          lapor(bacaJurnal(frame.contentDocument, cfg));
          tombolAksi();
          ambil();
        }
        frame.addEventListener('load', () => {
          nomor++;
          sedang = false;
          siap = false;
          try {
            const doc = frame.contentDocument;
            if (!doc.querySelector('table.data_table')) return;
            const style = doc.createElement('style');
            style.textContent = CSS_BEBAN;
            doc.body.appendChild(style);
            doc.addEventListener('keydown', onKey);
            siap = true;
          } catch (e) { return; }
          if (analisa.style.display === 'flex') pilih(1);
        });
        ov.bukaAnalisa = () => pilih(1);
        pilih(1); // Analisa tampil dulu
        frame.src = url;
        document.addEventListener('keydown', onKey);
        tampilkan(ov, true);
      }

      // ===== tombol di kartu =====

      const PANEL = [
        { link: LINK, tombol: 'dt-btn', panel: 'dt-overlay', buka },
        ...[
          { target: 1, tombol: 'bb-btn', panel: 'bb-overlay', nama: 'Beban', arah: 1, rinci: rinciBeban, akun: 'Per Akun Beban', sumber: 'Per Kas / Bank' },
          { target: 2, tombol: 'dm-btn', panel: 'dm-overlay', nama: 'Dana Masuk', arah: 1, rinci: rinciDana, akun: 'Per Jenis Transaksi', sumber: 'Per Pihak / Rincian' },
          { target: 3, tombol: 'dk-btn', panel: 'dk-overlay', nama: 'Dana Keluar', arah: -1, rinci: rinciDana, akun: 'Per Jenis Transaksi', sumber: 'Per Pihak / Rincian' },
        ].map(c => ({ ...c, link: 'a[href*="table_data_transaksi_hari_ini"][href*="target=' + c.target + '"]', buka: (url, kartu) => bukaJurnal(url, kartu, c) })),
      ];

      function tandaiTombol() {
        PANEL.forEach(p => {
          const btn = document.querySelector('.' + p.tombol);
          const el = document.getElementById(p.panel);
          const teks = el && el.style.display !== 'none' ? 'Tutup \u25B4' : 'Detail \u25BE';
          if (!btn) return;
          if (btn.textContent !== teks) btn.textContent = teks;
          const buka = teks.startsWith('Tutup');
          btn.style.background = buka ? '#3498d4' : '#fff';
          btn.style.color = buka ? '#fff' : '#3498d4';
        });
      }

      // panel jadi popup di tengah layar; tutup lewat tombol ×, klik latar gelap, atau Esc
      function jadikanPopup(ov) {
        ov.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center';
        const box = ov.firstChild;
        box.style.width = 'min(1100px, calc(100vw - 24px))';
        box.style.height = 'min(760px, calc(100% - 24px))';
        box.style.boxShadow = '0 10px 40px rgba(0,0,0,.35)';
        const kepala = box.firstChild;
        Object.assign(kepala.style, { display: 'flex', justifyContent: 'flex-start', alignItems: 'center', gap: '6px' });
        const tutup = document.createElement('button');
        tutup.type = 'button';
        tutup.className = 'dt-tutup';
        tutup.textContent = '\u00D7';
        tutup.title = 'Tutup (Esc)';
        tutup.style.cssText = 'background:none;border:0;color:#fff;font-size:22px;line-height:1;cursor:pointer;padding:0 4px;margin-left:auto';
        tutup.addEventListener('click', () => tampilkan(ov, false));
        kepala.appendChild(tutup);
        ov.addEventListener('click', e => { if (e.target === ov) tampilkan(ov, false); });
        document.body.appendChild(ov);
      }

      // tampil / sembunyi; isi panel tidak dibuang, jadi data tidak dimuat ulang
      function tampilkan(el, tampil) {
        if (tampil) PANEL.forEach(p => { // hanya satu panel yang terbuka
          const lain = document.getElementById(p.panel);
          if (lain && lain !== el) lain.style.display = 'none';
        });
        el.style.display = tampil ? 'flex' : 'none';
        document.documentElement.style.overflow = tampil ? 'hidden' : ''; // halaman di belakang tidak ikut scroll
        tandaiTombol();
      }

      function onKey(e) {
        if (e.key !== 'Escape') return;
        PANEL.forEach(p => {
          const el = document.getElementById(p.panel);
          if (el && el.style.display !== 'none') tampilkan(el, false);
        });
      }

      function buka(url, kartu) {
        const lama = document.getElementById('dt-overlay');
        if (lama) return tampilkan(lama, lama.style.display === 'none');
        const ov = document.createElement('div');
        ov.id = 'dt-overlay';
        ov.innerHTML =
          '<div id="dt-box" style="width:100%;height:min(760px,calc(100vh - 24px));border:1px solid #3498d4;border-radius:8px;box-sizing:border-box;background:#fff;overflow:hidden;display:flex;flex-direction:column">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 14px;background:#3498d4;color:#fff;font-weight:600">' +
          '<span>Detail Penjualan + Servis <span style="font-weight:400;font-size:11px;opacity:.85">v' + VERSI + '</span> <span id="dt-load" style="font-weight:400">(memuat...)</span></span>' +
          '</div><iframe id="dt-frame" style="flex:1;width:100%;border:0"></iframe></div>';
        jadikanPopup(ov);
        const frame = ov.querySelector('#dt-frame');
        pasangTab(ov);
        pasangLoading(ov);
        frame.addEventListener('load', () => {
          ov.querySelector('#dt-load').textContent = '';
          try {
            const doc = frame.contentDocument;
            const style = doc.createElement('style');
            style.textContent = CSS;
            doc.body.appendChild(style);
            doc.addEventListener('keydown', onKey);
            aturScroll(frame);
          } catch (e) {}
        });
        frame.src = url;
        document.addEventListener('keydown', onKey);
        tampilkan(ov, true);
      }

      function pasang() {
        PANEL.forEach(p => {
          const link = document.querySelector(p.link);
          if (!link) return;
          const isi = link.closest('.content_transaksi');
          const kartu = isi && isi.parentElement;
          if (!kartu || kartu.querySelector('.' + p.tombol)) return;
          if (getComputedStyle(kartu).position === 'static') kartu.style.position = 'relative';
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = p.tombol;
          btn.textContent = 'Detail';
          btn.style.cssText = 'position:absolute;left:5px;bottom:5px;z-index:5;padding:1px 8px;font-size:11px;border:1px solid #3498d4;border-radius:4px;background:#fff;color:#3498d4;cursor:pointer';
          btn.addEventListener('click', e => {
            e.preventDefault();
            e.stopPropagation();
            p.buka(document.querySelector(p.link).href, kartu);
          });
          kartu.appendChild(btn);
          tandaiTombol();
        });
      }

      pasang();
      // kartu bisa dirender ulang (tombol Refresh), jadi pasang lagi bila hilang
      new MutationObserver(pasang).observe(document.body, { childList: true, subtree: true });
    }
})();
