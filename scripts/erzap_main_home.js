// ==UserScript==
// @name         Erzap - Main Home
// @namespace    http://tampermonkey.net/
// @version      1.29.0
// @description  Home: tombol menu tambahan (Lihat stok, Data PO, Proses Pesanan, Smart Repair, Neraca, Transfer Kas/Bank, Kirim Barang, Data Hutang, Data Piutang, Lihat Saldo, Beban Baru, Transaksi Kas).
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
    console.log('[erzap_main_home.js] v1.29.0 aktif di ' + location.pathname);

    const rapih = (t) => (t || '').replace(/\s+/g, ' ').trim();

    // ====== HAK AKSES & FITUR (JSON) ======
    // public  = semua user. private = hanya role yang punya fitur itu ("*" = semua).
    // Fitur: tombolMenu (tombol menu tambahan di beranda).
    const AKSES_JSON = `{
        "public": ["tombolMenu"],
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
        { after: 'Transfer Kas/Bank', icon: 'fa-exchange',       text: 'Transaksi Kas',   href: '/jurnals/index_transaksi_kas/new' }
      ];
      const ALL_TILES = ['Produk', 'Pembelian', 'Penjualan', 'POS', 'Laba Rugi', 'Hitung Kas',
        'Lihat stok', 'Data PO', 'Proses Pesanan', 'Smart Repair', 'Neraca', 'Transfer Kas/Bank',
        'Kirim Barang', 'Data Hutang', 'Data Piutang', 'Lihat Saldo', 'Beban Baru', 'Transaksi Kas'];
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
          if (t === 'Transfer Kas/Bank') {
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
})();
