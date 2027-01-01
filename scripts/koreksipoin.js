// ==UserScript==
// @name         ERZAP - Koreksi Point di Daftar Pelanggan
// @namespace    erzap-koreksipoin
// @version      1.10.1
// @description  Tombol Koreksi Point di bawah nama pelanggan pada Daftar Data Pelanggan
// @match        https://*.erzap.com/pelanggans*
// @grant        none
// @run-at       document-idle
// @world        main
// ==/UserScript==

(function () {
  'use strict';
  const rapih = (t) => (t || '').replace(/\s+/g, ' ').trim();

  // ====== HAK AKSES & FITUR (JSON) ======
  // public  = semua user. private = hanya role yang punya fitur itu ("*" = semua).
  // Fitur: koreksiPoin (tombol Koreksi Point satuan dan massal, centang penanda di Daftar Data Pelanggan).
  const AKSES_JSON = `{
    "public": [],
    "private": ["koreksiPoin"],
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
      console.error('[koreksipoin.js] AKSES_JSON tidak valid -> akses ditutup:', err.message);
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
  (function () {
    'use strict';

    const CSS = `
    .kp-btn{display:inline-block;margin-top:4px;padding:2px 8px;font-size:11px;font-weight:600;color:#fff;background:#3498db;border:0;border-radius:4px;cursor:pointer;white-space:nowrap}
    .kp-btn:hover{background:#217dbb}
    .kp-bg{position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.45);display:flex;align-items:flex-start;justify-content:center;padding-top:80px}
    .kp-box{margin:0;padding:0;width:420px;max-width:92vw;background:#fff;border-radius:8px;box-shadow:0 10px 40px rgba(0,0,0,.3);overflow:hidden;color:#333;text-align:left}
    .kp-head{background:#3498db;color:#fff;padding:12px 16px;font-size:16px;font-weight:600}
    .kp-body{padding:16px}
    .kp-body label{display:block;margin:0 0 4px;font-weight:600}
    .kp-body input,.kp-body textarea{display:block;width:100%;box-sizing:border-box;margin:0 0 12px;padding:6px 8px;border:1px solid #ccc;border-radius:4px}
    .kp-body input[readonly]{background:#eee}
    .kp-info{min-height:18px;margin-bottom:8px;font-size:12px}
    .kp-foot{display:flex;justify-content:flex-end;gap:8px;padding:12px 16px;border-top:1px solid #eee}
    .kp-foot button{padding:6px 16px;border-radius:4px;border:1px solid #ccc;background:#fff;cursor:pointer}
    .kp-foot .kp-ok{background:#27ae60;border-color:#27ae60;color:#fff}
    .kp-foot button:disabled{opacity:.5;cursor:default}`;

    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);

    // Ambil form koreksi poin asli dari halaman detail pelanggan (nilai selalu terbaru)
    async function ambilForm(id) {
      const res = await fetch('/pelanggans/' + id, { credentials: 'same-origin', cache: 'no-store' });
      if (!res.ok) throw new Error('Gagal membuka data pelanggan (' + res.status + ')');
      const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
      const form = doc.querySelector('#new_pelanggan_point');
      if (!form) throw new Error('Form Koreksi Point tidak ada. Cek login atau hak akses.');
      return form;
    }

    const nilaiDari = form => form.querySelector('#pelanggan_point_nilai_aktual').value.trim();

    function kolom(table, judul) {
      return [...table.querySelectorAll('thead th')].findIndex(th => th.textContent.trim() === judul);
    }

    function bukaPopup(id, nama, tr) {
      if (document.querySelector('.kp-bg')) return;
      const bg = document.createElement('div');
      bg.className = 'kp-bg';
      bg.innerHTML = `
        <form class="kp-box" autocomplete="off">
          <div class="kp-head">Koreksi Point - <span class="kp-nama"></span></div>
          <div class="kp-body">
            <label>Nilai Sebelum Koreksi</label><input class="kp-lama" readonly>
            <label>Nilai Setelah Dikoreksi</label><input class="kp-baru" value="0" inputmode="numeric" placeholder="Total poin yang benar">
            <label>Keterangan</label><textarea class="kp-ket" rows="3"></textarea>
            <div class="kp-info">Memuat data...</div>
          </div>
          <div class="kp-foot">
            <button type="button" class="kp-tutup">Tutup</button>
            <button type="submit" class="kp-ok" disabled>Proses</button>
          </div>
        </form>`;
      document.body.appendChild(bg);

      const $ = s => bg.querySelector(s);
      const ok = $('.kp-ok'), info = $('.kp-info'), baru = $('.kp-baru');
      let sibuk = false;

      const pesan = (teks, warna) => { info.textContent = teks; info.style.color = warna || '#555'; };
      const tutup = () => { if (!sibuk) { bg.remove(); document.removeEventListener('keydown', esc); } };
      const esc = e => { if (e.key === 'Escape') tutup(); };
      document.addEventListener('keydown', esc);

      $('.kp-nama').textContent = nama;
      $('.kp-tutup').onclick = tutup;

      const iPoin = kolom(tr.closest('table'), 'Total Point');
      let lama = Number(tr.cells[iPoin].textContent.replace(/,/g, ''));
      $('.kp-lama').value = lama.toLocaleString('en-US');
      ok.disabled = false;
      pesan('');
      baru.focus();

      baru.oninput = () => {
        const v = baru.value.trim();
        // Proses mati kalau isian kosong/salah atau poin tidak berubah (misal sudah 0)
        ok.disabled = !/^-?\d+$/.test(v) || Number(v) === lama;
        if (!/^-?\d+$/.test(v)) return pesan(v ? 'Isi angka bulat tanpa titik/koma.' : '', '#c0392b');
        if (Number(v) === lama) return pesan('Poin sudah ' + lama.toLocaleString('en-US') + ', tidak ada yang diubah.');
        pesan('Sebelum ' + lama.toLocaleString('en-US') + ' \u2192 Sesudah ' + Number(v).toLocaleString('en-US'));
      };

      baru.oninput();
      baru.select();

      $('form').onsubmit = async e => {
        e.preventDefault();
        if (sibuk) return;
        const v = baru.value.trim();
        if (!/^-?\d+$/.test(v)) return pesan('Nilai Setelah Dikoreksi wajib diisi angka bulat.', '#c0392b');

        sibuk = true;
        ok.disabled = true;
        pesan('Menyimpan...');
        let terkirim = false;
        try {
          const form = await ambilForm(id);
          lama = Number(nilaiDari(form));
          $('.kp-lama').value = lama.toLocaleString('en-US');
          form.querySelector('#pelanggan_point_nilai_penyesuaian').value = v;
          form.querySelector('#pelanggan_point_keterangan').value = $('.kp-ket').value.trim();
          const qs = new URLSearchParams(new FormData(form)).toString();
          terkirim = true;
          const res = await fetch(form.getAttribute('action') + '?' + qs, {
            credentials: 'same-origin',
            headers: { 'X-Requested-With': 'XMLHttpRequest', Accept: 'text/javascript' }
          });
          if (!res.ok) throw new Error('Server menolak (' + res.status + ')');

          // Pastikan benar-benar tersimpan
          const akhir = nilaiDari(await ambilForm(id));
          if (Number(akhir) !== Number(v)) throw new Error('Total poin masih ' + akhir);

          const i = kolom(tr.closest('table'), 'Total Point');
          if (i >= 0 && tr.cells[i]) tr.cells[i].textContent = akhir;
          pesan('Berhasil. Sebelum ' + $('.kp-lama').value + ' \u2192 Sesudah ' + Number(akhir).toLocaleString('en-US') + '.', '#27ae60');
        } catch (err) {
          pesan(err.message + (terkirim ? '. Cek tab Data Poin pelanggan ini sebelum mengulang.' : ''), '#c0392b');
          ok.disabled = !/^-?\d+$/.test(baru.value.trim()); // boleh coba lagi setelah gagal (nilai koreksi bersifat absolut, aman diulang)
        } finally {
          sibuk = false;
        }
      };
    }

    function pasang() {
      const table = document.querySelector('table#data_table');
      if (!table) return;
      const iNama = kolom(table, 'Nama');
      if (iNama < 0) return;
      table.querySelectorAll('tbody tr').forEach(tr => {
        const sel = tr.cells[iNama];
        if (!sel || sel.querySelector('.kp-btn')) return;
        const link = [...tr.querySelectorAll('a[href]')].find(a => /\/pelanggans\/\d+(\?|$)/.test(a.getAttribute('href')));
        if (!link) return;
        const id = link.getAttribute('href').match(/\/pelanggans\/(\d+)/)[1];
        const nama = sel.textContent.trim();
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'kp-btn';
        btn.textContent = 'Koreksi Point';
        btn.onclick = e => { e.preventDefault(); e.stopPropagation(); bukaPopup(id, nama, tr); };
        sel.append(document.createElement('br'), btn);
      });
    }

    pasang();
    new MutationObserver(pasang).observe(document.body, { childList: true, subtree: true });
  })();

  // Tombol "Koreksi Point Massal" untuk pelanggan yang dicentang di halaman ini
  (function () {
    'use strict';
    const KUNCI = 'kp-keterangan';
    let teks = '';
    try { teks = localStorage.getItem(KUNCI) || ''; } catch (e) { /* abaikan */ }

    const judul = [...document.querySelectorAll('h1,h2,h3,h4')].find(h => h.textContent.trim().startsWith('Daftar Data Pelanggan'));
    if (!judul || document.querySelector('.kp-massal')) return;

    const style = document.createElement('style');
    style.textContent = '.kp-daftar{max-height:220px;overflow:auto;border:1px solid #ddd;border-radius:4px;margin-bottom:8px;font-size:12px}.kp-daftar table{width:100%;border-collapse:collapse}.kp-daftar th,.kp-daftar td{padding:4px 8px;border-bottom:1px solid #eee;text-align:left}.kp-daftar th{background:#f4f6f8;position:sticky;top:0;z-index:1}.kp-daftar th:first-child,.kp-daftar td:first-child{text-align:left}';
    document.head.appendChild(style);

    const fmt = n => Number(n).toLocaleString('en-US');
    async function ambilForm(id) {
      const res = await fetch('/pelanggans/' + id, { credentials: 'same-origin', cache: 'no-store' });
      if (!res.ok) throw new Error('Gagal membuka data pelanggan (' + res.status + ')');
      const form = new DOMParser().parseFromString(await res.text(), 'text/html').querySelector('#new_pelanggan_point');
      if (!form) throw new Error('Form Koreksi Point tidak ada. Cek login atau hak akses.');
      return form;
    }
    const nilaiDari = f => Number(f.querySelector('#pelanggan_point_nilai_aktual').value);

    function buka() {
      if (document.querySelector('.kp-bg')) return;
      const pilih = [...document.querySelectorAll('#data_table tbody .kp-cek:checked')].map(c => {
        const tr = c.closest('tr');
        const i = [...tr.closest('table').querySelectorAll('thead th')].findIndex(th => th.textContent.trim() === 'Nama');
        const sel = tr.cells[i].cloneNode(true);
        sel.querySelectorAll('button').forEach(b => b.remove());
        return { id: c.dataset.id, nama: sel.textContent.trim(), tr };
      });
      // urutkan dari poin terbesar ke terkecil
      const poin = p => {
        const i = [...p.tr.closest('table').querySelectorAll('thead th')].findIndex(th => th.textContent.trim() === 'Total Point');
        return Number(p.tr.cells[i].textContent.replace(/,/g, ''));
      };
      pilih.sort((a, b) => poin(b) - poin(a));
      // pelanggan dengan poin 0 dilewati
      const nol = pilih.filter(p => poin(p) === 0).length;
      pilih.splice(0, pilih.length, ...pilih.filter(p => poin(p) !== 0));

      const bg = document.createElement('div');
      bg.className = 'kp-bg';
      bg.innerHTML = `
        <form class="kp-box" autocomplete="off">
          <div class="kp-head">Koreksi Point Massal</div>
          <div class="kp-body">
            <label>Nilai Setelah Dikoreksi (sama untuk semua)</label><input class="kp-baru" value="0" inputmode="numeric" placeholder="Total poin yang benar">
            <label>Keterangan</label><textarea class="kp-massket" rows="2"></textarea>
            <div class="kp-daftar"><table><thead><tr><th>Nama</th><th>Sebelum</th><th>Sesudah</th></tr></thead><tbody></tbody></table></div>
            <div class="kp-info"></div>
          </div>
          <div class="kp-foot">
            <button type="button" class="kp-tutup">Tutup</button>
            <button type="submit" class="kp-ok" disabled>Proses</button>
          </div>
        </form>`;
      document.body.appendChild(bg);
      const $ = s => bg.querySelector(s);
      const ok = $('.kp-ok'), info = $('.kp-info'), baru = $('.kp-baru'), ket = $('.kp-massket'), tutup = $('.kp-tutup');
      let siap = false, jalan = false, stop = false, yakin = false;
      const pesan = (t, w) => { info.textContent = t; info.style.color = w || '#555'; };
      ket.value = teks;

      pilih.forEach(p => {
        const r = $('.kp-daftar tbody').insertRow();
        r.insertCell().textContent = p.nama;
        p.sel = r.insertCell();
        p.sel.textContent = '...';
        p.ses = r.insertCell();
        p.ses.textContent = '-';
      });

      const valid = () => /^-?\d+$/.test(baru.value.trim());
      const segar = () => {
        yakin = false;
        pilih.forEach(p => {
          if (p.lama === undefined) return;
          p.sel.textContent = fmt(p.lama);
          p.ses.textContent = valid() ? fmt(baru.value.trim()) : '-';
        });
        ok.textContent = 'Proses ' + pilih.length + ' pelanggan';
        ok.disabled = !(siap && valid() && pilih.some(p => p.lama !== Number(baru.value.trim())));
      };
      baru.oninput = segar;

      tutup.onclick = () => {
        if (jalan) { stop = true; pesan('Berhenti setelah pelanggan yang sedang diproses...'); return; }
        bg.remove();
      };

      if (!pilih.length) {
        $('.kp-daftar').style.display = 'none';
        pesan(nol ? 'Semua yang dicentang poinnya sudah 0, dilewati.' : 'Belum ada pelanggan yang dicentang.', '#c0392b');
        return;
      }

      // nilai sebelum diambil dari kolom Total Point agar langsung tampil
      pilih.forEach(p => {
        const i = [...p.tr.closest('table').querySelectorAll('thead th')].findIndex(th => th.textContent.trim() === 'Total Point');
        p.lama = Number(p.tr.cells[i].textContent.replace(/,/g, ''));
      });
      siap = true;
      if (nol) pesan(nol + ' pelanggan dengan poin 0 dilewati.');

      $('form').onsubmit = async e => {
        e.preventDefault();
        if (!siap || jalan || !valid()) return;
        const v = Number(baru.value.trim());
        if (!yakin) {
          yakin = true;
          ok.textContent = 'Ya, ubah ' + pilih.length + ' pelanggan';
          pesan('Total poin ' + pilih.length + ' pelanggan akan menjadi ' + fmt(v) + '. Klik sekali lagi untuk menyimpan.', '#c0392b');
          return;
        }
        jalan = true;
        ok.disabled = baru.disabled = ket.disabled = true;
        tutup.textContent = 'Berhenti';
        teks = ket.value.trim();
        try { localStorage.setItem(KUNCI, teks); } catch (err) { /* abaikan */ }

        let sukses = 0, lewati = 0, gagal = '';
        for (const p of pilih) {
          if (stop) break;
          // jeda 2 detik antar pelanggan
          if (p !== pilih[0]) {
            pesan('Jeda 2 detik...');
            await new Promise(r => setTimeout(r, 2000));
            if (stop) break;
          }
          pesan('Memproses ' + p.nama + '...');
          let terkirim = false;
          try {
            const form = await ambilForm(p.id);
            p.sel.textContent = fmt(nilaiDari(form));
            if (nilaiDari(form) === v || nilaiDari(form) === 0) { lewati++; p.ses.textContent = fmt(nilaiDari(form)) + ' (dilewati)'; continue; }
            form.querySelector('#pelanggan_point_nilai_penyesuaian').value = v;
            form.querySelector('#pelanggan_point_keterangan').value = teks;
            const qs = new URLSearchParams(new FormData(form)).toString();
            terkirim = true;
            const res = await fetch(form.getAttribute('action') + '?' + qs, {
              credentials: 'same-origin',
              headers: { 'X-Requested-With': 'XMLHttpRequest', Accept: 'text/javascript' }
            });
            if (!res.ok) throw new Error('Server menolak (' + res.status + ')');
            const akhir = nilaiDari(await ambilForm(p.id));
            if (akhir !== v) throw new Error('Total poin masih ' + fmt(akhir));
            sukses++;
            const centang = document.createElement('span');
            centang.textContent = ' \u2713';
            centang.style.cssText = 'color:#27ae60;font-weight:700';
            p.ses.appendChild(centang);
            const i = [...p.tr.closest('table').querySelectorAll('thead th')].findIndex(th => th.textContent.trim() === 'Total Point');
            if (i >= 0) p.tr.cells[i].textContent = fmt(akhir);
          } catch (err) {
            gagal = p.nama + ': ' + err.message + (terkirim ? '. Cek tab Data Poin sebelum mengulang.' : '');
            p.ses.textContent = 'gagal';
            break;
          }
        }
        jalan = false;
        tutup.textContent = 'Tutup';
        pesan(sukses + ' berhasil' + (lewati ? ', ' + lewati + ' dilewati' : '') + (stop ? ', dihentikan' : '') + (gagal ? '. Berhenti di ' + gagal : '.'), gagal ? '#c0392b' : '#27ae60');
      };
      segar();
    }

    const tombol = document.createElement('button');
    tombol.type = 'button';
    tombol.className = 'kp-btn kp-massal';
    tombol.style.cssText = 'margin:0 0 0 12px;padding:6px 14px;font-size:13px;vertical-align:middle';
    tombol.textContent = 'Koreksi Point Massal';
    tombol.onclick = buka;
    judul.appendChild(tombol);

    // keterangan terakhir ikut terisi di popup Koreksi Point satuan
    new MutationObserver(() => {
      const k = document.querySelector('.kp-ket');
      if (k && !k.dataset.massal) { k.dataset.massal = '1'; k.value = teks; }
    }).observe(document.body, { childList: true });
  })();

  // Ikon tombol
  (function () {
    const s = document.createElement('style');
    s.textContent = `.kp-btn::before{content:'';display:inline-block;width:1.15em;height:1.15em;margin-right:5px;vertical-align:-.2em;background:url("data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A//www.w3.org/2000/svg%27%20viewBox%3D%270%200%2024%2024%27%20fill%3D%27none%27%20stroke%3D%27white%27%20stroke-width%3D%272.4%27%20stroke-linecap%3D%27round%27%20stroke-linejoin%3D%27round%27%3E%3Cpath%20d%3D%27M21%2012a9%209%200%200%201-15.5%206.2L3%2016M3%2012a9%209%200%200%201%2015.5-6.2L21%208M21%203v5h-5M3%2021v-5h5%27/%3E%3C/svg%3E") center/contain no-repeat}
  .kp-btn.kp-isi::before{background-image:url("data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A//www.w3.org/2000/svg%27%20viewBox%3D%270%200%2024%2024%27%20fill%3D%27none%27%20stroke%3D%27white%27%20stroke-width%3D%272.4%27%20stroke-linecap%3D%27round%27%20stroke-linejoin%3D%27round%27%3E%3Cpath%20d%3D%27M12%2020h9M16.5%203.5a2.1%202.1%200%20013%203L7%2019l-4%201%201-4z%27/%3E%3C/svg%3E")}`;
    document.head.appendChild(s);
  })();

  // Centang penanda (terpisah dari centang hapus massal bawaan ERZAP)
  (function () {
    'use strict';
    const KUNCI = 'kp-tanda';
    let tanda;
    try { tanda = new Set(JSON.parse(localStorage.getItem(KUNCI) || '[]')); } catch (e) { tanda = new Set(); }
    const simpan = () => { try { localStorage.setItem(KUNCI, JSON.stringify([...tanda])); } catch (e) { /* berlaku sampai refresh */ } };

    const style = document.createElement('style');
    style.textContent = 'input.kp-cek{cursor:pointer;width:14px;height:14px;margin:4px 6px 0 0!important;vertical-align:middle}.kp-grup{display:inline-flex;align-items:stretch;margin-top:4px;white-space:nowrap}.kp-grup .kp-kotak{display:inline-flex;flex:none;width:auto!important;min-width:0!important;align-items:center;padding:0 6px!important;margin:0!important;background:#3498db;border-radius:4px 0 0 4px;border-right:1px solid rgba(255,255,255,.55);cursor:pointer}.kp-grup .kp-kotak input.kp-cek{margin:0!important;width:13px;height:13px}.kp-grup .kp-btn{margin:0!important;border-radius:0 4px 4px 0}.kp-grup-judul{margin-top:0}.kp-grup-judul .kp-kotak{padding:0 10px!important}.kp-grup-judul input.kp-cek{width:15px!important;height:15px!important}.kp-semua{display:inline-block;margin-left:12px;font-size:13px;font-weight:600;vertical-align:middle;cursor:pointer}.kp-semua input.kp-cek{margin:0 6px 0 0!important}';
    document.head.appendChild(style);

    // centang sendiri di samping tombol Koreksi Point; kolom tabel dan centang bawaan ERZAP tidak diubah
    const buatCek = judul => {
      const cek = document.createElement('input');
      cek.type = 'checkbox';
      cek.className = 'kp-cek';
      cek.title = judul;
      cek.onclick = e => e.stopPropagation();
      return cek;
    };

    const barisCek = () => [...document.querySelectorAll('#data_table tbody .kp-cek')];
    const sinkron = cek => { cek.checked = tanda.has(cek.dataset.id); };
    const sinkronKepala = () => {
      const kepala = document.querySelector('.kp-semua input');
      const semua = barisCek();
      if (kepala) kepala.checked = semua.length > 0 && semua.every(c => c.checked);
    };
    const ubah = (cek, ya) => {
      ya ? tanda.add(cek.dataset.id) : tanda.delete(cek.dataset.id);
      sinkron(cek);
    };

    function pasang() {
      let baru = false;
      document.querySelectorAll('table#data_table tbody tr').forEach(tr => {
        const asli = tr.querySelector('input.check_box_multi_pelanggan');
        const tombol = tr.querySelector('button.kp-btn');
        if (!asli || !tombol || tr.querySelector('.kp-cek')) return;
        const cek = buatCek('Tandai pelanggan ini');
        cek.dataset.id = asli.value;
        cek.onchange = () => { ubah(cek, cek.checked); simpan(); sinkronKepala(); };
        // centang dan tombol disatukan
        const grup = document.createElement('span');
        grup.className = 'kp-grup';
        const kotak = document.createElement('label');
        kotak.className = 'kp-kotak';
        kotak.onclick = e => e.stopPropagation();
        kotak.append(cek);
        tombol.before(grup);
        grup.append(kotak, tombol);
        sinkron(cek);
        baru = true;
      });
      // "Tandai semua" di samping tombol massal, di luar tabel
      const massal = document.querySelector('.kp-massal');
      if (massal && !document.querySelector('.kp-semua')) {
        const label = document.createElement('label');
        label.className = 'kp-kotak kp-semua';
        label.title = 'Tandai semua di halaman ini';
        const kepala = buatCek('Tandai semua di halaman ini');
        kepala.onchange = () => { barisCek().forEach(c => ubah(c, kepala.checked)); simpan(); };
        label.append(kepala);
        // disatukan dengan tombol massal, jaraknya dari judul mengikuti tombol
        const grup = document.createElement('span');
        grup.className = 'kp-grup kp-grup-judul';
        grup.style.marginLeft = getComputedStyle(massal).marginLeft;
        grup.style.verticalAlign = getComputedStyle(massal).verticalAlign;
        massal.before(grup);
        grup.append(label, massal);
        baru = true;
      }
      if (baru) sinkronKepala();
    }

    pasang();
    new MutationObserver(pasang).observe(document.body, { childList: true, subtree: true });
  })();

  // Nomor versi di kepala popup
  (function () {
    const versi = typeof GM_info !== 'undefined' ? GM_info.script.version : '1.10.1';
    const s = document.createElement('style');
    s.textContent = `.kp-head::after{content:'V${versi}';float:right;font-size:11px;font-weight:400;opacity:.8}`;
    document.head.appendChild(s);
  })();

  // Rapikan lagi lebar judul dan isi tabel setelah tombol dan centang ditambahkan
  (function () {
    'use strict';
    const rapikan = () => {
      const $ = window.jQuery;
      if ($ && $.fn.dataTable && document.querySelector('.dataTables_scroll #data_table')) {
        $('#data_table').dataTable().fnAdjustColumnSizing(false);
      }
    };
    setTimeout(rapikan, 300);
    setTimeout(rapikan, 1500);
  })();
  }

  let percobaan = 0;
  (function tunggu() {
    if (namaUser()) {
      if (bolehFitur('koreksiPoin')) mulai();
      return;
    }
    if (++percobaan < 60) setTimeout(tunggu, 500);
  })();
})();
