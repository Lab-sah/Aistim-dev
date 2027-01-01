// ==UserScript==
// @name         ERZAP - Koreksi Point di Daftar Pelanggan
// @namespace    erzap-koreksipoin
// @version      1.42.0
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
    style.textContent = '.kp-total{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin:0 0 6px}.kp-kartu{background:#eef6fc;border:1px solid #cfe5f5;border-radius:4px;padding:3px 4px;text-align:center;line-height:1.25}.kp-kartu small{display:block;font-size:10px;color:#666}.kp-kartu b{font-size:12px;color:#217dbb}.kp-nav{padding:0 7px;border:0;border-radius:3px;background:#3498db;color:#fff;font-size:12px;line-height:15px;cursor:pointer}.kp-body label.kp-auto{display:flex;align-items:center;gap:6px;margin:0;cursor:pointer}.kp-foot .kp-sim{background:#27ae60;border-color:#27ae60;color:#fff}.kp-foot .kp-sim:disabled{opacity:.5;cursor:default}.kp-auto input{width:14px!important;height:14px!important;margin:0!important}.kp-body label.kp-auto{background:#eef6fc;border:1px solid #cfe5f5;border-radius:4px;padding:7px 10px;color:#217dbb}.kp-body label.kp-auto:hover{border-color:#3498db}.kp-body label.kp-auto:has(input:checked){background:#eef6fc;border-color:#cfe5f5;color:#217dbb}.kp-nav:disabled{opacity:.4;cursor:default}.kp-kartu:has(.kp-nav){position:relative}.kp-kartu .kp-nav{position:absolute;top:0;bottom:0;width:22px;padding:0;font-size:18px;line-height:1;border-radius:0}.kp-nav[data-arah="-1"]{left:0;border-radius:3px 0 0 3px!important}.kp-nav[data-arah="1"]{right:0;border-radius:0 3px 3px 0!important}.kp-klik{cursor:pointer}.kp-klik:hover{border-color:#3498db}.kp-aktif{background:#3498db;border-color:#3498db}.kp-aktif small,.kp-aktif b{color:#fff!important}.kp-box:has(.kp-daftar){width:460px!important}.kp-daftar th,.kp-daftar td{white-space:normal}.kp-daftar{max-height:220px;overflow:auto;border:1px solid #ddd;border-radius:4px;margin-bottom:8px;font-size:12px}.kp-daftar table{width:100%;border-collapse:collapse}.kp-daftar th,.kp-daftar td{padding:4px 8px;border-bottom:1px solid #eee;text-align:left}.kp-daftar th{background:#f4f6f8;position:sticky;top:0;z-index:1}.kp-daftar th:first-child,.kp-daftar td:first-child{width:1%;text-align:left}.kp-daftar input[type=checkbox]{width:14px!important;height:14px!important;margin:0!important;vertical-align:middle;cursor:pointer}';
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
      const kolomKe = (tr, n) => tr.cells[[...tr.closest('table').querySelectorAll('thead th')].findIndex(th => th.textContent.trim() === n)];
      const barisDari = doc => [...doc.querySelectorAll('#data_table tbody input.check_box_multi_pelanggan')].map(c => {
        const tr = c.closest('tr');
        const sel = kolomKe(tr, 'Nama').cloneNode(true);
        sel.querySelectorAll('button,.kp-grup').forEach(b => b.remove());
        return { id: c.value, nama: sel.textContent.trim(), tr, lama: Number(kolomKe(tr, 'Total Point').textContent.replace(/,/g, '')) };
      });
      // nomor halaman dan alamatnya diambil dari tombol Sebelumnya / Berikutnya
      const tautan = kata => [...document.querySelectorAll('a')].find(a => a.textContent.includes(kata) && /[?&]page=\d+/.test(a.getAttribute('href') || ''));
      const nomor = a => Number(new URL(a.getAttribute('href'), location.href).searchParams.get('page'));
      const lanjut = tautan('Berikutnya'), balik = tautan('Sebelumnya');
      const halAsli = lanjut ? nomor(lanjut) - 1 : balik ? nomor(balik) + 1 : 1;
      const totalData = () => {
        const m = /dari total\s+([\d.,]+)\s+data/.exec((document.querySelector('.paginate_lite_info') || {}).textContent || '');
        return m ? m[1] : '';
      };
      // jumlah halaman = total data dibagi 50 (ERZAP menampilkan 50 data per halaman)
      const PER_HALAMAN = 50;
      const jumlahHal = () => {
        const t = Number(totalData().replace(/[.,]/g, ''));
        if (t) return Math.ceil(t / PER_HALAMAN);
        return lanjut ? 0 : halAsli;
      };
      const alamatHal = n => {
        const u = new URL((lanjut || balik).getAttribute('href'), location.href);
        u.searchParams.set('page', n);
        return u.href;
      };
      let pilih = [], nol = 0, hal = halAsli, memuat = false, auto = false;
      const kecuali = new Set(); // pelanggan yang centangnya dilepas saat Auto

      const bg = document.createElement('div');
      bg.className = 'kp-bg';
      bg.innerHTML = `
        <form class="kp-box" autocomplete="off">
          <div class="kp-head">Koreksi Point Massal</div>
          <div class="kp-body">
            <div class="kp-total"></div>
            <label class="kp-auto"><input type="checkbox" class="kp-autocek">Auto Koreksi Point</label>
            <label class="kp-auto kp-terus"><input type="checkbox" class="kp-terusin">Lanjut otomatis sampai habis</label>
            <label>Nilai Setelah Dikoreksi (sama untuk semua)</label><input class="kp-baru" value="0" inputmode="numeric" placeholder="Total poin yang benar">
            <label>Keterangan</label><textarea class="kp-massket" rows="2"></textarea>
            <div class="kp-daftar"><table><thead><tr><th><input type="checkbox" class="kp-pilihsemua" title="Pilih semua"></th><th>Nama</th><th>Sebelum</th><th>Sesudah</th></tr></thead><tbody></tbody></table></div>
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
      let jalan = false, stop = false, yakin = false;
      const pesan = (t, w) => {
        info.textContent = t;
        info.style.color = w || '#555';
        info.classList.toggle('kp-warn', /Klik sekali lagi/.test(t)); // konfirmasi tampil sebagai kartu peringatan
      };
      ket.value = teks;

      const muat = semuaBaris => {
        // urut dari poin terbesar, poin 0 dilewati
        pilih = semuaBaris.filter(p => p.lama !== 0).sort((a, b) => b.lama - a.lama);
        nol = semuaBaris.length - pilih.length;
        let tanda = [];
        try { tanda = JSON.parse(localStorage.getItem('kp-tanda') || '[]'); } catch (err) { /* abaikan */ }
        $('.kp-daftar tbody').textContent = '';
        pilih.forEach(p => {
          const r = $('.kp-daftar tbody').insertRow();
          const diDaftar = () => document.querySelector('#data_table .kp-cek[data-id="' + p.id + '"]');
          p.cek = document.createElement('input');
          p.cek.type = 'checkbox';
          const tersimpan = () => diDaftar() ? diDaftar().checked : JSON.parse(localStorage.getItem('kp-tanda') || '[]').includes(p.id);
          p.tersimpan = tersimpan;
          p.cek.checked = auto ? !kecuali.has(p.id) : tersimpan();
          // centang di popup ikut tersimpan sebagai tanda, juga untuk halaman lain
          p.cek.onchange = () => {
            if (auto) { // tanda tidak disimpan, hanya dicatat yang dikecualikan
              if (p.cek.checked) kecuali.delete(p.id); else kecuali.add(p.id);
              segar(); return;
            }
            const asli = diDaftar();
            if (asli) {
              if (asli.checked !== p.cek.checked) asli.click();
            } else {
              let t = [];
              try { t = JSON.parse(localStorage.getItem('kp-tanda') || '[]'); } catch (err) { /* abaikan */ }
              t = t.filter(id => id !== p.id);
              if (p.cek.checked) t.push(p.id);
              try { localStorage.setItem('kp-tanda', JSON.stringify(t)); } catch (err) { /* abaikan */ }
            }
            segar();
          };
          r.insertCell().appendChild(p.cek);
          r.insertCell().textContent = p.nama;
          p.sel = r.insertCell();
          p.ses = r.insertCell();
        });
        baru.disabled = ket.disabled = semua.disabled = $('.kp-autocek').disabled = $('.kp-terusin').disabled = false;
        $('.kp-daftar').style.display = pilih.length ? '' : 'none';
        segar();
        pesan(!pilih.length ? 'Tidak ada pelanggan berpoin di halaman ini.' : nol ? nol + ' pelanggan dengan poin 0 dilewati.' : '');
      };

      const pindah = async (n, saatProses) => {
        const maks = jumlahHal();
        if ((jalan && !saatProses) || memuat || n < 1 || (maks && n > maks)) return;
        memuat = true;
        ok.disabled = true;
        pesan('Memuat halaman ' + n + '...');
        try {
          let semuaBaris;
          if (n === halAsli) {
            semuaBaris = barisDari(document);
          } else {
            const res = await fetch(alamatHal(n), { credentials: 'same-origin', cache: 'no-store' });
            if (!res.ok) throw new Error('server ' + res.status);
            semuaBaris = barisDari(new DOMParser().parseFromString(await res.text(), 'text/html'));
            if (!semuaBaris.length) throw new Error('data tidak ditemukan, cek login');
          }
          hal = n;
          memuat = false;
          muat(semuaBaris);
        } catch (err) {
          memuat = false;
          segar();
          pesan('Gagal memuat halaman ' + n + ': ' + err.message, '#c0392b');
        }
      };

      const valid = () => /^-?\d+$/.test(baru.value.trim());
      const dipilih = () => pilih.filter(p => p.cek.checked);
      const semua = $('.kp-pilihsemua');
      let saring = false; // true = hanya tampilkan yang dipilih
      const kartuInfo = () => {
        const n = dipilih().length;
        const maks = jumlahHal();
        const panah = (arah, teksPanah, mati) => '<button type="button" class="kp-nav" data-arah="' + arah + '"' + (mati || jalan ? ' disabled' : '') + '>' + teksPanah + '</button>';
        const kartu = [['Halaman', panah(-1, '\u2039', hal <= 1) + ' ' + hal + (maks ? '/' + maks : '') + ' ' + panah(1, '\u203a', maks ? hal >= maks : !lanjut)], ['Dipilih', fmt(n)], ['Total Point', fmt(pilih.reduce((t, p) => t + (p.lama || 0), 0))]];
        if (totalData()) kartu.push(['Total data', totalData()]);
        $('.kp-total').innerHTML = kartu.map(k => '<div class="kp-kartu"><small>' + k[0] + '</small><b>' + k[1] + '</b></div>').join('');
        const kartuDipilih = $('.kp-total').children[1];
        kartuDipilih.classList.add('kp-klik');
        kartuDipilih.classList.toggle('kp-aktif', saring);
        kartuDipilih.title = saring ? 'Klik untuk tampilkan semua' : 'Klik untuk tampilkan yang dipilih saja';
        pilih.forEach(p => { p.cek.closest('tr').style.display = saring && !p.cek.checked ? 'none' : ''; });
      };
      $('.kp-total').onclick = e => {
        const nav = e.target.closest('.kp-nav');
        if (nav) { pindah(hal + Number(nav.dataset.arah)); return; }
        if (!e.target.closest('.kp-klik')) return;
        saring = !saring;
        kartuInfo();
      };
      let sisa = null; // proses yang dihentikan, bisa dilanjutkan
      const segar = () => {
        yakin = false;
        sisa = null;
        const n = dipilih().length;
        kartuInfo();
        semua.checked = n > 0 && n === pilih.length;
        semua.indeterminate = n > 0 && n < pilih.length;
        pilih.forEach(p => {
          if (p.lama === undefined) return;
          p.sel.textContent = fmt(p.lama);
          p.ses.textContent = p.cek.checked && valid() ? fmt(baru.value.trim()) : '-';
        });
        ok.textContent = 'Proses ' + n + ' pelanggan';
        ok.disabled = !(!memuat && valid() && dipilih().some(p => p.lama !== Number(baru.value.trim())));
      };
      baru.oninput = segar;
      const terusin = $('.kp-terusin');
      terusin.onchange = () => {
        // lanjut otomatis butuh Auto Koreksi Point
        if (terusin.checked && !auto) { $('.kp-autocek').checked = true; $('.kp-autocek').onchange({ target: $('.kp-autocek') }); }
        else segar();
      };
      $('.kp-autocek').onchange = e => {
        if (!e.target.checked) terusin.checked = false;
        auto = e.target.checked;
        kecuali.clear();
        pilih.forEach(p => { p.cek.checked = auto || p.tersimpan(); });
        segar();
      };
      semua.onchange = () => {
        const ya = semua.checked;
        pilih.forEach(p => { p.cek.checked = ya; p.cek.onchange(); });
      };

      tutup.onclick = () => {
        if (jalan) { stop = true; pesan('Berhenti setelah pelanggan yang sedang diproses...'); return; }
        bg.remove();
      };

      muat(barisDari(document));

      // kunci isian selama proses berjalan
      const kunci = () => {
        ok.disabled = baru.disabled = ket.disabled = semua.disabled = $('.kp-autocek').disabled = terusin.disabled = true;
        pilih.forEach(p => { p.cek.disabled = true; });
        bg.querySelectorAll('.kp-nav').forEach(b => { b.disabled = true; });
      };
      // muat ulang daftar dari halaman 1: yang sudah diubah keluar dari filter, penggantinya naik
      const berikutnya = async (v, beres) => {
        if (!lanjut && !balik) return [];
        // jarak 2 detik sebelum memuat ulang, Berhenti masih bisa diklik
        for (let d = 2; d > 0 && !stop; d--) {
          pesan('Memuat ulang data dalam ' + d + ' detik...');
          await new Promise(r => setTimeout(r, 1000));
        }
        for (let n = 1; !stop; n++) {
          pesan('Memuat data berikutnya (halaman ' + n + ')...');
          const res = await fetch(alamatHal(n), { credentials: 'same-origin', cache: 'no-store' });
          if (!res.ok) throw new Error('server ' + res.status);
          const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
          if (!doc.querySelector('#data_table')) throw new Error('daftar tidak ditemukan, cek login');
          const baris = barisDari(doc);
          if (!baris.length || stop) break;
          if (!baris.some(p => p.lama !== v && p.lama !== 0 && !beres.has(p.id) && !kecuali.has(p.id))) continue;
          hal = n;
          muat(baris);
          kunci();
          return dipilih().filter(p => p.lama !== v && !beres.has(p.id));
        }
        return [];
      };

      $('form').onsubmit = async e => {
        e.preventDefault();
        if (memuat || jalan || !valid()) return;
        const v = Number(baru.value.trim());
        const lanjutan = sisa && sisa.v === v ? sisa : null;
        const terus = lanjutan ? lanjutan.terus : terusin.checked;
        let target = lanjutan ? lanjutan.daftar : dipilih();
        if (!target.length) return;
        const semuanya = lanjutan ? lanjutan.semuanya
          : terus ? Math.max(target.length, Number(totalData().replace(/[.,]/g, '')) - kecuali.size) : target.length;
        if (!lanjutan && !yakin) {
          yakin = true;
          ok.textContent = 'Ya, ubah ' + fmt(semuanya) + ' pelanggan';
          pesan('Total poin ' + fmt(semuanya) + ' pelanggan' + (terus ? ' (semua halaman, berjalan otomatis)' : '')
            + ' akan menjadi ' + fmt(v) + '. Klik sekali lagi untuk menyimpan.', '#c0392b');
          return;
        }
        const beres = lanjutan ? lanjutan.beres : new Set();
        sisa = null;
        jalan = true; stop = false;
        kunci();
        tutup.textContent = 'Berhenti';
        teks = ket.value.trim();
        try { localStorage.setItem(KUNCI, teks); } catch (err) { /* abaikan */ }

        let sukses = lanjutan ? lanjutan.sukses : 0, lewati = lanjutan ? lanjutan.lewati : 0, gagal = '';
        while (true) {
        for (const p of target) {
          if (stop) break;
          if (beres.has(p.id)) continue;
          pesan('PROSES (' + (beres.size + 1) + '/' + Math.max(semuanya, beres.size + 1) + ') ' + p.nama);
          let terkirim = false;
          try {
            const form = await ambilForm(p.id);
            p.sel.textContent = fmt(nilaiDari(form));
            if (nilaiDari(form) === v || nilaiDari(form) === 0) { lewati++; p.ses.textContent = fmt(nilaiDari(form)) + ' (dilewati)'; beres.add(p.id); continue; }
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
            beres.add(p.id);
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
        if (!terus || stop || gagal) break;
        try {
          const baru2 = await berikutnya(v, beres);
          if (!baru2.length) break;
          target = baru2;
        } catch (err) {
          gagal = 'memuat data berikutnya: ' + err.message;
          break;
        }
        }
        jalan = false;
        tutup.textContent = 'Tutup';
        bg.querySelectorAll('.kp-nav').forEach(b => { b.disabled = false; });
        pesan((gagal ? 'Proses berhenti di ' + gagal + '. ' : stop ? 'Proses dihentikan. ' : 'Proses selesai. ')
          + sukses + ' berhasil' + (lewati ? ', ' + lewati + ' dilewati' : '') + '.', gagal ? '#c0392b' : '#27ae60');
        const belum = !stop && !gagal ? 0 : terus ? semuanya - beres.size : target.filter(p => !beres.has(p.id)).length;
        if (belum > 0) {
          sisa = { daftar: target, v, sukses, lewati, beres, terus, semuanya };
          ok.textContent = 'Ya, lanjutkan ' + fmt(belum) + ' pelanggan';
          ok.disabled = false;
        } else {
          ok.textContent = 'Proses';
          ok.disabled = true;
        }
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
    const ubah = (cek, ya) => {
      try { tanda = new Set(JSON.parse(localStorage.getItem(KUNCI) || '[]')); } catch (e) { /* pakai yang ada */ }
      ya ? tanda.add(cek.dataset.id) : tanda.delete(cek.dataset.id);
      sinkron(cek);
    };

    function pasang() {
      document.querySelectorAll('table#data_table tbody tr').forEach(tr => {
        const asli = tr.querySelector('input.check_box_multi_pelanggan');
        const tombol = tr.querySelector('button.kp-btn');
        if (!asli || !tombol || tr.querySelector('.kp-cek')) return;
        const cek = buatCek('Tandai pelanggan ini');
        cek.dataset.id = asli.value;
        cek.onchange = () => { ubah(cek, cek.checked); simpan(); };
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
      });
    }

    pasang();
    new MutationObserver(pasang).observe(document.body, { childList: true, subtree: true });
  })();

  // Nomor versi di kepala popup
  (function () {
    const versi = typeof GM_info !== 'undefined' ? GM_info.script.version : '1.42.0';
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


  // tombol Tutup berwarna merah selama bertuliskan Berhenti
  (function () {
    const g = document.createElement('style');
    g.textContent = '.kp-bg .kp-tutup.kp-merah{background:#d9534f!important;border-color:#c9302c!important;color:#fff!important}';
    document.head.appendChild(g);
    new MutationObserver(() => document.querySelectorAll('.kp-tutup').forEach(b =>
      b.classList.toggle('kp-merah', b.textContent.trim() === 'Berhenti')
    )).observe(document.body, { childList: true, subtree: true, characterData: true });
  })();

  // progress bar proses di bagian bawah popup
  (function () {
    const g = document.createElement('style');
    g.textContent = '.kp-prog{position:relative;height:16px;margin:6px 0 0;background:#e3f9ec;border:1px solid #3ddc84;border-radius:5px;overflow:hidden}'
      + '.kp-prog i{position:absolute;top:0;bottom:0;left:0;width:0;background:#3ddc84;transition:width .2s}'
      + '.kp-prog span{position:relative;display:block;text-align:center;font-size:11px;line-height:14px;font-weight:700;color:#073042}'
      ;
    document.head.appendChild(g);
    const segar = () => {
      const bg = document.querySelector('.kp-bg'), auto = bg && bg.querySelector('label.kp-auto');
      if (!auto) return;
      let bar = bg.querySelector('.kp-prog');
      if (!bar) {
        bar = document.createElement('div');
        bar.className = 'kp-prog';
        bar.innerHTML = '<i></i><span></span>';
        bar.dataset.n = 0;
        bg.querySelector('.kp-info').after(bar);
      }
      const kartu = [...bg.querySelectorAll('.kp-kartu')].find(k => /Total data/.test(k.textContent));
      const total = kartu ? Number(kartu.querySelector('b').textContent.replace(/\D/g, '')) : 0;
      if (!total) return;
      const t = (bg.querySelector('.kp-info') || {}).textContent || '';
      let n = Number(bar.dataset.n), semuanya = Number(bar.dataset.total) || total, m;
      if ((m = /^PROSES \((\d+)\/(\d+)\)/.exec(t))) { n = m[1] - 1; semuanya = Number(m[2]); }
      else if ((m = /^PROSES: (\d+) dari (\d+)/.exec(t))) { n = Number(m[1]); semuanya = Number(m[2]); }
      else if (/^Proses selesai/.test(t)) n = semuanya;
      else if ((m = /^Proses (?:dihentikan|berhenti).*?(\d+) berhasil(?:, (\d+) dilewati)?\.$/.exec(t))) n = Number(m[1]) + Number(m[2] || 0);
      if (!/^PROSES|^Proses/.test(t) && !bar.dataset.total) { bar.style.display = 'none'; return; }
      bar.style.display = '';
      bar.dataset.total = semuanya;
      n = Math.min(n, semuanya);
      const persen = Math.floor(n / semuanya * 100);
      const teks = persen + '% (' + n + ' / ' + semuanya + ')';
      if (bar.querySelector('span').textContent === teks) return;
      bar.dataset.n = n;
      bar.querySelector('i').style.width = persen + '%';
      bar.querySelector('span').textContent = teks;
    };
    new MutationObserver(segar).observe(document.body, { childList: true, subtree: true, characterData: true });
    segar();
  })();

  // klik angka halaman untuk mengetik nomor halaman, Enter untuk pindah
  (function () {
    const g = document.createElement('style');
    g.textContent = '.kp-total .kp-kartu:has(.kp-nav) b{cursor:text;text-decoration:underline dotted}'
      + '.kp-total input.kp-halinput{width:34px!important;height:16px!important;min-height:0!important;margin:0!important;padding:0 2px!important;border:1px solid #3498db!important;border-radius:3px;font-size:12px!important;line-height:14px!important;text-align:center;display:inline-block!important}';
    document.head.appendChild(g);
    document.addEventListener('click', e => {
      const b = e.target.closest('.kp-bg .kp-total .kp-kartu b');
      if (!b || e.target.closest('input, button')) return;
      const kartu = b.closest('.kp-kartu'), bg = b.closest('.kp-bg');
      // angka halaman berupa teks di antara tombol panah
      const teks = [...b.childNodes].find(n => /\d+\/\d+/.test(n.textContent) && n.nodeName !== 'BUTTON');
      const m = teks && /(\d+)\/(\d+)/.exec(teks.textContent);
      // tidak bisa saat proses berjalan
      if (!kartu.querySelector('.kp-nav') || !m || bg.querySelector('.kp-tutup').textContent === 'Berhenti') return;
      const kini = Number(m[1]), maks = Number(m[2]);
      const isian = document.createElement('input');
      isian.className = 'kp-halinput';
      isian.inputMode = 'numeric';
      isian.value = kini;
      const kotak = document.createElement('span');
      kotak.append(isian, '/' + maks);
      teks.replaceWith(kotak);
      // Chrome memicu blur saat input dilepas, jadi penutupannya hanya boleh sekali
      let selesai = false;
      const batal = () => { if (selesai) return; selesai = true; if (kotak.isConnected) kotak.replaceWith(teks); };
      isian.addEventListener('blur', batal);
      isian.addEventListener('keydown', k => {
        if (k.key === 'Escape') { k.preventDefault(); batal(); return; }
        if (k.key !== 'Enter') return;
        k.preventDefault(); // jangan sampai Enter menekan tombol Proses
        const ketik = Number(isian.value.trim());
        const tujuan = Math.min(maks, Math.max(1, Math.trunc(ketik)));
        batal();
        if (!Number.isFinite(ketik) || !ketik || tujuan === kini) return;
        const nav = kartu.querySelector('.kp-nav[data-arah="1"]');
        nav.dataset.arah = tujuan - kini;
        nav.disabled = false;
        nav.click();
        if (nav.isConnected) { nav.dataset.arah = 1; nav.disabled = kini >= maks; }
      });
      isian.focus();
      isian.select();
    });
  })();

  // kartu peringatan untuk konfirmasi sebelum menyimpan
  (function () {
    const g = document.createElement('style');
    g.textContent = '.kp-bg .kp-info.kp-warn{display:flex;gap:10px;align-items:flex-start;margin:8px 0;padding:10px 12px;background:#fff4e5;border:1px solid #f0ad4e;border-left:5px solid #e67e22;border-radius:6px;color:#8a3b00!important;font-size:12px;font-weight:600;line-height:1.45}'
      + '.kp-bg .kp-info.kp-warn::before{content:"\\26A0";font-size:22px;line-height:1;color:#e67e22}';
    document.head.appendChild(g);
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
