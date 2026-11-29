"use strict";
// Aistim Board: halaman tab baru berisi menu pintasan (tambah, ubah, hapus). Tanpa akun, tanpa server:
// data tersimpan di browser ini. Permintaan jaringan hanya dua: ikon favicon Google dan pemeriksaan rilis di GitHub (lihat PRIVACY.md).

const $ = (id) => document.getElementById(id);

// ---------- Penyimpanan (chrome.storage.local, cadangan localStorage saat dibuka sebagai file biasa) ----------
const hasChrome = typeof chrome !== "undefined" && chrome.storage && chrome.storage.local;
const store = {
  async get(key, fallback) {
    if (hasChrome) {
      const r = await chrome.storage.local.get(key);
      return r[key] === undefined ? fallback : r[key];
    }
    try {
      const v = localStorage.getItem(key);
      return v === null ? fallback : JSON.parse(v);
    } catch (e) {
      return fallback;
    }
  },
  async set(key, value) {
    if (hasChrome) await chrome.storage.local.set({ [key]: value });
    else localStorage.setItem(key, JSON.stringify(value));
  },
};

const MAX_PIN = 24;
let pins = []; // menu pribadi: [{ id, nama, href, ikon }]
let pinTarget = null; // id yang sedang diubah di dialog; null = menu baru

function msg(text) {
  const el = $("msg");
  el.textContent = text;
  clearTimeout(msg.t);
  if (text) msg.t = setTimeout(() => (el.textContent = ""), 4000);
}

// ---------- Link, ID tetap, ikon ----------
// Hanya http/https yang diterima; "contoh.com" otomatis jadi https://contoh.com/
function normalUrl(v) {
  v = (v || "").trim();
  if (!v) return null;
  if (!/^https?:\/\//i.test(v)) {
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(v)) return null; // skema lain (ftp://, file://, ...)
    v = "https://" + v;
  }
  try {
    const u = new URL(v);
    return (u.protocol === "http:" || u.protocol === "https:") && u.hostname ? u.href : null;
  } catch (e) {
    return null;
  }
}
function hostOf(href) {
  try { return new URL(href).hostname.replace(/^www\./, ""); } catch (e) { return ""; }
}
function grafem(s, n) {
  s = (s || "").trim();
  if (typeof Intl !== "undefined" && Intl.Segmenter) return Array.from(new Intl.Segmenter().segment(s), (x) => x.segment).slice(0, n).join("");
  return Array.from(s).slice(0, n).join("");
}
function pinLabel(p) { return p.nama || hostOf(p.href); }

// ID menu tetap: diturunkan dari link (tanpa skema, "www.", garis miring akhir, dan #bagian), jadi sama di semua
// perangkat dan link yang sama tidak mungkin tampil dobel. Hash 53-bit (cyrb53), bukan untuk keamanan.
function kunciLink(href) {
  try {
    const u = new URL(href);
    return u.hostname.replace(/^www\./, "").toLowerCase() + (u.port ? ":" + u.port : "") + u.pathname.replace(/\/+$/, "") + u.search;
  } catch (e) {
    return String(href || "");
  }
}
function idLink(href) {
  const s = kunciLink(href);
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return "m" + (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
// Data tersimpan dirapikan: id dari link, link sama digabung, data yang kosong dilengkapi dari duplikatnya.
// Gambar ikon unggahan (data URL WebP/PNG hasil perkecilan). Hanya string data:image/ yang ukurannya wajar.
const PIN_GAMBAR_MAKS = 60000;
function gambarTersimpan(v) {
  return typeof v === "string" && v.startsWith("data:image/") && v.length <= PIN_GAMBAR_MAKS ? v : "";
}
function rapikanPins(daftar) {
  const hasil = [];
  const ada = new Map();
  for (const x of Array.isArray(daftar) ? daftar : []) {
    const href = x && typeof x.href === "string" ? normalUrl(x.href) : null;
    if (!href) continue;
    const id = idLink(href);
    const p = { id, nama: typeof x.nama === "string" ? x.nama.slice(0, 30) : "", href, ikon: typeof x.ikon === "string" ? grafem(x.ikon, 2) : "", gambar: gambarTersimpan(x.gambar) };
    const d = ada.get(id);
    if (!d) {
      ada.set(id, p);
      hasil.push(p);
    } else {
      d.nama = d.nama || p.nama;
      d.ikon = d.ikon || p.ikon;
      d.gambar = d.gambar || p.gambar;
    }
  }
  return hasil;
}

// Ikon otomatis: favicon dari Google (hanya nama domain induk yang dikirim, tanpa subdomain). Nama tanpa titik,
// alamat IP, dan domain lokal tidak pernah dikirim.
const FAVICON = "https://www.google.com/s2/favicons?sz=64&domain=";
const favOk = new Set(); // alamat favicon yang sudah berhasil dimuat di halaman ini
function faviconUrl(href) {
  let h = "";
  try { h = new URL(href).hostname.toLowerCase(); } catch (e) { return ""; }
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z][a-z0-9-]+$/.test(h)) return "";
  if (/\.(local|localhost|internal|lan|home|corp|intranet|test|invalid|example)$/.test(h)) return "";
  return FAVICON + encodeURIComponent(indukDomain(h));
}
// Domain induk: trial.erzap.com -> erzap.com, shop.example.co.id -> example.co.id. Tanpa daftar sufiks publik lengkap:
// akhiran negara 2 huruf yang didahului kata umum (co, com, net, org, ac, go, ...) dihitung satu akhiran.
const SLD_UMUM = new Set(["co", "com", "net", "org", "gov", "edu", "ac", "or", "go", "sch", "web", "my", "biz", "mil", "ne", "ltd", "plc", "nom", "desa", "ponpes"]);
function indukDomain(h) {
  const p = h.split(".");
  if (p.length <= 2) return h;
  const n = p[p.length - 1].length === 2 && SLD_UMUM.has(p[p.length - 2]) ? 3 : 2;
  return p.slice(-n).join(".");
}
function pinWarna(s) {
  let h = 0;
  for (const c of s || "") h = (h * 31 + c.codePointAt(0)) >>> 0;
  return "hsl(" + (h % 360) + " 55% 40%)";
}
// Urutan ikon: emoji/huruf sendiri, favicon situs, huruf pertama nama. Favicon baru dipasang setelah berhasil
// dimuat, jadi saat offline atau gagal tetap tampil huruf berwarna.
function pinIkon(p, favicon = true) {
  const s = document.createElement("span");
  s.className = "pin-ic";
  if (p.gambar) {
    s.classList.add("gambar");
    const gm = new Image();
    gm.alt = "";
    gm.src = p.gambar;
    s.append(gm);
    return s;
  }
  s.textContent = p.ikon || grafem(pinLabel(p), 1).toUpperCase() || "•";
  if (p.ikon) return s;
  s.style.background = pinWarna(hostOf(p.href) || p.nama);
  const fu = favicon ? faviconUrl(p.href) : "";
  if (fu) {
    const im = new Image();
    im.alt = "";
    im.decoding = "async";
    im.referrerPolicy = "no-referrer";
    const pasang = () => {
      s.textContent = "";
      s.style.background = "";
      s.classList.add("fav");
      s.append(im);
    };
    im.onload = () => {
      favOk.add(fu);
      pasang();
    };
    im.src = fu;
    if (favOk.has(fu)) pasang(); // sudah pernah berhasil di halaman ini: langsung tampil, tanpa berkedip jadi huruf
  }
  return s;
}

// ---------- Tampilan ----------
// Tanda + tipis (21 dari 44 px, tebal 1,35 px) tanpa ujung membulat, sama dengan tile tambah di tab baru Brave
const PLUS = '<svg viewBox="0 0 44 44" aria-hidden="true"><path d="M11.7 22h20.6M22 11.7v20.6"/></svg>';
const IKON_UBAH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4"/></svg>';
const IKON_HAPUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>';
const IKON_TITIK3 = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="12" cy="19" r="1.7"/></svg>';

function pinTile(p, bersama = false) {
  const a = document.createElement("a");
  a.className = "pin";
  a.href = p.href;
  if (!bersama) { // menu pribadi bisa diseret untuk mengubah urutan
    a.dataset.id = p.id;
    a.draggable = true;
  }
  a.title = p.href;
  const nm = document.createElement("span");
  nm.className = "pin-nm";
  nm.textContent = pinLabel(p);
  a.append(pinIkon(p), nm);
  return a;
}
function tambahTile() {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "pin tambah";
  b.id = "pin-tile-tambah";
  b.title = "Tambahkan menu baru";
  b.setAttribute("aria-label", "Tambahkan menu baru"); // tanpa teks yang terlihat; hanya untuk pembaca layar
  const ic = document.createElement("span");
  ic.className = "pin-ic plus";
  ic.innerHTML = PLUS;
  b.append(ic);
  b.addEventListener("click", () => openPin(null));
  return b;
}
function pinBaris(p, bersama) {
  const tr = document.createElement("tr");
  if (bersama) tr.className = "bersama";
  const tdIkon = document.createElement("td");
  tdIkon.className = "td-ikon";
  tdIkon.append(pinIkon(p));
  const tdNama = document.createElement("td");
  tdNama.className = "td-nama";
  tdNama.textContent = pinLabel(p);
  tdNama.title = pinLabel(p);
  const tdLink = document.createElement("td");
  tdLink.className = "td-link";
  const sm = document.createElement("small");
  sm.textContent = p.href;
  sm.title = p.href;
  tdLink.append(sm);
  const tdAksi = document.createElement("td");
  tdAksi.className = "td-aksi";
  if (bersama) {
    const k = document.createElement("span");
    k.className = "baris-lencana";
    k.textContent = "main.json";
    k.title = "Menu bersama dari main.json di GitHub; ubah lewat file itu";
    tdAksi.append(k);
  } else {
    // Satu tombol titik tiga; Ubah dan Hapus ada di menu yang muncul saat diketuk (hemat tempat di layar sempit)
    const t = document.createElement("button");
    t.type = "button";
    t.className = "ico2 titik3";
    t.title = "Aksi untuk " + pinLabel(p);
    t.setAttribute("aria-label", t.title);
    t.setAttribute("aria-haspopup", "menu");
    t.setAttribute("aria-expanded", "false");
    t.innerHTML = IKON_TITIK3;
    t.addEventListener("click", () => bukaMenuAksi(t, p));
    tdAksi.append(t);
  }
  tr.append(tdIkon, tdNama, tdLink, tdAksi);
  return tr;
}
// ---------- Menu titik tiga di tabel Atur: Ubah dan Hapus ----------
// Menu dipasang di <body> dengan posisi tetap, supaya tidak terpotong oleh tabel yang bisa digulir atau kartu yang berbalik.
let menuAksi = null, menuAksiTombol = null;
function tutupMenuAksi(kembalikanFokus) {
  if (!menuAksi) return;
  menuAksi.remove();
  menuAksi = null;
  if (menuAksiTombol) {
    menuAksiTombol.setAttribute("aria-expanded", "false");
    if (kembalikanFokus) menuAksiTombol.focus();
  }
  menuAksiTombol = null;
}
function bukaMenuAksi(tombol, p) {
  const tombolSama = menuAksiTombol === tombol;
  tutupMenuAksi(false);
  if (tombolSama) return; // ketukan kedua pada tombol yang sama menutup menu
  const m = document.createElement("div");
  m.className = "menu-aksi";
  m.setAttribute("role", "menu");
  m.setAttribute("aria-label", "Aksi untuk " + pinLabel(p));
  const item = (cls, teks, svg, fn) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "menu-aksi-item " + cls;
    b.setAttribute("role", "menuitem");
    b.innerHTML = svg; // ikon SVG konstan
    const s = document.createElement("span");
    s.textContent = teks;
    b.append(s);
    b.addEventListener("click", () => { tutupMenuAksi(false); fn(); });
    return b;
  };
  m.append(
    item("ubah", "Ubah", IKON_UBAH, () => openPin(p.id)),
    item("hapus", "Hapus", IKON_HAPUS, async () => {
      const r = await hapusPin(p);
      if (typeof r === "string") msg(r);
    })
  );
  m.addEventListener("keydown", (e) => {
    const isi = [...m.querySelectorAll(".menu-aksi-item")];
    const i = isi.indexOf(document.activeElement);
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); tutupMenuAksi(true); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); isi[(i + (e.key === "ArrowDown" ? 1 : isi.length - 1)) % isi.length].focus(); }
    else if (e.key === "Tab") tutupMenuAksi(false);
  });
  document.body.append(m);
  // Di bawah tombol, rata kanan dengan tombol; naik ke atas tombol bila ruang di bawah tidak cukup
  const r = tombol.getBoundingClientRect(), lebar = m.offsetWidth, tinggi = m.offsetHeight;
  const kiri = Math.min(Math.max(8, r.right - lebar), innerWidth - lebar - 8);
  let atas = r.bottom + 4;
  if (atas + tinggi > innerHeight - 8) atas = Math.max(8, r.top - tinggi - 4);
  m.style.left = kiri + "px";
  m.style.top = atas + "px";
  menuAksi = m;
  menuAksiTombol = tombol;
  tombol.setAttribute("aria-expanded", "true");
  m.querySelector(".menu-aksi-item").focus({ preventScroll: true });
}
document.addEventListener("pointerdown", (e) => {
  if (menuAksi && !menuAksi.contains(e.target) && !(menuAksiTombol && menuAksiTombol.contains(e.target))) tutupMenuAksi(false);
}, true);
document.addEventListener("scroll", () => tutupMenuAksi(false), true);
window.addEventListener("resize", () => tutupMenuAksi(false));
// Urutkan menu pribadi dengan seret-lepas di sisi depan (urutan disimpan di browser). Menu bersama tidak bisa diseret.
let seretId = null, seretJatuh = false;
const pinGrid = $("pin-grid");
pinGrid.addEventListener("dragstart", (e) => {
  const t = e.target.closest && e.target.closest(".pin[data-id]");
  if (!t) return;
  seretId = t.dataset.id;
  seretJatuh = false;
  t.classList.add("seret");
  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData("text/plain", seretId);
});
pinGrid.addEventListener("dragover", (e) => {
  if (!seretId) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = "move";
  const drag = pinGrid.querySelector(".pin.seret");
  const t = e.target.closest && e.target.closest(".pin[data-id]");
  if (!drag || !t || t === drag) return;
  if (drag.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING) t.after(drag);
  else t.before(drag);
});
pinGrid.addEventListener("drop", (e) => { if (seretId) { e.preventDefault(); seretJatuh = true; } });
pinGrid.addEventListener("dragend", async () => {
  const drag = pinGrid.querySelector(".pin.seret");
  if (drag) drag.classList.remove("seret");
  const id = seretId;
  seretId = null;
  if (!id) return;
  if (!seretJatuh) { renderPins(); return; } // dilepas di luar grid: kembalikan urutan semula
  const urutan = [...pinGrid.querySelectorAll(".pin[data-id]")].map((el) => el.dataset.id);
  const peta = new Map(pins.map((p) => [p.id, p]));
  const baru = urutan.map((x) => peta.get(x)).filter(Boolean);
  if (baru.length === pins.length) {
    pins = baru;
    try { await store.set("pins", pins); } catch (err) {}
  }
  renderPins();
});
function renderPins() {
  const sendiri = new Set(pins.map((p) => p.id)); // link yang sama dengan menu pribadi hanya ditampilkan sekali
  const semua = [...pinsV.filter((p) => !sendiri.has(p.id)).map((p) => [p, true]), ...pins.map((p) => [p, false])];
  const g = $("pin-grid");
  g.textContent = "";
  semua.forEach(([p, bersama]) => g.append(pinTile(p, bersama)));
  if (pins.length < MAX_PIN) g.append(tambahTile());
  const l = $("pin-list");
  l.textContent = "";
  semua.forEach(([p, bersama]) => l.append(pinBaris(p, bersama)));
  $("pin-wrap").hidden = !semua.length;
  $("pin-kosong").hidden = semua.length > 0;
}

// Kartu berbalik: depan = menu untuk dibuka, belakang = atur (tambah, ubah, hapus)
const flipKartu = $("flip");
// Tinggi kartu mengikuti sisi yang sedang tampil (kedua sisi tetap setinggi isinya masing-masing)
function ukurKartu() {
  const h = $(flipKartu.classList.contains("balik") ? "face-belakang" : "face-depan").offsetHeight;
  if (h > 0) $("flip-in").style.setProperty("--h", h + "px");
}
if (typeof ResizeObserver !== "undefined") {
  const ro = new ResizeObserver(ukurKartu);
  ro.observe($("face-depan"));
  ro.observe($("face-belakang"));
}
window.addEventListener("resize", ukurKartu);
ukurKartu();
function putar(belakang) {
  flipKartu.classList.toggle("balik", belakang);
  ukurKartu();
  $("btn-flip").setAttribute("aria-expanded", String(belakang));
  if (belakang) $("btn-flip-balik").focus({ preventScroll: true });
  else setTimeout(() => $("btn-flip").focus({ preventScroll: true }), 320); // sisi depan baru terlihat setelah setengah putaran
}
$("btn-flip").addEventListener("click", () => putar(true));

// Radio: tertutup secara default; "Lihat semua" membuka pemutar RadioTune, "Tutup" menyembunyikannya lagi
$("radio-lihat").addEventListener("click", () => {
  const terbuka = $("radio").classList.toggle("terbuka");
  const fr = $("radio-iframe"); // RadioTune baru dimuat saat dibuka pertama kali (tidak ada permintaan ke pihak ketiga sebelumnya)
  if (terbuka && !fr.getAttribute("src")) fr.src = fr.dataset.src;
  $("radio-lihat").setAttribute("aria-expanded", String(terbuka));
  $("radio-lihat").textContent = terbuka ? "Tutup ⤒" : "Lihat semua ⤓";
});
// Jadwal sholat di layar sempit: tertutup dulu, tombol untuk membuka (tidak berpengaruh di desktop)
$("sholat-lihat").addEventListener("click", () => {
  const terbuka = $("sholat").classList.toggle("terbuka");
  $("sholat-lihat").setAttribute("aria-expanded", String(terbuka));
  $("sholat-lihat").textContent = terbuka ? "Tutup ⤒" : "Jadwal sholat ⤓";
});
// Kalender libur Indonesia: sama seperti Radio (tertutup dulu, "Lihat semua" untuk membuka).
// Google Calendar baru dimuat saat dibuka pertama kali, jadi tab baru tidak menghubungi Google sebelum itu.
$("kalender-lihat").addEventListener("click", () => {
  const terbuka = $("kalender").classList.toggle("terbuka");
  const fr = $("kalender-iframe");
  if (terbuka && !fr.getAttribute("src")) fr.src = fr.dataset.src;
  $("kalender-lihat").setAttribute("aria-expanded", String(terbuka));
  $("kalender-lihat").textContent = terbuka ? "Tutup ⤒" : "Lihat semua ⤓";
});
$("btn-flip-balik").addEventListener("click", () => putar(false));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && flipKartu.classList.contains("balik") && !document.querySelector("dialog[open]")) putar(false);
});

// ---------- Tambah / ubah / hapus ----------
const dlgPin = $("dlg-pin");
const dlgHapus = $("dlg-hapus");

function formPin() {
  const href = normalUrl($("pin-url").value);
  return { href: href || "", nama: $("pin-nama").value.trim().slice(0, 30), ikon: grafem($("pin-ikon").value, 2), gambar: pinGambar };
}
// Favicon di pratinjau baru diminta setelah kolom link selesai diisi (event "change"), bukan tiap ketikan,
// supaya potongan nama domain yang masih diketik tidak ikut dikirim ke Google.
let pinFav = false;
function previewPin() {
  const p = formPin();
  $("pin-preview").replaceWith(Object.assign(pinIkon(p, pinFav), { id: "pin-preview" }));
  $("pin-nama").placeholder = p.href ? "Kosong: " + hostOf(p.href) : "Kosong: pakai nama situs";
}
function openPin(id) {
  const p = id ? pins.find((x) => x.id === id) : null;
  pinTarget = p ? p.id : null;
  $("pin-title").textContent = p ? "Ubah menu" : "Tambah menu";
  $("pin-url").value = p ? p.href : "";
  $("pin-nama").value = p ? p.nama : "";
  $("pin-ikon").value = p ? p.ikon : "";
  pinFav = !!p; // menu yang sudah ada punya link lengkap; menu baru menunggu link selesai diisi
  pinGambar = p && p.gambar ? p.gambar : "";
  $("pin-foto").value = "";
  $("pin-foto-info").textContent = pinGambar ? "Gambar sudah dipasang." : "";
  $("pin-foto-hapus").hidden = !pinGambar;
  $("pin-lain").open = !!(p && (p.ikon || p.gambar));
  $("pin-del").hidden = !p;
  $("pin-err").textContent = "";
  previewPin();
  dlgPin.showModal();
  $("pin-url").focus();
}
$("pin-url").addEventListener("input", () => {
  pinFav = false;
  previewPin();
});
$("pin-url").addEventListener("change", () => {
  pinFav = true;
  previewPin();
});
["pin-nama", "pin-ikon"].forEach((id) => $(id).addEventListener("input", previewPin));

// Unggahan gambar ikon: diperkecil ke 96 px (crop tengah) lalu disimpan sebagai data URL di browser. Tidak dikirim ke mana pun.
let pinGambar = "";
async function gambarDariFile(file) {
  if (!file.type.startsWith("image/")) throw new Error("File harus berupa gambar.");
  if (file.size > 5 * 1024 * 1024) throw new Error("Ukuran gambar maksimal 5 MB.");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("Gambar tidak bisa dibaca."));
      i.src = url;
    });
    const S = 96;
    const cv = document.createElement("canvas");
    cv.width = S;
    cv.height = S;
    const k = Math.max(S / img.naturalWidth, S / img.naturalHeight);
    const w = img.naturalWidth * k;
    const h = img.naturalHeight * k;
    cv.getContext("2d").drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
    let out = cv.toDataURL("image/webp", 0.85);
    if (!out.startsWith("data:image/webp")) out = cv.toDataURL("image/png");
    if (out.length > PIN_GAMBAR_MAKS) throw new Error("Gambar terlalu besar setelah diperkecil.");
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}
$("pin-foto").addEventListener("change", async () => {
  const f = $("pin-foto").files[0];
  if (!f) return;
  try {
    pinGambar = await gambarDariFile(f);
    $("pin-foto-info").textContent = "Gambar dipasang (" + Math.round(pinGambar.length / 1024) + " KB).";
    $("pin-err").textContent = "";
  } catch (err) {
    pinGambar = "";
    $("pin-foto").value = "";
    $("pin-foto-info").textContent = "";
    $("pin-err").textContent = err.message;
  }
  $("pin-foto-hapus").hidden = !pinGambar;
  previewPin();
});
$("pin-foto-hapus").addEventListener("click", () => {
  pinGambar = "";
  $("pin-foto").value = "";
  $("pin-foto-info").textContent = "";
  $("pin-foto-hapus").hidden = true;
  previewPin();
});
$("pin-cancel").addEventListener("click", () => dlgPin.close());

let pinSimpan = false; // ketukan ganda pada Simpan tidak menyimpan dua kali
$("form-pin").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (pinSimpan) return;
  const data = formPin();
  if (!data.href) return ($("pin-err").textContent = "Link tidak valid (harus http:// atau https://).");
  const id = idLink(data.href);
  const kembar = pins.find((x) => x.id === id && x.id !== pinTarget);
  if (kembar) return ($("pin-err").textContent = 'Link ini sudah ada di menu: "' + pinLabel(kembar) + '".');
  if (!pinTarget && pins.length >= MAX_PIN) return ($("pin-err").textContent = "Maksimal " + MAX_PIN + " menu.");
  const next = pinTarget ? pins.map((x) => (x.id === pinTarget ? { ...x, ...data, id } : x)) : [...pins, { id, ...data }];
  pinSimpan = true;
  try {
    await store.set("pins", next);
  } catch (err) {
    return ($("pin-err").textContent = "Gagal menyimpan: " + (err && err.message ? err.message : err));
  } finally {
    pinSimpan = false;
  }
  pins = next;
  dlgPin.close();
  renderPins();
});

function konfirmasi(teks) {
  return new Promise((selesai) => {
    $("hapus-teks").textContent = teks;
    dlgHapus.returnValue = "";
    dlgHapus.addEventListener("close", () => selesai(dlgHapus.returnValue === "ya"), { once: true });
    dlgHapus.showModal();
    $("hapus-batal").focus();
  });
}
$("hapus-batal").addEventListener("click", () => dlgHapus.close("batal"));
// Hasil: true = terhapus, false = dibatalkan, teks = alasan gagal
async function hapusPin(p) {
  if (!(await konfirmasi('Hapus menu "' + pinLabel(p) + '"?'))) return false;
  const next = pins.filter((x) => x.id !== p.id);
  try {
    await store.set("pins", next);
  } catch (err) {
    return "Gagal menghapus: " + (err && err.message ? err.message : err);
  }
  pins = next;
  renderPins();
  return true;
}
$("pin-del").addEventListener("click", async () => {
  const p = pins.find((x) => x.id === pinTarget);
  if (!p) return;
  const r = await hapusPin(p);
  if (r === true) dlgPin.close();
  else if (typeof r === "string") $("pin-err").textContent = r;
});

// ---------- Menu bersama: main.json di GitHub ----------
// File main.json di repo (cabang main) diedit lewat GitHub dan tampil sebagai menu bersama untuk semua yang memasang
// extension ini. Hanya dibaca dan divalidasi ketat (hanya link http/https, tampil sebagai teks biasa). Tidak ada tanda
// tangan, jadi siapa pun yang boleh mengubah file itu di repo ikut menentukan menunya.
const MENU_URL = "https://raw.githubusercontent.com/Lab-sah/Aistim-dev/main/data/board/main.json";
const MENU_JEDA = 5 * 60 * 1000; // GitHub menyimpan salinan file mentah sampai 5 menit
const MAX_V = 48;
let pinsV = []; // menu bersama dari main.json: [{ id, nama, href, ikon }]
let sumber = { t: 0, err: "", lewat: [], ada: true, memuat: false }; // keadaan pemuatan terakhir

// Mengurai isi main.json. Galat fatal dilempar (pesan bahasa Indonesia); entri yang salah dilewati dan dicatat di `lewat`.
function bacaMenu(teks) {
  if (teks.length > 100000) throw new Error("berkasnya terlalu besar");
  let j;
  try { j = JSON.parse(teks); } catch (e) { throw new Error("bukan JSON yang sah (" + e.message + ")"); }
  const daftar = Array.isArray(j) ? j : j && Array.isArray(j.menu) ? j.menu : null;
  if (!daftar) throw new Error('harus berisi daftar "menu"');
  const items = [], lewat = [], ada = new Set();
  daftar.forEach((x, i) => {
    const no = "#" + (i + 1);
    const o = x && typeof x === "object" ? x : null;
    const href = o ? normalUrl(typeof o.link === "string" ? o.link : typeof o.href === "string" ? o.href : "") : null;
    if (!href) return lewat.push(no + " link kosong atau tidak valid");
    const id = idLink(href);
    if (ada.has(id)) return lewat.push(no + " link sama dengan menu sebelumnya");
    if (items.length >= MAX_V) return lewat.push(no + " melebihi batas " + MAX_V + " menu");
    ada.add(id);
    items.push({ id, nama: typeof o.nama === "string" ? o.nama.trim().slice(0, 30) : "", href, ikon: typeof o.ikon === "string" ? grafem(o.ikon, 2) : "" });
  });
  return { items, lewat };
}
function tampilSumber() {
  const tm = sumber.t ? new Date(sumber.t).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) : "";
  let s;
  if (sumber.memuat) s = "Memuat main.json…";
  else if (sumber.err) s = "Gagal memuat main.json: " + sumber.err + "." + (pinsV.length ? " Memakai salinan terakhir." : "");
  else if (!sumber.ada) s = "main.json belum ada di repo.";
  else if (!sumber.t) s = "";
  else if (!pinsV.length && !sumber.lewat.length) s = "main.json belum berisi menu.";
  else s = "Menu bersama dari main.json: " + pinsV.length + " item" + (tm ? " · diperbarui " + tm : "") + ".";
  if (!sumber.memuat && !sumber.err && sumber.lewat.length) s += " Dilewati " + sumber.lewat.length + ": " + sumber.lewat.slice(0, 3).join("; ") + (sumber.lewat.length > 3 ? "; …" : "") + ".";
  $("sumber-info").textContent = s;
  $("sumber-segar").disabled = sumber.memuat;
}
// Tanpa paksa: dilewati bila pemuatan terakhir berhasil kurang dari 5 menit lalu. Dengan paksa (tombol Segarkan) memakai
// parameter acak supaya salinan 5 menit di GitHub terlewati dan hasil edit langsung terlihat.
async function muatMenuBersama(paksa) {
  if (sumber.memuat) return;
  if (!paksa && !sumber.err && sumber.t && Date.now() - sumber.t < MENU_JEDA) return;
  sumber.memuat = true;
  tampilSumber();
  const ctl = new AbortController();
  const batas = setTimeout(() => ctl.abort(), 10000);
  try {
    const r = await fetch(MENU_URL + (paksa ? "?t=" + Date.now() : ""), { cache: "no-cache", signal: ctl.signal });
    if (r.status === 404) {
      pinsV = [];
      sumber = { ...sumber, ada: false, err: "", lewat: [], t: Date.now() };
    } else {
      if (!r.ok) throw new Error(r.status === 403 || r.status === 429 ? "GitHub membatasi permintaan, coba lagi nanti" : "GitHub membalas " + r.status);
      // Batas ukuran dicek dari header dulu, supaya berkas yang terlalu besar tidak diunduh seluruhnya
      if (Number(r.headers.get("content-length") || 0) > 100000) throw new Error("berkasnya terlalu besar");
      const { items, lewat } = bacaMenu((await r.text()).replace(/^\uFEFF/, ""));
      pinsV = items;
      sumber = { ...sumber, ada: true, err: "", lewat, t: Date.now() };
    }
    try { await store.set("menuV", { t: sumber.t, ada: sumber.ada, items: pinsV, lewat: sumber.lewat }); } catch (e) {}
  } catch (e) {
    sumber.err = e && e.name === "AbortError" ? "waktu habis" : e && e.name === "TypeError" ? "tidak ada koneksi" : e && e.message ? e.message : "gagal";
    // Galat ikut disimpan: setelah muat ulang pesannya tetap terlihat dan pemuatan dicoba lagi sampai berhasil
    try { await store.set("menuV", { t: sumber.t, ada: sumber.ada, items: pinsV, lewat: sumber.lewat, err: sumber.err }); } catch (e2) {}
  } finally {
    clearTimeout(batas);
    sumber.memuat = false;
    tampilSumber();
    renderPins();
  }
}
// Salinan terakhir yang berhasil dimuat dipakai dulu (offline, dan supaya tile tampil tanpa menunggu jaringan)
async function muatCacheMenu() {
  const c = await store.get("menuV", null);
  if (!c || typeof c !== "object") return;
  pinsV = rapikanPins(c.items).slice(0, MAX_V);
  sumber = {
    t: typeof c.t === "number" ? c.t : 0,
    err: typeof c.err === "string" ? c.err.slice(0, 200) : "",
    lewat: Array.isArray(c.lewat) ? c.lewat.filter((x) => typeof x === "string").slice(0, 10).map((x) => x.slice(0, 120)) : [],
    ada: c.ada !== false,
    memuat: false,
  };
}
$("sumber-segar").addEventListener("click", () => muatMenuBersama(true));

// ---------- Jam dan kata-kata ----------
const QUOTES = [
  { text: "Mulailah dari mana kamu berada, gunakan apa yang kamu punya.", author: "Arthur Ashe" },
  { text: "Langkah kecil setiap hari lebih baik daripada lompatan besar sesekali.", author: "Aistim" },
  { text: "Fokus pada kemajuan, bukan kesempurnaan.", author: "Aistim" },
  { text: "Kerjakan yang penting dulu, sisanya menyusul.", author: "Aistim" },
  { text: "Konsistensi mengalahkan intensitas.", author: "Aistim" },
  { text: "Sedikit demi sedikit, lama-lama menjadi bukit.", author: "Aistim" },
  { text: "Hari ini adalah kesempatan baru untuk memulai.", author: "Aistim" },
  { text: "Tenang, satu langkah saja dulu.", author: "Aistim" },
  { text: "Yang dirapikan hari ini memudahkan besok.", author: "Aistim" },
  { text: "Istirahat juga bagian dari bekerja.", author: "Aistim" },
];
// Jam 24 jam, diperbarui tepat di pergantian menit (dan saat tab kembali terlihat)
function tick() {
  const now = new Date();
  $("jam-canvas").setAttribute("aria-label", "Pukul " + now.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }));
  $("date").textContent = now.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  if (latar.harian) terapkanLatar(); // ganti warna saat hari berganti
  clearTimeout(tick.t);
  tick.t = setTimeout(tick, 60000 - (now.getTime() % 60000) + 50);
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });
// Kartu bereaksi terhadap gelombang dari titik klik: yang dekat terdorong lebih jauh dan lebih dulu,
// yang jauh bereaksi belakangan (gelombang merambat sekitar 1100 px per detik)
function kartuIkutRiak(x, y) {
  if (!kartuGerak) return;
  document.querySelectorAll(".jam, .sholat, .flip, .radio").forEach((el) => {
    const r = el.getBoundingClientRect();
    const dx = r.left + r.width / 2 - x, dy = r.top + r.height / 2 - y;
    const d = Math.hypot(dx, dy) || 1;
    const dorong = 16 * Math.max(0.25, 1 - d / 700); // makin dekat, makin kuat
    el.style.setProperty("--dx", (dx / d * dorong).toFixed(1) + "px");
    el.style.setProperty("--dy", (dy / d * dorong).toFixed(1) + "px");
    el.style.setProperty("--delay", (d / 1100).toFixed(3) + "s");
    el.classList.remove("riak-kartu");
    void el.offsetWidth; // mulai ulang animasi
    el.classList.add("riak-kartu");
  });
}

// ---------- Kartu ikut bergerak: paralaks mengikuti kursor, dan bergoyang saat diklik ----------
const kartuGerak = !(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
let kPx = 0, kPy = 0, kTargetX = 0, kTargetY = 0, kParalaksRaf = 0;
function kartuLangkah() {
  kParalaksRaf = 0;
  kPx += (kTargetX - kPx) * 0.12;
  kPy += (kTargetY - kPy) * 0.12;
  document.documentElement.style.setProperty("--px", kPx.toFixed(2) + "px");
  document.documentElement.style.setProperty("--py", kPy.toFixed(2) + "px");
  if (Math.abs(kTargetX - kPx) > 0.05 || Math.abs(kTargetY - kPy) > 0.05) kParalaksRaf = requestAnimationFrame(kartuLangkah);
}
if (kartuGerak) {
  window.addEventListener("pointermove", (e) => {
    kTargetX = ((e.clientX / innerWidth) - 0.5) * 14; // paling jauh sekitar 7 px
    kTargetY = ((e.clientY / innerHeight) - 0.5) * 14;
    if (!kParalaksRaf) kParalaksRaf = requestAnimationFrame(kartuLangkah);
  }, { passive: true });
  window.addEventListener("pointerdown", (e) => { kRiple(e.clientX, e.clientY); kartuIkutRiak(e.clientX, e.clientY); }, { passive: true });
}

// Latar animasi dari bg/efek/: iframe dimuat sekali per latar, dikosongkan saat latar lain dipilih (animasinya berhenti)
// Lapisan latar animasi: "pojok" (jendela kecil di kiri atas), "penuh" dan "penuh-gabung" (seluruh layar di atas kartu).
// Tanpa mode, lapisan berada di belakang kartu. Klik tetap tembus di mode atas.
function efekAtur(el, path, mode) {
  el.classList.toggle("diatas", !!path && mode === "pojok");
  el.classList.toggle("diatas-penuh", !!path && (mode === "penuh" || mode === "penuh-gabung"));
  el.classList.toggle("gabung", !!path && mode === "penuh-gabung"); // latar gelap dari demo tidak menutupi kartu
  if (!path) {
    el.hidden = true;
    if (el.getAttribute("src") !== "about:blank") el.src = "about:blank";
    return;
  }
  if (el.getAttribute("src") !== path) el.src = path;
  el.hidden = false;
}
function efekNyala(path, mode) { efekAtur($("efek-iframe"), path, mode); }
function efekNyala2(path, mode) { efekAtur($("efek-iframe-2"), path, mode); }

// ---------- Gelombang kursor: cincin bergelombang yang mengikuti kursor atau sentuhan ----------
const kursorFx = $("kursor-gelombang");
const kCtx = kursorFx.getContext("2d");
const kursorGerak = !(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
let kRiak = [], kRaf = 0, kW = 0, kH = 0, kDpr = 1, kTerakhir = 0, kGambarTerakhir = 0;
function kUkur() {
  kDpr = Math.min(window.devicePixelRatio || 1, 2);
  kW = innerWidth;
  kH = innerHeight;
  kursorFx.width = Math.round(kW * kDpr);
  kursorFx.height = Math.round(kH * kDpr);
}
kUkur();
window.addEventListener("resize", kUkur);
function kTambah(x, y) {
  if (!kursorGerak) return;
  const now = performance.now();
  if (now - kTerakhir < 170) return; // satu cincin tiap 170 ms saat kursor bergerak (pelan dan tenang)
  kTerakhir = now;
  kRiak.push({ x, y, t: now });
  if (kRiak.length > 20) kRiak.shift();
  if (!kRaf) kRaf = requestAnimationFrame(kFrame);
}
// Riak air saat diklik: tiga cincin berjarak yang melebar dari titik klik, dengan tint biru tipis di tengah
function kRiple(x, y) {
  if (!kursorGerak) return;
  kRiak.push({ x, y, t: performance.now(), ripple: true });
  if (kRiak.length > 20) kRiak.shift();
  if (!kRaf) kRaf = requestAnimationFrame(kFrame);
}
function kGambarRiple(r, now) {
  const u = (now - r.t) / 2600;
  const lebar = 160;
  const ease = 1 - Math.pow(1 - u, 3); // melebar sangat pelan di awal dan di akhir
  // tint air di tengah, dengan bayangan lembut di tepi
  const tint = lebar * ease + 8;
  const g = kCtx.createRadialGradient(r.x, r.y, 0, r.x, r.y, tint);
  g.addColorStop(0, "rgba(120,200,255," + (0.14 * (1 - u) * (1 - u)).toFixed(3) + ")");
  g.addColorStop(0.8, "rgba(60,120,180," + (0.05 * (1 - u)).toFixed(3) + ")");
  g.addColorStop(1, "rgba(0,20,40,0)");
  kCtx.fillStyle = g;
  kCtx.beginPath();
  kCtx.arc(r.x, r.y, tint, 0, Math.PI * 2);
  kCtx.fill();
  for (let k = 0; k < 4; k++) { // empat cincin, masing-masing tertinggal sedikit, dengan bayangan
    const v = u - k * 0.1;
    if (v <= 0) continue;
    const e = 1 - Math.pow(1 - v, 3);
    const rad = 4 + e * lebar;
    const fade = (1 - v) * (1 - v);
    kCtx.save();
    kCtx.shadowColor = "rgba(0,20,45," + (0.6 * fade).toFixed(3) + ")";
    kCtx.shadowBlur = 14;
    kCtx.shadowOffsetY = 4;
    kCtx.beginPath();
    kCtx.arc(r.x, r.y, rad, 0, Math.PI * 2);
    kCtx.lineWidth = 1.1 - k * 0.2;
    kCtx.strokeStyle = "rgba(210,236,255," + (fade * 0.6 * (1 - k * 0.2)).toFixed(3) + ")";
    kCtx.stroke();
    kCtx.restore();
  }
}
function kFrame(now) {
  kRaf = 0;
  if (now - kGambarTerakhir < 1000 / 60) { // 60 fps supaya gerakan mulus
    if (kRiak.length) kRaf = requestAnimationFrame(kFrame);
    return;
  }
  kGambarTerakhir = now;
  kCtx.setTransform(kDpr, 0, 0, kDpr, 0, 0);
  kCtx.clearRect(0, 0, kW, kH);
  for (let i = kRiak.length - 1; i >= 0; i--) {
    const r = kRiak[i];
    if (r.ripple) {
      if ((now - r.t) / 2600 >= 1) { kRiak.splice(i, 1); continue; }
      kGambarRiple(r, now);
      continue;
    }
    const u = (now - r.t) / 1800;
    if (u >= 1) { kRiak.splice(i, 1); continue; }
    const ease = 1 - Math.pow(1 - u, 2); // melebar dengan lembut
    const rad = 8 + ease * 32, amp = 0.9 * (1 - u), fase = now * 0.005 + r.t;
    kCtx.beginPath();
    for (let k = 0; k <= 72; k++) { // lingkaran yang bergelombang halus
      const a = (k / 72) * Math.PI * 2;
      const rr = rad + Math.sin(a * 4 + fase) * amp;
      const px = r.x + Math.cos(a) * rr, py = r.y + Math.sin(a) * rr;
      if (k === 0) kCtx.moveTo(px, py); else kCtx.lineTo(px, py);
    }
    kCtx.closePath();
    kCtx.lineWidth = 0.6 + (1 - u) * 0.6;
    kCtx.strokeStyle = "rgba(255,255,255," + ((1 - u) * (1 - u) * 0.3).toFixed(3) + ")";
    kCtx.stroke();
  }
  if (kRiak.length) kRaf = requestAnimationFrame(kFrame);
}
window.addEventListener("pointermove", (e) => kTambah(e.clientX, e.clientY), { passive: true });


// ---------- Jam analog: digambar di canvas, diperbarui tiap detik ----------
const jamCanvas = $("jam-canvas");
const jamCtx = jamCanvas.getContext("2d");
let jamS = 0, jamDpr = 1, jamTimer = 0;
const jamLogo = new Image();
jamLogo.src = "../icons/icon128.png";
jamLogo.onload = () => gambarJam(new Date());
function jamUkur() {
  const r = jamCanvas.getBoundingClientRect();
  jamS = Math.max(120, Math.round(r.width));
  jamDpr = Math.min(window.devicePixelRatio || 1, 2);
  jamCanvas.width = Math.round(jamS * jamDpr);
  jamCanvas.height = Math.round(jamS * jamDpr);
}
// ---------- Jam analog: cakram kaca (Liquid Glass), digambar di canvas ----------
const JAM_FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const jamGerak = !(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches); // false: jarum detik melompat per detik
const jmDua = (n) => String(n).padStart(2, "0");
const jmSudut = (pecahan) => pecahan * Math.PI * 2 - Math.PI / 2; // 0 = jam 12
function jmLingkaran(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); }
function jmBayang(c, s, nyala) {
  if (nyala) { c.shadowColor = "rgba(8,4,28,.5)"; c.shadowBlur = s * 0.022; c.shadowOffsetY = s * 0.01; }
  else { c.shadowColor = "transparent"; c.shadowBlur = 0; c.shadowOffsetY = 0; }
}
// Cakram kaca: isi bening, pinggiran berkilau di sisi atas-kiri dan bawah-kanan, pantulan atas, pendar bawah
function jmKaca(c, cx, cy, R, s) {
  const isi = c.createRadialGradient(cx - R * 0.3, cy - R * 0.4, R * 0.05, cx, cy, R);
  isi.addColorStop(0, "rgba(255,255,255,.20)"); isi.addColorStop(0.6, "rgba(255,255,255,.06)"); isi.addColorStop(1, "rgba(255,255,255,.11)");
  jmLingkaran(c, cx, cy, R); c.fillStyle = isi; c.fill();
  jmLingkaran(c, cx, cy, R); c.fillStyle = "rgba(20,70,140,.16)"; c.fill();
  const rim = c.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
  rim.addColorStop(0, "rgba(255,255,255,.95)"); rim.addColorStop(0.35, "rgba(255,255,255,.16)"); rim.addColorStop(0.65, "rgba(255,255,255,.10)"); rim.addColorStop(1, "rgba(255,255,255,.7)");
  jmLingkaran(c, cx, cy, R - s * 0.006); c.lineWidth = s * 0.012; c.strokeStyle = rim; c.stroke();
  const dalam = c.createLinearGradient(cx + R, cy + R, cx - R, cy - R);
  dalam.addColorStop(0, "rgba(255,255,255,.16)"); dalam.addColorStop(0.5, "rgba(255,255,255,0)"); dalam.addColorStop(1, "rgba(255,255,255,.10)");
  jmLingkaran(c, cx, cy, R * 0.93); c.lineWidth = s * 0.02; c.strokeStyle = dalam; c.stroke();
  c.save(); jmLingkaran(c, cx, cy, R * 0.97); c.clip();
  const kilau = c.createLinearGradient(cx, cy - R, cx, cy);
  kilau.addColorStop(0, "rgba(255,255,255,.26)"); kilau.addColorStop(1, "rgba(255,255,255,0)");
  c.beginPath(); c.ellipse(cx - R * 0.05, cy - R * 0.56, R * 0.78, R * 0.44, -0.25, 0, Math.PI * 2); c.fillStyle = kilau; c.fill();
  const pendar = c.createRadialGradient(cx + R * 0.45, cy + R * 0.6, 0, cx + R * 0.45, cy + R * 0.6, R * 0.7);
  pendar.addColorStop(0, "rgba(255,255,255,.14)"); pendar.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = pendar; c.fillRect(cx - R, cy - R, R * 2, R * 2);
  c.restore();
}
// Jarum jam dan menit: belah ketupat memanjang, dua sisi beda terang supaya tampak bersegi
function jmDauphine(c, cx, cy, a, panjang, lebar, terang, gelap) {
  c.save(); c.translate(cx, cy); c.rotate(a + Math.PI / 2);
  c.beginPath(); c.moveTo(0, -panjang); c.lineTo(-lebar / 2, 0); c.lineTo(0, lebar * 0.9); c.closePath(); c.fillStyle = terang; c.fill();
  c.beginPath(); c.moveTo(0, -panjang); c.lineTo(lebar / 2, 0); c.lineTo(0, lebar * 0.9); c.closePath(); c.fillStyle = gelap; c.fill();
  c.restore();
}
function jmGaris(c, cx, cy, a, panjang, ekor, lebar, warna) {
  c.beginPath(); c.moveTo(cx - Math.cos(a) * ekor, cy - Math.sin(a) * ekor); c.lineTo(cx + Math.cos(a) * panjang, cy + Math.sin(a) * panjang);
  c.lineCap = "round"; c.lineWidth = lebar; c.strokeStyle = warna; c.stroke();
}
// Teks di tengah x dengan lebar angka sama (tabular), supaya hitung mundur tidak bergoyang tiap detik
function jmTabular(c, teks, x, y) {
  const lAngka = c.measureText("0").width, lTitik = c.measureText(":").width;
  const lebar = [...teks].reduce((j, ch) => j + (ch === ":" ? lTitik : lAngka), 0);
  const awal = c.textAlign; c.textAlign = "center";
  let px = x - lebar / 2;
  for (const ch of teks) { const w = ch === ":" ? lTitik : lAngka; c.fillText(ch, px + w / 2, y); px += w; }
  c.textAlign = awal;
}
// Waktu sholat berikutnya dari jadwal bulanan yang sudah dimuat (Terbit tidak dihitung). null bila jadwal belum ada.
function sholatBerikut(d) {
  try {
    const hari = sholatBulan && sholatBulan.hari;
    const jam = hari && hari[d.getDate()];
    if (!jam) return null;
    const daftar = [0, 2, 3, 4, 5].map((i) => ({ nama: SHOLAT_WAKTU[i][0], hm: jam[i], menit: menitDari(jam[i]) })); // Subuh, Dzuhur, Ashar, Maghrib, Isya
    if (daftar.some((x) => !Number.isFinite(x.menit))) return null;
    const kini = d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
    let i = daftar.findIndex((x) => x.menit > kini), berikut, sebelum;
    if (i < 0) { // sudah lewat Isya: berikutnya Subuh besok
      const esok = hari[d.getDate() + 1], subuh = esok && Number.isFinite(menitDari(esok[0])) ? esok[0] : daftar[0].hm;
      berikut = { nama: daftar[0].nama, hm: subuh, menit: menitDari(subuh) + 1440 };
      sebelum = daftar[4].menit; i = 0;
    } else {
      berikut = daftar[i];
      if (i > 0) sebelum = daftar[i - 1].menit;
      else { const kemarin = hari[d.getDate() - 1]; sebelum = (kemarin && Number.isFinite(menitDari(kemarin[5])) ? menitDari(kemarin[5]) : daftar[4].menit) - 1440; }
    }
    const persen = Math.min(100, Math.max(0, ((kini - sebelum) / (berikut.menit - sebelum)) * 100));
    return { daftar, i, nama: berikut.nama, hm: berikut.hm, sisa: Math.max(0, (berikut.menit - kini) * 60), persen };
  } catch (e) { return null; }
}
function gambarJam(d) {
  const c = jamCtx, s = jamS, cx = s / 2, cy = s / 2, R = s / 2 - 2;
  if (!s) return;
  c.setTransform(jamDpr, 0, 0, jamDpr, 0, 0);
  c.clearRect(0, 0, s, s);
  jmKaca(c, cx, cy, R, s);
  // angka jam 1 sampai 12 di lingkar luar
  c.fillStyle = "rgba(255,255,255,.95)"; c.font = "500 " + Math.round(s * 0.068) + "px " + JAM_FONT; c.textAlign = "center"; c.textBaseline = "middle";
  c.shadowColor = "rgba(8,4,28,.4)"; c.shadowBlur = s * 0.012;
  for (let n = 1; n <= 12; n++) { const a = jmSudut(n / 12); c.fillText(String(n), cx + Math.cos(a) * R * 0.82, cy + Math.sin(a) * R * 0.82 + 1); }
  // sholat berikutnya dan hitung mundurnya (jam:menit:detik), huruf sama besar; tanpa jadwal, bagian ini dilewati
  const info = sholatBerikut(d);
  if (info) {
    c.font = "600 " + Math.round(s * 0.038) + "px " + JAM_FONT;
    c.fillStyle = "#43d6a0"; c.fillText(info.nama + " " + info.hm, cx, cy + R * 0.38);
    const total = Math.floor(info.sisa);
    c.fillStyle = "#f6e2b3"; jmTabular(c, jmDua(Math.floor(total / 3600)) + ":" + jmDua(Math.floor((total % 3600) / 60)) + ":" + jmDua(total % 60), cx, cy + R * 0.5);
  }
  c.shadowBlur = 0; c.shadowColor = "transparent";
  if (jamLogo.complete && jamLogo.naturalWidth) { // logo Aistim bulat di atas poros
    const u = R * 0.13;
    c.save(); jmLingkaran(c, cx, cy - R * 0.36, u); c.clip(); c.drawImage(jamLogo, cx - u, cy - R * 0.36 - u, u * 2, u * 2); c.restore();
    jmLingkaran(c, cx, cy - R * 0.36, u); c.lineWidth = u * 0.12; c.strokeStyle = "rgba(255,255,255,.6)"; c.stroke();
  }
  const ms = jamGerak ? d.getMilliseconds() / 1000 : 0, detik = d.getSeconds() + ms, menit = d.getMinutes() + detik / 60, jam = (d.getHours() % 12) + menit / 60;
  const pJam = jmSudut(jam / 12), pMenit = jmSudut(menit / 60), pDetik = jmSudut(detik / 60);
  jmBayang(c, s, true);
  jmDauphine(c, cx, cy, pJam, R * 0.5, s * 0.06, "#3d8fd9", "#085ca4"); // biru ikon Aistim
  jmDauphine(c, cx, cy, pMenit, R * 0.74, s * 0.05, "#5aa6e6", "#0c5ca4");
  jmGaris(c, cx, cy, pDetik, R * 0.82, R * 0.2, Math.max(1.2, s * 0.007), "#ff6b6b");
  jmLingkaran(c, cx - Math.cos(pDetik) * R * 0.17, cy - Math.sin(pDetik) * R * 0.17, s * 0.018); c.fillStyle = "#ff6b6b"; c.fill();
  jmLingkaran(c, cx, cy, s * 0.022); c.fillStyle = "#3d8fd9"; c.fill();
  jmBayang(c, s, false);
  jmLingkaran(c, cx, cy, s * 0.009); c.fillStyle = "#ff6b6b"; c.fill();
}
// Digambar tepat di setiap pergantian detik (cukup murah, tidak perlu 60 fps)
// Gaya jam: "analog" (kanvas) atau "digital" (teks HH:MM dan detik). Pilihan disimpan di browser.
let jamGaya = "analog";
// Jam digital: enam ubin flip kaca (jam, menit, detik), lalu sholat berikutnya, bilah jarak, dan lima waktu
function jdBangun(el) {
  const awal = el.textContent.trim() || "0";
  el.textContent = "";
  const buat = (kelas) => { const h = document.createElement("span"); h.className = kelas; const d = document.createElement("span"); d.className = "d"; d.textContent = awal; h.append(d); el.append(h); return d; };
  el._h = { sAtas: buat("s at"), sBawah: buat("s bw"), kAtas: buat("k at"), kBawah: buat("k bw") };
  el._nilai = awal;
}
// Bagian diam (s: at atas, bw bawah) menyingkap angka baru saat lipatan (k) jatuh lalu terbuka
function jdSet(el, angka) {
  if (el._nilai === angka) return;
  const h = el._h, lama = el._nilai; el._nilai = angka;
  if (!jamGerak) { for (const k in h) h[k].textContent = angka; return; }
  h.sAtas.textContent = angka; h.kBawah.textContent = angka; h.kAtas.textContent = lama; h.sBawah.textContent = lama;
  el.classList.remove("balik"); void el.offsetWidth; el.classList.add("balik");
  clearTimeout(el._t);
  el._t = setTimeout(() => { h.sBawah.textContent = angka; h.kAtas.textContent = angka; el.classList.remove("balik"); }, 460);
}
document.querySelectorAll(".jd-ubin").forEach(jdBangun);
let jdKunci = "";
function gambarDigital(d) {
  const hh = jmDua(d.getHours()), mm = jmDua(d.getMinutes()), ss = jmDua(d.getSeconds());
  jdSet($("jd-h1"), hh[0]); jdSet($("jd-h2"), hh[1]); jdSet($("jd-m1"), mm[0]); jdSet($("jd-m2"), mm[1]); jdSet($("jd-s1"), ss[0]); jdSet($("jd-s2"), ss[1]);
  const label = "Pukul " + hh + ":" + mm;
  if ($("jd-tiles").getAttribute("aria-label") !== label) $("jd-tiles").setAttribute("aria-label", label);
  const info = sholatBerikut(d), kotak = $("jd-sholat");
  kotak.hidden = !info;
  if (!info) { jdKunci = ""; return; }
  $("jd-nama").textContent = info.nama + " " + info.hm;
  const menitSisa = Math.floor(info.sisa / 60), j = Math.floor(menitSisa / 60);
  $("jd-mundur").textContent = (j ? j + " j " : "") + (menitSisa % 60) + " m lagi";
  $("jd-bar").style.width = info.persen.toFixed(1) + "%";
  $("jd-bar-induk").setAttribute("aria-valuenow", String(Math.round(info.persen)));
  const kunci = info.daftar.map((x) => x.hm).join();
  if (kunci !== jdKunci) {
    jdKunci = kunci;
    $("jd-lima").replaceChildren(...info.daftar.map((x) => { const el = document.createElement("div"); const b = document.createElement("b"); b.textContent = x.hm; el.append(b, x.nama); return el; }));
  }
  Array.from($("jd-lima").children).forEach((el, i) => el.classList.toggle("ini", i === info.i));
}
function terapkanGayaJam() {
  const digital = jamGaya === "digital";
  jamCanvas.hidden = digital;
  $("jam-digital").hidden = !digital;
  $("jam-gaya").textContent = digital ? "Analog" : "Digital";
  $("jam-gaya").setAttribute("aria-pressed", String(digital));
  jamLoop(); // mulai ulang putaran gambar untuk gaya yang dipilih
}
let jamRaf = 0, jamBingkai = 0;
// Analog: digambar ±20 kali per detik agar jarum detik menyapu halus (0,3 derajat per gambar), sekali per detik bila gerakan dikurangi.
// Berhenti saat tab tersembunyi; saat jendela tidak sedang dipakai (tidak fokus) turun ke sekali per detik. Digital: sekali per detik.
function jamBingkaiLoop(t) {
  if (document.hidden || jamGaya === "digital") return;
  if (t - jamBingkai >= (document.hasFocus() ? 50 : 1000)) { jamBingkai = t; gambarJam(new Date()); }
  jamRaf = requestAnimationFrame(jamBingkaiLoop);
}
function jamLoop() {
  clearTimeout(jamTimer); cancelAnimationFrame(jamRaf);
  const d = new Date();
  if (jamGaya === "digital") gambarDigital(d); else gambarJam(d);
  if (jamGaya === "analog" && jamGerak) { jamRaf = requestAnimationFrame(jamBingkaiLoop); return; }
  jamTimer = setTimeout(jamLoop, 1000 - (d.getTime() % 1000) + 5);
}
window.addEventListener("resize", () => { jamUkur(); jamLoop(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) jamLoop(); });

// Satu kata-kata per hari (hari menurut jam lokal), berganti tiap tengah malam
let KUTIPAN = QUOTES; // daftar yang dipakai: dari quotes.json di GitHub, atau daftar bawaan
const KUTIPAN_URL = "https://raw.githubusercontent.com/Lab-sah/Aistim-dev/main/data/board/quotes.json";
const KUTIPAN_JEDA = 24 * 60 * 60 * 1000; // dibaca ulang paling sering sehari sekali
function bacaKutipan(j) {
  const daftar = Array.isArray(j) ? j : j && Array.isArray(j.kutipan) ? j.kutipan : null;
  if (!daftar) throw new Error("format tidak dikenali");
  const hasil = daftar
    .filter((x) => x && typeof x.text === "string" && typeof x.author === "string")
    .map((x) => ({ text: x.text.trim().slice(0, 200), author: x.author.trim().slice(0, 40) }))
    .filter((x) => x.text && x.author)
    .slice(0, 200);
  if (hasil.length < 5) throw new Error("terlalu sedikit kutipan");
  return hasil;
}
// Salinan lokal dipakai dulu, lalu dicek ulang dari GitHub bila sudah lebih dari sehari. Gagal = tetap pakai daftar yang ada.
async function muatKutipan() {
  try {
    const c = await store.get("kutipanV2", null);
    if (c && Array.isArray(c.items) && c.items.length) KUTIPAN = bacaKutipan(c.items);
    initQuote();
    if (c && typeof c.t === "number" && Date.now() - c.t < KUTIPAN_JEDA) return;
  } catch (e) {}
  try {
    const r = await fetch(KUTIPAN_URL, { cache: "no-cache" });
    if (!r.ok) return;
    const items = bacaKutipan(await r.json());
    KUTIPAN = items;
    await store.set("kutipanV2", { t: Date.now(), items });
    initQuote();
  } catch (e) {}
}
function initQuote() {
  const d = new Date();
  const hari = Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000);
  const q = KUTIPAN[hari % KUTIPAN.length];
  $("quote-text").textContent = "“" + q.text + "”";
  $("quote-author").textContent = q.author;
}

// ---------- Latar: warna gradien halaman, bisa diganti atau berganti sendiri tiap hari ----------
// Pilihan disimpan di browser (chrome.storage.local, kunci "latar"). Tanpa jaringan.
// Pemandangan (foto: berkas SVG di bg/) dan warna gradien. Pemandangan pertama jadi default.
const LATAR = [
  { id: "danau", nama: "Danau senja", foto: "bg/danau-senja.svg" },
  { id: "gunung", nama: "Gunung pagi", foto: "bg/gunung-pagi.svg" },
  { id: "hutan", nama: "Hutan kabut", foto: "bg/hutan-kabut.svg" },
  { id: "pantai", nama: "Pantai senja", foto: "bg/pantai-senja.svg" },
  { id: "malam", nama: "Malam berbintang", foto: "bg/malam-bintang.svg" },
  // Foto dengan gelembung yang naik pelan di atasnya (flag "gelembung")
  { id: "akuarium", nama: "Akuarium", foto: "bg/akuarium.jpg", gelembung: true, ikan: true },
  { id: "musim-gugur", nama: "Hutan musim gugur", foto: "bg/hutan-musim-gugur.jpg", gelembung: true },
  // Adegan yang digambar di canvas dan bergerak
  { id: "hujan", nama: "Hujan kota", css: "linear-gradient(160deg, #0b1220 0%, #1b2638 50%, #2a3a52 100%)", adegan: "hujan" },
  { id: "salju", nama: "Salju gunung", css: "linear-gradient(160deg, #2c4a6b 0%, #7f9bb8 60%, #dbe6f0 100%)", adegan: "salju" },
  { id: "kunang", nama: "Kunang-kunang", css: "linear-gradient(160deg, #1a2540 0%, #4a4a6a 55%, #e7a25c 100%)", adegan: "kunang" },
  { id: "bintang", nama: "Bintang jatuh", css: "linear-gradient(160deg, #03060f 0%, #0c1a38 60%, #1d2f5c 100%)", adegan: "bintang" },
  { id: "ombak", nama: "Ombak senja", css: "linear-gradient(160deg, #2b5876 0%, #e8805e 55%, #0d3d57 100%)", adegan: "ombak" },
  // Animasi: mesh warna yang bergerak pelan, dan riak gelombang dari setiap titik yang diklik
  // Dua efek sekaligus: gravitasi di belakang kartu, sakura di atas kartu
  { id: "efek-dua", nama: "Gravitasi + Sakura", css: "linear-gradient(160deg, #000 0%, #1e293b 60%, #3b0764 100%)", efek: "bg/efek/gravitasi/index.html", efek2: "bg/efek/sakura/index.html", efek2Atas: "penuh-gabung" },
  // Demo animasi CodePen (MIT), dimuat sebagai latar lokal (bg/efek/)
  { id: "efek-laba", nama: "Laba-laba pelangi", css: "linear-gradient(160deg, #1a0b2e 0%, #6d28d9 50%, #0ea5e9 100%)", efek: "bg/efek/laba-laba-pelangi/index.html", efekAtas: "pojok" },
  { id: "efek-burung", nama: "Burung berkelompok", css: "linear-gradient(160deg, #1e3a5f 0%, #7dd3fc 60%, #e0f2fe 100%)", efek: "bg/efek/burung/index.html", efekAtas: "penuh" },
  { id: "efek-gravitasi", nama: "Gravitasi", css: "linear-gradient(160deg, #000 0%, #1e293b 60%, #334155 100%)", efek: "bg/efek/gravitasi/index.html", efekAtas: "penuh-gabung" },
  { id: "efek-sakura", nama: "Sakura", css: "linear-gradient(160deg, #3b0764 0%, #f9a8d4 60%, #fce7f3 100%)", efek: "bg/efek/sakura/index.html", efekAtas: "penuh-gabung" },
  { id: "gelombang", nama: "Gelombang", css: "linear-gradient(160deg, #0a4a57 0%, #2dd4bf 50%, #7c3aed 100%)", animasi: true },
  { id: "teal", nama: "Teal", css: "linear-gradient(160deg, #0a4a57 0%, #0b6672 48%, #08505b 100%)" },
  { id: "biru", nama: "Biru malam", css: "linear-gradient(160deg, #0f172a 0%, #1e3a5f 52%, #0f172a 100%)" },
  { id: "ungu", nama: "Ungu", css: "linear-gradient(160deg, #2e1065 0%, #6b21a8 50%, #1e1b4b 100%)" },
  { id: "arang", nama: "Arang", css: "linear-gradient(160deg, #111827 0%, #374151 50%, #0b0f19 100%)" },
];
const LATAR_DEFAULT = "akuarium";
let latar = { id: LATAR_DEFAULT, harian: false };
let latarSendiri = []; // latar dari link: [{ id, nama, foto }], disimpan di browser
const LATAR_SENDIRI_MAKS = 12;
function latarSemua() { return LATAR.concat(latarSendiri); }
function normLatar(v) {
  const o = v && typeof v === "object" ? v : {};
  return { id: latarSemua().some((x) => x.id === o.id) ? o.id : LATAR_DEFAULT, harian: o.harian === true };
}
function bacaLatarSendiri(v) {
  if (!Array.isArray(v)) return [];
  return v.filter((x) => x && typeof x.id === "string" && typeof x.foto === "string" && typeof x.nama === "string" && /^f[a-z0-9]+$/.test(x.id) && fotoAman(x.foto)).slice(0, LATAR_SENDIRI_MAKS);
}
// Nilai CSS untuk latar: foto (dengan warna cadangan) atau gradien
function latarCss(x) {
  // latar dari link diberi warna cadangan, supaya tetap terlihat saat gambar gagal dimuat
  return x.foto ? 'url("' + x.foto + '") center / cover no-repeat, #0a4a57' : x.css;
}
// Hanya https dengan karakter aman untuk dimasukkan ke CSS url("...")
function fotoAman(v) {
  return typeof v === "string" && /^https:\/\/[^\s"'()\\<>]+$/.test(v) && v.length <= 500;
}
// Mode harian: satu warna per hari (hari menurut jam lokal), berurutan mengikuti daftar
function latarAktif() {
  if (latar.harian) return LATAR[Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000) % LATAR.length];
  return latarSemua().find((x) => x.id === latar.id) || LATAR[0];
}
// ---------- Latar gelombang: mesh yang bergerak, dan riak di setiap klik ----------
const fx = $("fx");
const fxCtx = fx.getContext("2d");
const fxGerak = !(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
let fxAktif = false, fxRaf = 0, fxW = 0, fxH = 0, fxDpr = 1, fxT0 = 0;
const riak = []; // { x, y, t } dalam piksel kanvas; t = waktu klik (performance.now)
// Bola warna mesh: rgb, opasitas, fase awal, dan kecepatan gerak
const MESH = [
  { rgb: "34,211,238", a: 0.5, p: 0.0, k: 1.0 },
  { rgb: "94,234,212", a: 0.38, p: 2.1, k: 0.8 },
  { rgb: "124,58,237", a: 0.42, p: 4.2, k: 1.2 },
  { rgb: "14,116,144", a: 0.6, p: 5.3, k: 0.9 },
];
function fxUkuran() {
  fxDpr = Math.min(window.devicePixelRatio || 1, 1.5);
  fxW = Math.round(innerWidth * fxDpr);
  fxH = Math.round(innerHeight * fxDpr);
  fx.width = fxW;
  fx.height = fxH;
}
function fxGambar(now) {
  const W = fxW, H = fxH, s = Math.max(W, H);
  const t = fxGerak ? now - fxT0 : 0;
  fxCtx.globalCompositeOperation = "source-over";
  fxCtx.fillStyle = "#0a4a57";
  fxCtx.fillRect(0, 0, W, H);
  for (const b of MESH) {
    const cx = W * (0.5 + 0.38 * Math.sin(t * 0.00013 * b.k + b.p));
    const cy = H * (0.5 + 0.34 * Math.cos(t * 0.00011 * b.k + b.p * 1.7));
    const g = fxCtx.createRadialGradient(cx, cy, 0, cx, cy, s * 0.6);
    g.addColorStop(0, "rgba(" + b.rgb + "," + b.a + ")");
    g.addColorStop(1, "rgba(" + b.rgb + ",0)");
    fxCtx.fillStyle = g;
    fxCtx.fillRect(0, 0, W, H);
  }
  // Riak: cincin cahaya yang melebar dan memudar, dengan cincin kedua yang sedikit tertinggal
  for (let i = riak.length - 1; i >= 0; i--) {
    const u = (now - riak[i].t) / 2600;
    if (u >= 1) { riak.splice(i, 1); continue; }
    for (const off of [0, 0.14]) {
      const v = u - off;
      if (v <= 0) continue;
      const r = (1 - Math.pow(1 - v, 3)) * s * 0.65;
      const k = (1 - v) * (off ? 0.5 : 1);
      const w = 70 * fxDpr;
      const g = fxCtx.createRadialGradient(riak[i].x, riak[i].y, Math.max(0, r - w), riak[i].x, riak[i].y, r + w);
      g.addColorStop(0, "rgba(255,255,255,0)");
      g.addColorStop(0.5, "rgba(255,255,255," + (0.28 * k).toFixed(3) + ")");
      g.addColorStop(1, "rgba(255,255,255,0)");
      fxCtx.fillStyle = g;
      fxCtx.fillRect(0, 0, W, H);
    }
  }
}
// Dibatasi 30 fps supaya tidak menguras baterai. Setelah 10 detik tanpa sentuhan atau gerakan mouse, turun ke 10 fps
// (gerak tetap pelan dan terus berjalan), dan kembali ke 30 fps begitu layar disentuh lagi.
const FPS_MAKS = 1000 / 30;
const FPS_DIAM = 1000 / 10;
const DIAM_SETELAH = 10000;
let lastAktif = performance.now();
["pointerdown", "pointermove", "keydown"].forEach((ev) => window.addEventListener(ev, () => { lastAktif = performance.now(); }, { passive: true }));
const jedaFrame = (now) => (now - lastAktif > DIAM_SETELAH ? FPS_DIAM : FPS_MAKS);
let fxLast = -Infinity;
function fxFrame(now) {
  fxRaf = 0;
  if (!fxAktif || document.hidden) return;
  if (now - fxLast >= jedaFrame(now)) { fxLast = now; fxGambar(now); }
  fxRaf = requestAnimationFrame(fxFrame);
}
function fxNyala(on) {
  if (on === fxAktif) return;
  fxAktif = on;
  fx.hidden = !on;
  if (on) {
    fxUkuran();
    fxT0 = performance.now();
    if (!fxRaf && !document.hidden) fxRaf = requestAnimationFrame(fxFrame);
  } else if (fxRaf) {
    cancelAnimationFrame(fxRaf);
    fxRaf = 0;
  }
}
window.addEventListener("pointerdown", (e) => {
  if (!fxAktif || document.querySelector("dialog[open]")) return;
  riak.push({ x: e.clientX * fxDpr, y: e.clientY * fxDpr, t: performance.now() });
  if (riak.length > 12) riak.shift();
  if (!fxRaf && !document.hidden) fxRaf = requestAnimationFrame(fxFrame);
});
window.addEventListener("resize", () => { if (fxAktif) fxUkuran(); });
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && fxAktif && !fxRaf) fxRaf = requestAnimationFrame(fxFrame);
});

// ---------- Efek air: riak tipis mengikuti gerak kursor, di semua jenis latar (tidak mengubah latar) ----------
// Riak hanya dibuat saat kursor bergerak cukup jauh, dibatasi 30 fps, dan berhenti sendiri saat sudah memudar.
const air = $("air");
const airCtx = air.getContext("2d");
const airGerak = !(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
let airRaf = 0, airW = 0, airH = 0, airDpr = 1, airLast = -Infinity, airTitik = null, airWaktu = 0;
const airRiak = []; // { x, y, t } dalam piksel kanvas
function airUkuran() {
  airDpr = Math.min(window.devicePixelRatio || 1, 1.5);
  airW = Math.round(innerWidth * airDpr);
  airH = Math.round(innerHeight * airDpr);
  air.width = airW;
  air.height = airH;
}
function airGambar(now) {
  airCtx.clearRect(0, 0, airW, airH);
  for (let i = airRiak.length - 1; i >= 0; i--) {
    const u = (now - airRiak[i].t) / 1400;
    if (u >= 1) { airRiak.splice(i, 1); continue; }
    const x = airRiak[i].x, y = airRiak[i].y;
    // Sorot lembut di pusat riak, lalu dua cincin (gelap di luar, terang di dalam) yang melebar dan memudar
    const rPusat = (0.2 + 0.8 * (1 - Math.pow(1 - u, 2))) * 80 * airDpr;
    const sorot = airCtx.createRadialGradient(x, y, 0, x, y, rPusat);
    sorot.addColorStop(0, "rgba(200,240,255," + (0.22 * (1 - u)).toFixed(3) + ")");
    sorot.addColorStop(1, "rgba(200,240,255,0)");
    airCtx.fillStyle = sorot;
    airCtx.beginPath();
    airCtx.arc(x, y, rPusat, 0, Math.PI * 2);
    airCtx.fill();
    for (const off of [0, 0.14]) {
      const v = u - off;
      if (v <= 0) continue;
      const k = (1 - v) * (off ? 0.7 : 1);
      const r = (0.15 + 0.85 * (1 - Math.pow(1 - v, 2))) * 84 * airDpr;
      airCtx.lineWidth = Math.max(2, 3 * airDpr);
      airCtx.strokeStyle = "rgba(0,28,46," + (0.45 * k).toFixed(3) + ")";
      airCtx.beginPath();
      airCtx.arc(x, y, r + 1.8 * airDpr, 0, Math.PI * 2);
      airCtx.stroke();
      airCtx.lineWidth = Math.max(1.5, 2.2 * airDpr);
      airCtx.strokeStyle = "rgba(245,252,255," + (0.9 * k).toFixed(3) + ")";
      airCtx.beginPath();
      airCtx.arc(x, y, r, 0, Math.PI * 2);
      airCtx.stroke();
    }
  }
}
let airLastFrame = -Infinity;
function airFrame(now) {
  airRaf = 0;
  if (!airRiak.length) { air.hidden = true; airCtx.clearRect(0, 0, airW, airH); return; }
  if (now - airLastFrame >= 1000 / 30) { airLastFrame = now; airGambar(now); }
  airRaf = requestAnimationFrame(airFrame);
}
if (airGerak) {
  airUkuran();
  window.addEventListener("pointermove", (e) => {
    if (document.hidden || document.querySelector("dialog[open]")) return;
    const t = performance.now();
    const jauh = !airTitik || Math.hypot(e.clientX - airTitik.x, e.clientY - airTitik.y) >= 12;
    if (!jauh && t - airWaktu < 70) return; // tidak membanjiri riak saat kursor diam atau bergerak pelan
    airTitik = { x: e.clientX, y: e.clientY };
    airWaktu = t;
    airRiak.push({ x: e.clientX * airDpr, y: e.clientY * airDpr, t });
    if (airRiak.length > 16) airRiak.shift();
    air.hidden = false;
    if (!airRaf) airRaf = requestAnimationFrame(airFrame);
  }, { passive: true });
  window.addEventListener("resize", () => { airUkuran(); airRiak.length = 0; air.hidden = true; });
}

// ---------- Gelembung: gelembung naik pelan di atas foto, sebagian bergoyang ke samping ----------
const gel = $("gel");
const gelCtx = gel.getContext("2d");
const gelGerak = !(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
let gelAktif = false, gelRaf = 0, gelW = 0, gelH = 0, gelDpr = 1, gelLast = 0;
let gelembung = [];
let ikanOn = false; // ikan neon kartun yang berenang di atas foto akuarium
let ikan = [];
// Satu gelembung (ukuran dalam piksel CSS). acak = true saat awal, supaya tidak semua muncul dari bawah sekaligus
function gelBuat(acak) {
  const b = { r: 0, x: 0, y: 0, v: 0, ph: Math.random() * 6.283, fr: 0.5 + Math.random() * 0.8, amp: 4 + Math.random() * 12 };
  gelUlang(b, acak);
  return b;
}
function gelUlang(b, acak) {
  b.r = 5 + Math.random() * 18;
  b.x = Math.random() * innerWidth;
  b.y = acak ? Math.random() * innerHeight : innerHeight + b.r + Math.random() * 60;
  b.v = (16 + Math.random() * 34) * (gelGerak ? 1 : 0.3); // piksel per detik
}
function gelUkuran() {
  gelDpr = Math.min(window.devicePixelRatio || 1, 1.5);
  gelW = Math.round(innerWidth * gelDpr);
  gelH = Math.round(innerHeight * gelDpr);
  gel.width = gelW;
  gel.height = gelH;
  const n = Math.min(60, Math.max(20, Math.round((innerWidth * innerHeight) / 12000)));
  gelembung = Array.from({ length: n }, () => gelBuat(true));
  if (ikanOn) ikanBuat();
}
function gelGambar(now) {
  const dt = gelLast ? Math.min(0.05, (now - gelLast) / 1000) : 0;
  gelLast = now;
  gelCtx.clearRect(0, 0, gelW, gelH);
  const t = now / 1000;
  for (const b of gelembung) {
    b.y -= b.v * dt;
    if (b.y + b.r < -10) gelUlang(b, false);
    const x = b.x + (gelGerak ? Math.sin(t * b.fr + b.ph) * b.amp : 0);
    const cx = x * gelDpr, cy = b.y * gelDpr, rr = b.r * gelDpr;
    gelCtx.beginPath();
    gelCtx.arc(cx, cy, rr, 0, Math.PI * 2);
    gelCtx.fillStyle = "rgba(255,255,255,0.10)";
    gelCtx.fill();
    gelCtx.lineWidth = Math.max(1, rr * 0.12);
    gelCtx.strokeStyle = "rgba(255,255,255,0.65)";
    gelCtx.stroke();
    gelCtx.beginPath(); // kilau kecil di sisi kiri atas
    gelCtx.arc(cx - rr * 0.38, cy - rr * 0.38, rr * 0.22, 0, Math.PI * 2);
    gelCtx.fillStyle = "rgba(255,255,255,0.7)";
    gelCtx.fill();
  }
  if (ikanOn) ikanGambar(t, dt);
}
let gelLastDraw = -Infinity;
// ---------- Ikan neon kartun: berenang di atas foto akuarium, arah acak, mendekati kursor bila ada ----------
let kursor = null; // { x, y, t }: posisi kursor atau sentuhan terakhir (piksel CSS)
["pointermove", "pointerdown"].forEach((ev) => window.addEventListener(ev, (e) => { kursor = { x: e.clientX, y: e.clientY, t: performance.now() }; }, { passive: true }));
const KURSOR_AKTIF = 3000; // ms: setelah tidak ada gerakan, ikan kembali berkeliling sendiri
// Sprite koi (gambar tanpa latar, di bg/ikan/): pandangan samping, atas, dan tiga per empat
const IKAN_IMG = { samping: new Image(), atas: new Image(), tiga: new Image() };
IKAN_IMG.samping.src = "bg/ikan/koi-tubuh.png"; // badan koi (sprite samping dipotong di pangkal ekor)
const IKAN_EKOR = new Image();
IKAN_EKOR.src = "bg/ikan/koi-ekor.png";
IKAN_IMG.atas.src = "bg/ikan/koi-atas.png";
IKAN_IMG.tiga.src = "bg/ikan/koi-tiga-empat.png";
const JENIS_IKAN = ["samping"]; // semua koi pandangan samping, seperti ikan di akuarium
function ikanBaru() {
  const sudut = Math.random() * Math.PI * 2, v = (18 + Math.random() * 30) * (gelGerak ? 1 : 0.3);
  return {
    x: Math.random() * innerWidth,
    y: innerHeight * (0.28 + Math.random() * 0.6),
    vx: Math.cos(sudut) * v,
    vy: Math.sin(sudut) * v * 0.4,
    p: 16 + Math.random() * 12,
    ph: Math.random() * 6.283,
    jenis: JENIS_IKAN[Math.floor(Math.random() * JENIS_IKAN.length)],
    hadap: Math.random() < 0.5 ? 1 : -1,
  };
}
function ikanBuat() {
  const n = Math.min(10, Math.max(4, Math.round((innerWidth * innerHeight) / 160000)));
  ikan = Array.from({ length: n }, () => ikanBaru());
}
function ikanGambar(t, dt) {
  const c = gelCtx, now = performance.now();
  const kejar = kursor && now - kursor.t < KURSOR_AKTIF;
  const kecepatanMaks = (kejar ? 90 : 45) * (gelGerak ? 1 : 0.3);
  for (const f of ikan) {
    if (kejar) {
      const dx = kursor.x - f.x, dy = kursor.y - f.y, jarak = Math.hypot(dx, dy) || 1;
      if (jarak > 40) { // belok halus menuju kursor
        const k = Math.min(1, dt * 2.2);
        f.vx += ((dx / jarak) * kecepatanMaks - f.vx) * k;
        f.vy += ((dy / jarak) * kecepatanMaks * 0.6 - f.vy) * k;
      }
    } else if (Math.random() < dt * 0.5) { // sesekali ganti arah secara acak
      const sudut = Math.random() * Math.PI * 2, v = Math.hypot(f.vx, f.vy) || 30;
      f.vx = Math.cos(sudut) * v;
      f.vy = Math.sin(sudut) * v * 0.4;
    }
    const sp = Math.hypot(f.vx, f.vy);
    if (sp < 12) { // jangan sampai diam
      const sudut = Math.random() * Math.PI * 2;
      f.vx = Math.cos(sudut) * 15;
      f.vy = Math.sin(sudut) * 6;
    } else if (sp > kecepatanMaks) {
      f.vx *= kecepatanMaks / sp;
      f.vy *= kecepatanMaks / sp;
    }
    f.x += f.vx * dt;
    f.y += f.vy * dt + Math.sin(t * 0.7 + f.ph) * 0.1;
    if (f.x < -50) f.x = innerWidth + 50; // keluar di satu sisi, muncul di sisi lain
    else if (f.x > innerWidth + 50) f.x = -50;
    if (f.y < innerHeight * 0.2) { f.y = innerHeight * 0.2; f.vy = Math.abs(f.vy); }
    if (f.y > innerHeight * 0.9) { f.y = innerHeight * 0.9; f.vy = -Math.abs(f.vy); }
    if (Math.abs(f.vx) > 4) f.hadap = f.vx > 0 ? 1 : -1; // menghadap arah gerak
    const img = IKAN_IMG[f.jenis];
    if (!img.complete || !img.naturalWidth || !IKAN_EKOR.complete) continue;
    const tinggi = f.p * 2 * gelDpr, lebar = (tinggi * 256) / 110; // lebar sprite utuh (256 x 110)
    c.save();
    c.translate(f.x * gelDpr, f.y * gelDpr);
    c.scale(-f.hadap, 1); // kepala ke arah gerak; sprite aslinya menghadap kiri
    c.transform(1, 0, Math.sin(t * 6 + f.ph) * 0.05, 1, 0, 0); // badan meliuk pelan
    // ekor: diputar di pangkalnya (sekitar 74% lebar sprite), mengibas bergantian
    const pangkal = -lebar / 2 + lebar * (190 / 256);
    c.save();
    c.translate(pangkal, 0);
    c.rotate(Math.sin(t * 8 + f.ph) * 0.4);
    c.drawImage(IKAN_EKOR, 0, -tinggi / 2, lebar * (66 / 256), tinggi);
    c.restore();
    c.drawImage(img, -lebar / 2, -tinggi / 2, lebar * (194 / 256), tinggi); // badan menutupi sambungan
    c.restore();
  }
}
function gelFrame(now) {
  gelRaf = 0;
  if (!gelAktif || document.hidden) return;
  if (now - gelLastDraw >= jedaFrame(now)) { gelLastDraw = now; gelGambar(now); }
  gelRaf = requestAnimationFrame(gelFrame);
}
function gelNyala(on) {
  if (on === gelAktif) return;
  gelAktif = on;
  gel.hidden = !on;
  if (on) {
    gelUkuran();
    gelLast = 0;
    if (!gelRaf && !document.hidden) gelRaf = requestAnimationFrame(gelFrame);
  } else if (gelRaf) {
    cancelAnimationFrame(gelRaf);
    gelRaf = 0;
  }
}
window.addEventListener("resize", () => { if (gelAktif) gelUkuran(); });
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && gelAktif && !gelRaf) gelRaf = requestAnimationFrame(gelFrame);
});

// ---------- Adegan: pemandangan yang digambar di canvas dan bergerak (hujan, salju, kunang-kunang, bintang, ombak) ----------
const adeganEl = $("adegan");
const adeganCtx = adeganEl.getContext("2d");
let adeganId = null, adeganRaf = 0, adeganDraw = -Infinity, adeganLast = 0, adeganT0 = 0, adeganW = 0, adeganH = 0, adeganDpr = 1, adeganSt = null;
const acak = (a, b) => a + Math.random() * (b - a);
// Langit bertingkat dari atas ke bawah
function langit(c, W, H, warna) {
  const g = c.createLinearGradient(0, 0, 0, H);
  warna.forEach((w, i) => g.addColorStop(i / (warna.length - 1), w));
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
}
// Garis bukit atau gunung dengan sinus (tidak acak per frame, jadi tampilannya tetap)
function siluet(c, W, H, y0, amp, fr, ph, warna) {
  c.beginPath();
  c.moveTo(0, H);
  for (let x = 0; x <= W; x += 8) c.lineTo(x, y0 - amp * (0.6 * Math.sin(x * fr + ph) + 0.4 * Math.sin(x * fr * 2.3 + ph * 1.7)));
  c.lineTo(W, H);
  c.closePath();
  c.fillStyle = warna;
  c.fill();
}
const ADEGAN = {
  hujan: {
    init(W, H) {
      return {
        tetes: Array.from({ length: Math.round((W * H) / 9000) }, () => ({ x: acak(0, W), y: acak(-H, H), v: acak(600, 950), p: acak(12, 22) })),
        gedung: Array.from({ length: 16 }, (_, i) => ({ x: (i * W) / 15 - 20, h: H * acak(0.18, 0.42), lampu: Array.from({ length: 6 }, () => [acak(0, 1), acak(0, 1), Math.random() < 0.5]) })),
        kilat: 0, tunggu: acak(3, 8),
      };
    },
    draw(c, W, H, t, dt, st) {
      langit(c, W, H, ["#0b1220", "#1b2638", "#2a3a52"]);
      for (const g of st.gedung) {
        c.fillStyle = "#070b14";
        c.fillRect(g.x, H - g.h, W / 15 + 12, g.h);
        for (const [lx, ly, nyala] of g.lampu) {
          if (!nyala) continue;
          c.fillStyle = "rgba(253,224,130,0.55)";
          c.fillRect(g.x + lx * (W / 15), H - g.h + ly * g.h * 0.9, 4, 6);
        }
      }
      st.tunggu -= dt;
      if (st.tunggu <= 0) { st.kilat = 1; st.tunggu = acak(4, 10); }
      if (st.kilat > 0) {
        c.fillStyle = "rgba(210,225,255," + (0.22 * st.kilat).toFixed(3) + ")";
        c.fillRect(0, 0, W, H);
        st.kilat = Math.max(0, st.kilat - dt * 3);
      }
      c.strokeStyle = "rgba(200,215,240,0.45)";
      c.lineWidth = 1;
      c.beginPath();
      for (const d of st.tetes) {
        d.y += d.v * dt;
        d.x -= d.v * 0.14 * dt;
        if (d.y > H) { d.y = acak(-120, 0); d.x = acak(0, W + 60); }
        if (d.x < -20) d.x += W + 40;
        c.moveTo(d.x, d.y);
        c.lineTo(d.x + d.p * 0.14, d.y - d.p);
      }
      c.stroke();
    },
  },
  salju: {
    init(W, H) {
      return { kepingan: Array.from({ length: Math.round((W * H) / 6000) }, () => ({ x: acak(0, W), y: acak(0, H), r: acak(1, 3.2), v: acak(18, 55), ph: acak(0, 6.28) })) };
    },
    draw(c, W, H, t, dt, st) {
      langit(c, W, H, ["#2c4a6b", "#7f9bb8", "#dbe6f0"]);
      siluet(c, W, H, H * 0.62, H * 0.22, 0.004, 1.2, "#8ea5bf");
      siluet(c, W, H, H * 0.75, H * 0.16, 0.007, 3.1, "#5a7290");
      siluet(c, W, H, H * 0.92, H * 0.06, 0.011, 0.4, "#e9f1f7");
      c.fillStyle = "rgba(255,255,255,0.9)";
      for (const k of st.kepingan) {
        k.y += k.v * dt;
        if (k.y > H + 5) { k.y = -5; k.x = acak(0, W); }
        const x = k.x + Math.sin(t * 0.9 + k.ph) * 14;
        c.beginPath();
        c.arc(x, k.y, k.r, 0, Math.PI * 2);
        c.fill();
      }
    },
  },
  kunang: {
    init(W, H) {
      return { kunang: Array.from({ length: 36 }, () => ({ x: acak(0, W), y: acak(H * 0.4, H * 0.95), ph: acak(0, 6.28), vx: acak(-14, 14), vy: acak(-9, 9) })) };
    },
    draw(c, W, H, t, dt, st) {
      langit(c, W, H, ["#1a2540", "#4a4a6a", "#e7a25c"]);
      siluet(c, W, H, H * 0.7, H * 0.1, 0.005, 2.0, "#23352a");
      siluet(c, W, H, H * 0.85, H * 0.06, 0.009, 0.7, "#142219");
      for (const k of st.kunang) {
        k.x += k.vx * dt;
        k.y += k.vy * dt + Math.sin(t + k.ph) * 0.6;
        if (k.x < -10) k.x = W + 10;
        if (k.x > W + 10) k.x = -10;
        if (k.y < H * 0.35) k.y = H * 0.95;
        if (k.y > H) k.y = H * 0.4;
        const a = 0.5 + 0.5 * Math.sin(t * 2.2 + k.ph);
        const g = c.createRadialGradient(k.x, k.y, 0, k.x, k.y, 9);
        g.addColorStop(0, "rgba(255,240,150," + (0.9 * a).toFixed(3) + ")");
        g.addColorStop(1, "rgba(255,240,150,0)");
        c.fillStyle = g;
        c.fillRect(k.x - 9, k.y - 9, 18, 18);
      }
    },
  },
  bintang: {
    init(W, H) {
      return {
        bintang: Array.from({ length: Math.round((W * H) / 5000) }, () => ({ x: acak(0, W), y: acak(0, H * 0.8), r: acak(0.5, 1.8), ph: acak(0, 6.28), fr: acak(0.8, 2.5) })),
        jatuh: null, tunggu: acak(3, 7),
      };
    },
    draw(c, W, H, t, dt, st) {
      langit(c, W, H, ["#03060f", "#0c1a38", "#1d2f5c"]);
      for (const b of st.bintang) {
        const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * b.fr + b.ph));
        c.fillStyle = "rgba(255,255,255," + a.toFixed(3) + ")";
        c.beginPath();
        c.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        c.fill();
      }
      siluet(c, W, H, H * 0.9, H * 0.07, 0.006, 1.5, "#050a16");
      st.tunggu -= dt;
      if (!st.jatuh && st.tunggu <= 0) {
        st.jatuh = { x: acak(0, W * 0.8), y: acak(0, H * 0.3), vx: W * 0.9, vy: H * 0.45, sisa: 1 };
        st.tunggu = acak(4, 9);
      }
      const s = st.jatuh;
      if (s) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.sisa -= dt * 1.2;
        const len = Math.hypot(s.vx, s.vy), ux = s.vx / len, uy = s.vy / len, panjang = 140;
        const g = c.createLinearGradient(s.x - ux * panjang, s.y - uy * panjang, s.x, s.y);
        g.addColorStop(0, "rgba(255,255,255,0)");
        g.addColorStop(1, "rgba(255,255,255," + Math.max(0, s.sisa).toFixed(3) + ")");
        c.strokeStyle = g;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(s.x - ux * panjang, s.y - uy * panjang);
        c.lineTo(s.x, s.y);
        c.stroke();
        if (s.sisa <= 0) st.jatuh = null;
      }
    },
  },
  ombak: {
    init() { return {}; },
    draw(c, W, H, t) {
      const hor = H * 0.58, sx = W * 0.72, sy = hor - H * 0.02;
      langit(c, W, H, ["#2b5876", "#e8805e", "#ffc07a"]);
      const glow = c.createRadialGradient(sx, sy, 0, sx, sy, H * 0.35);
      glow.addColorStop(0, "rgba(255,240,200,0.9)");
      glow.addColorStop(1, "rgba(255,240,200,0)");
      c.fillStyle = glow;
      c.fillRect(0, 0, W, H);
      c.fillStyle = "#fff3cf";
      c.beginPath();
      c.arc(sx, sy, H * 0.05, 0, Math.PI * 2);
      c.fill();
      const laut = c.createLinearGradient(0, hor, 0, H);
      laut.addColorStop(0, "#2a8ca6");
      laut.addColorStop(1, "#0d3d57");
      c.fillStyle = laut;
      c.fillRect(0, hor, W, H - hor);
      c.fillStyle = "rgba(255,230,160,0.35)"; // pantulan matahari di air
      for (let i = 0; i < 9; i++) {
        const w = H * 0.14 * (1 - i / 10);
        c.fillRect(sx - w / 2 + Math.sin(t * 1.5 + i) * 6, hor + 6 + i * (H * 0.035), w, 3);
      }
      c.lineWidth = 2; // garis ombak yang bergerak
      for (let k = 0; k < 6; k++) {
        const y = hor + 10 + k * ((H - hor) / 6);
        c.strokeStyle = "rgba(255,255,255," + (0.12 + k * 0.02).toFixed(3) + ")";
        c.beginPath();
        for (let x = 0; x <= W; x += 10) c.lineTo(x, y + Math.sin(x * 0.01 + t * (1 + k * 0.3) + k) * (3 + k));
        c.stroke();
      }
    },
  },
};
function adeganUkur() {
  adeganDpr = Math.min(window.devicePixelRatio || 1, 1.5);
  adeganW = innerWidth;
  adeganH = innerHeight;
  adeganEl.width = Math.round(adeganW * adeganDpr);
  adeganEl.height = Math.round(adeganH * adeganDpr);
  if (adeganId) adeganSt = ADEGAN[adeganId].init(adeganW, adeganH);
}
function adeganFrame(now) {
  adeganRaf = 0;
  if (!adeganId || document.hidden) return;
  if (now - adeganDraw >= jedaFrame(now)) {
    adeganDraw = now;
    const dt = adeganLast ? Math.min(0.05, (now - adeganLast) / 1000) : 0;
    adeganLast = now;
    adeganCtx.setTransform(adeganDpr, 0, 0, adeganDpr, 0, 0);
    ADEGAN[adeganId].draw(adeganCtx, adeganW, adeganH, (now - adeganT0) / 1000, dt, adeganSt);
  }
  adeganRaf = requestAnimationFrame(adeganFrame);
}
function adeganNyala(id) {
  if (id === adeganId) return;
  adeganId = id;
  adeganEl.hidden = !id;
  if (id) {
    adeganUkur();
    adeganT0 = performance.now();
    adeganLast = 0;
    if (!adeganRaf && !document.hidden) adeganRaf = requestAnimationFrame(adeganFrame);
  } else if (adeganRaf) {
    cancelAnimationFrame(adeganRaf);
    adeganRaf = 0;
  }
}
window.addEventListener("resize", () => { if (adeganId) adeganUkur(); });
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && adeganId && !adeganRaf) adeganRaf = requestAnimationFrame(adeganFrame);
});

function terapkanLatar() {
  const a = latarAktif();
  document.documentElement.style.setProperty("--latar", latarCss(a));
  fxNyala(!!a.animasi);
  ikanOn = a.ikan === true;
  if (ikanOn && !ikan.length) ikanBuat();
  gelNyala(a.id === "akuarium"); // gelembung hanya untuk latar Akuarium
  efekNyala(a.efek || null, a.efekAtas || null);
  efekNyala2(a.efek2 || null, a.efek2Atas || null);
  adeganNyala(a.adegan || null);
  $("latar-nama").textContent = latar.harian ? "Hari ini: " + a.nama : a.nama;
  $("latar-harian").checked = latar.harian;
  $("latar-hapus").hidden = !latarSendiri.some((x) => x.id === latar.id);
  document.querySelectorAll(".latar-sw").forEach((b) => {
    const on = b.dataset.id === a.id;
    b.setAttribute("aria-checked", String(on));
    b.tabIndex = on ? 0 : -1; // satu tombol yang bisa difokus lewat Tab; panah untuk memilih yang lain
  });
}
function bangunLatar() {
  const g = $("latar-pilih");
  g.textContent = "";
  latarSemua().forEach((x) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "latar-sw";
    b.dataset.id = x.id;
    b.setAttribute("role", "radio");
    b.title = x.nama;
    b.setAttribute("aria-label", "Latar " + x.nama);
    b.style.background = latarCss(x);
    b.addEventListener("click", () => simpanLatar({ id: x.id, harian: false }));
    g.append(b);
  });
  g.addEventListener("keydown", (e) => {
    if (!["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"].includes(e.key)) return;
    e.preventDefault();
    const sw = [...g.querySelectorAll(".latar-sw")];
    const i = Math.max(0, sw.indexOf(document.activeElement));
    const dir = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
    const next = sw[(i + dir + sw.length) % sw.length];
    next.focus();
    next.click();
  });
  const tambah = document.createElement("button");
  tambah.type = "button";
  tambah.className = "latar-sw latar-plus";
  tambah.id = "latar-tambah";
  tambah.title = "Tambah latar dari link";
  tambah.setAttribute("aria-label", "Tambah latar dari link");
  tambah.textContent = "+";
  tambah.disabled = latarSendiri.length >= LATAR_SENDIRI_MAKS;
  tambah.addEventListener("click", () => {
    $("latar-url").value = "";
    $("latar-judul-input").value = "";
    $("latar-err").textContent = "";
    dlgLatar.showModal();
    $("latar-url").focus();
  });
  g.append(tambah);
  $("latar-harian").addEventListener("change", () => simpanLatar({ id: latar.id, harian: $("latar-harian").checked }));
}
// Latar dari link: dialog tambah, dan hapus untuk latar dari link yang sedang dipilih
const dlgLatar = $("dlg-latar");
$("latar-batal").addEventListener("click", () => dlgLatar.close());
$("form-latar").addEventListener("submit", async (e) => {
  e.preventDefault();
  const url = normUrlFoto($("latar-url").value);
  if (!url) return ($("latar-err").textContent = "Link harus https:// dan berupa gambar yang bisa diakses.");
  const id = "f" + idLink(url).slice(1);
  if (latarSemua().some((x) => x.id === id)) return ($("latar-err").textContent = "Latar dari link ini sudah ada.");
  if (latarSendiri.length >= LATAR_SENDIRI_MAKS) return ($("latar-err").textContent = "Maksimal " + LATAR_SENDIRI_MAKS + " latar dari link.");
  const nama = $("latar-judul-input").value.trim().slice(0, 24) || hostOf(url) || "Latar saya";
  const baru = [...latarSendiri, { id, nama, foto: url }];
  try {
    await store.set("latarSendiri", baru);
  } catch (err) {
    return ($("latar-err").textContent = "Gagal menyimpan: " + (err && err.message ? err.message : err));
  }
  latarSendiri = baru;
  dlgLatar.close();
  simpanLatar({ id, harian: false });
  bangunLatar();
});
function normUrlFoto(v) {
  const href = normalUrl(v);
  return href && fotoAman(href) ? href : null;
}
$("latar-hapus").addEventListener("click", async () => {
  const sekarang = latarSendiri.find((x) => x.id === latar.id);
  if (!sekarang) return;
  if (!(await konfirmasi('Hapus latar "' + sekarang.nama + '"?'))) return;
  const baru = latarSendiri.filter((x) => x.id !== sekarang.id);
  try {
    await store.set("latarSendiri", baru);
  } catch (err) {
    return msg("Gagal menghapus latar.");
  }
  latarSendiri = baru;
  simpanLatar({ id: LATAR_DEFAULT, harian: false });
  bangunLatar();
});

async function simpanLatar(next) {
  latar = next;
  terapkanLatar();
  try { await store.set("latar", latar); } catch (e) { msg("Gagal menyimpan latar."); }
}


// ---------- Mulai ----------
// Perubahan dari tab lain (tab baru kedua yang terbuka) ikut tampil, supaya simpan dari tab lama tidak menimpa data baru.
function dariLuar(nilai) {
  const baru = rapikanPins(nilai);
  if (JSON.stringify(baru) === JSON.stringify(pins)) return;
  pins = baru;
  renderPins();
}
function pantau() {
  if (hasChrome) {
    if (chrome.storage.onChanged) chrome.storage.onChanged.addListener((c, area) => {
      if (area !== "local") return;
      if (c.pins) dariLuar(c.pins.newValue);
      if (c.latar && c.latar.newValue) { latar = normLatar(c.latar.newValue); terapkanLatar(); }
    });
  } else {
    window.addEventListener("storage", (e) => {
      if (e.key !== "pins") return;
      try { dariLuar(JSON.parse(e.newValue)); } catch (err) {}
    });
  }
}
function labelVersi() {
  try {
    const v = chrome.runtime.getManifest().version;
    $("ver").textContent = "Aistim Tool v" + v + (chrome.runtime.id ? " · ID extension: " + chrome.runtime.id : "");
  } catch (e) {
    $("ver").textContent = "Aistim Board";
  }
}
// ---------- Jadwal sholat: kalender bulanan dari api.aladhan.com (metode Kemenag RI), di-cache per bulan ----------
// Sumber: kota pilihan (default Jakarta), atau lokasi perangkat (koordinat dibulatkan 2 desimal, sekitar 1 km).
const SHOLAT_KOTA = ["Jakarta", "Bandung", "Surabaya", "Semarang", "Yogyakarta", "Medan", "Palembang", "Makassar", "Denpasar", "Balikpapan", "Banjarmasin", "Pekanbaru", "Padang", "Samarinda", "Manado", "Pontianak", "Malang"];
const SHOLAT_WAKTU = [["Subuh", "Fajr"], ["Terbit", "Sunrise"], ["Dzuhur", "Dhuhr"], ["Ashar", "Asr"], ["Maghrib", "Maghrib"], ["Isya", "Isha"]];
const SHOLAT_METODE = 20; // Kementerian Agama RI di Aladhan
const SHOLAT_LOKASI = "__lokasi";
let sholatSumber = { tipe: "kota", kota: "Jakarta" };
let sholatBulan = null; // { kunci, hari: { [tanggal]: [jam x6] } }
let sholatHari = -1;
function jamDariTeks(t) { return String(t || "").replace(/\s*\(.*\)\s*$/, "").trim(); }
function menitDari(hm) { const [h, m] = hm.split(":").map(Number); return h * 60 + m; }
function kunciSumber(sum, y, m) {
  return sum.tipe === "kota" ? "sholat-k-" + sum.kota + "-" + y + "-" + m : "sholat-g-" + sum.lat + "-" + sum.lon + "-" + y + "-" + m;
}
function urlSumber(sum, y, m) {
  const dasar = "https://api.aladhan.com/v1/";
  if (sum.tipe === "kota") return dasar + "calendarByCity/" + y + "/" + m + "?city=" + encodeURIComponent(sum.kota) + "&country=Indonesia&method=" + SHOLAT_METODE;
  return dasar + "calendar/" + y + "/" + m + "?latitude=" + sum.lat + "&longitude=" + sum.lon + "&method=" + SHOLAT_METODE;
}
async function muatBulanSholat(sum, y, m) {
  const kunci = kunciSumber(sum, y, m);
  let simpan = null;
  try { simpan = await store.get(kunci, null); } catch (e) {}
  if (simpan && simpan.hari) return { kunci, hari: simpan.hari };
  const r = await fetch(urlSumber(sum, y, m), { cache: "no-cache" });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const j = await r.json();
  const hari = {};
  for (const d of (j && j.data) || []) {
    hari[parseInt(d.date.gregorian.day, 10)] = SHOLAT_WAKTU.map(([, en]) => jamDariTeks(d.timings[en]));
  }
  try { await store.set(kunci, { hari }); } catch (e) {}
  return { kunci, hari };
}
function renderSholat(now) {
  const ul = $("sholat-daftar");
  ul.textContent = "";
  const jam = sholatBulan && sholatBulan.hari[now.getDate()];
  if (!jam) return;
  const menit = now.getHours() * 60 + now.getMinutes();
  // Waktu berikutnya: waktu sholat pertama yang belum lewat (Terbit tidak dihitung)
  let next = -1;
  SHOLAT_WAKTU.forEach((w, i) => { if (i !== 1 && next < 0 && menitDari(jam[i]) > menit) next = i; });
  SHOLAT_WAKTU.forEach(([nama], i) => {
    const li = document.createElement("li");
    if (i === next) li.classList.add("next");
    const a = document.createElement("span");
    a.textContent = nama;
    const b = document.createElement("span");
    b.textContent = jam[i];
    li.append(a, b);
    ul.append(li);
  });
}
async function segarSholat() {
  const now = new Date();
  sholatHari = now.getDate();
  $("sholat-tanggal").textContent = now.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long" });
  const sumber = sholatSumber, kunci = kunciSumber(sumber, now.getFullYear(), now.getMonth() + 1);
  // Lokasi bisa berganti selama jadwal dimuat (mis. deteksi lokasi selesai lebih dulu): hasil untuk lokasi lama dibuang,
  // supaya jadwal kota lama tidak menimpa jadwal lokasi yang baru
  const masihBerlaku = () => kunciSumber(sholatSumber, now.getFullYear(), now.getMonth() + 1) === kunci;
  try {
    if (!sholatBulan || sholatBulan.kunci !== kunci) {
      const hasil = await muatBulanSholat(sumber, now.getFullYear(), now.getMonth() + 1);
      if (!masihBerlaku()) return;
      sholatBulan = hasil;
    }
    $("sholat-info").textContent = catatanLokasi();
  } catch (e) {
    if (!masihBerlaku()) return;
    if (!sholatBulan || sholatBulan.kunci !== kunci) {
      sholatBulan = null;
      $("sholat-info").textContent = "Jadwal belum bisa dimuat. Periksa koneksi internet.";
    }
  }
  renderSholat(now);
  perbaruiNamaLokasi();
}
function pesanLokasiGagal(err) {
  const kode = err && err.code;
  if (kode === 1) return "Izin lokasi ditolak. Izinkan lokasi untuk halaman ini di browser, dan pastikan Location Services untuk Chrome aktif (Pengaturan macOS > Privacy & Security > Location Services).";
  if (kode === 2) return "Lokasi tidak tersedia. Pastikan Location Services untuk Chrome aktif di Pengaturan macOS.";
  if (kode === 3) return "Waktu habis saat mencari lokasi. Tekan Deteksi untuk mencoba lagi.";
  return "Gagal mendeteksi lokasi" + (err && err.message ? ": " + err.message : ".") + " Pilih kota dari daftar.";
}
// Nama lokasi untuk ikon peta: nama kota pilihan, atau nama wilayah dari koordinat (OpenStreetMap Nominatim, dicache)
const namaLokasiProses = new Map(); // kunci koordinat -> Promise nama (permintaan yang sedang berjalan)
// Kebijakan Nominatim: paling banyak 1 permintaan per detik. Permintaan berikutnya menunggu giliran.
let nominatimTerakhir = 0;
async function giliranNominatim() {
  const tunggu = nominatimTerakhir + 1100 - Date.now();
  nominatimTerakhir = Math.max(Date.now(), nominatimTerakhir + 1100);
  if (tunggu > 0) await new Promise((r) => setTimeout(r, tunggu));
}
async function perbaruiNamaLokasi() {
  const el = $("sholat-lokasi-nama");
  if (sholatSumber.tipe === "kota") { el.textContent = sholatSumber.kota; return; }
  const { lat, lon } = sholatSumber;
  const kunci = "lokasi-nama-" + lat + "-" + lon;
  el.textContent = "Mencari nama lokasi…";
  let nama = null;
  try { nama = await store.get(kunci, null); } catch (e) {}
  if (!nama && namaLokasiProses.has(kunci)) nama = await namaLokasiProses.get(kunci);
  else if (!nama) {
    let selesai; namaLokasiProses.set(kunci, new Promise((r) => { selesai = r; }));
    try {
      await giliranNominatim();
      const r = await fetch("https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=id&lat=" + lat + "&lon=" + lon, { cache: "force-cache" });
      if (r.ok) {
        const j = await r.json();
        const a = j.address || {};
        const kota = a.city || a.town || a.municipality || a.county || a.village || "";
        nama = [kota, a.state || ""].filter(Boolean).join(", ") || null;
        if (nama) store.set(kunci, nama).catch(() => {});
      }
    } catch (e) {}
    selesai(nama); namaLokasiProses.delete(kunci);
  }
  // Jika lokasi sudah berganti selama menunggu, jangan timpa nama yang baru
  if (sholatSumber.tipe !== "koor" || sholatSumber.lat !== lat || sholatSumber.lon !== lon) return;
  el.textContent = nama || (lat + ", " + lon);
}
function sinkronkanPilihanSholat() {
  $("sholat-kota").value = sholatSumber.tipe === "koor" ? SHOLAT_LOKASI : sholatSumber.kota;
}
// Lokasi perangkat untuk jadwal sholat.
// segar = true: dipakai saat pengguna menekan Deteksi atau memilih "Lokasi saya"; minta posisi baru yang akurat
// (tanpa posisi simpanan browser), dan bila gagal karena waktu habis atau sinyal, coba lagi dengan akurasi biasa.
function ambilPosisi(segar) {
  return new Promise((ok, gagal) => {
    const coba = (opsi, cadangan) => navigator.geolocation.getCurrentPosition(ok, (err) => {
      if (cadangan && !(err && err.code === 1)) coba(cadangan); else gagal(err);
    }, opsi);
    if (segar) coba({ enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 });
    else coba({ enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 });
  });
}
// Simpan posisi (dibulatkan 2 desimal, sekitar 1 km) beserta akurasi dan waktunya; jadwal dimuat ulang hanya bila koordinat berubah
function terapkanPosisi(pos) {
  const bulat = (v) => Math.round(v * 100) / 100;
  const baru = { tipe: "koor", lat: bulat(pos.coords.latitude), lon: bulat(pos.coords.longitude), akurasi: Math.round(pos.coords.accuracy || 0), t: Date.now() };
  const pindah = sholatSumber.tipe !== "koor" || sholatSumber.lat !== baru.lat || sholatSumber.lon !== baru.lon;
  sholatSumber = baru;
  store.set("sholatSumber", sholatSumber).catch(() => {});
  sinkronkanPilihanSholat();
  if (pindah) sholatBulan = null;
  segarSholat();
}
// Lokasi dari alamat IP bisa meleset hingga puluhan km (bahkan salah kota): beri tahu pengguna
function catatanLokasi() {
  if (sholatSumber.tipe !== "koor" || !(sholatSumber.akurasi > 5000)) return "";
  return "Lokasi ini perkiraan (meleset hingga ±" + Math.round(sholatSumber.akurasi / 1000) + " km). Jika kotanya salah, tekan Deteksi atau pilih kota dari daftar.";
}
function deteksiLokasi() {
  if (!navigator.geolocation) {
    $("sholat-info").textContent = "Browser ini tidak mendukung deteksi lokasi. Pilih kota dari daftar.";
    return;
  }
  $("sholat-info").textContent = "Mendeteksi lokasi…";
  ambilPosisi(true).then(terapkanPosisi, (err) => {
    $("sholat-info").textContent = pesanLokasiGagal(err);
    console.warn("[sholat] geolocation gagal", err && err.code, err && err.message);
    sinkronkanPilihanSholat();
  });
}
// Bila memakai "Lokasi saya": perbarui posisi diam-diam saat Board dibuka, paling sering sekali per jam,
// hanya bila izin lokasi sudah diberikan (tidak memunculkan permintaan izin baru)
async function segarkanLokasiDiam() {
  if (sholatSumber.tipe !== "koor" || !navigator.geolocation) return;
  if (sholatSumber.t && Date.now() - sholatSumber.t < 3600000) return;
  try {
    if (!navigator.permissions) return;
    const izin = await navigator.permissions.query({ name: "geolocation" });
    if (izin.state !== "granted") return;
  } catch (e) { return; }
  ambilPosisi(false).then(terapkanPosisi, (err) => console.warn("[sholat] penyegaran lokasi gagal", err && err.code, err && err.message));
}
async function mulaiSholat() {
  const pilih = $("sholat-kota");
  for (const k of SHOLAT_KOTA) {
    const o = document.createElement("option");
    o.value = k;
    o.textContent = k;
    pilih.append(o);
  }
  const lok = document.createElement("option");
  lok.value = SHOLAT_LOKASI;
  lok.textContent = "Lokasi saya";
  pilih.prepend(lok);
  let tersimpan = null;
  try { tersimpan = await store.get("sholatSumber", null); } catch (e) {}
  if (tersimpan && tersimpan.tipe === "kota" && SHOLAT_KOTA.includes(tersimpan.kota)) sholatSumber = tersimpan;
  else if (tersimpan && tersimpan.tipe === "koor" && Number.isFinite(tersimpan.lat) && Number.isFinite(tersimpan.lon)) sholatSumber = tersimpan;
  sinkronkanPilihanSholat();
  pilih.addEventListener("change", () => {
    if (pilih.value === SHOLAT_LOKASI) {
      deteksiLokasi(); // selalu deteksi ulang; jadwal lama tetap tampil sampai lokasi baru didapat
      return;
    }
    sholatSumber = { tipe: "kota", kota: pilih.value };
    sholatBulan = null;
    store.set("sholatSumber", sholatSumber).catch(() => {});
    segarSholat();
  });
  $("sholat-deteksi").addEventListener("click", deteksiLokasi);
  // Pertama kali dibuka: coba deteksi lokasi. Jika ditolak atau gagal, pakai kota (default Jakarta) dan tidak bertanya lagi.
  segarSholat(); // tampilkan dulu (kota atau lokasi tersimpan)
  if (!tersimpan && navigator.geolocation) {
    ambilPosisi(false).then(terapkanPosisi, (err) => {
      store.set("sholatSumber", sholatSumber).catch(() => {});
      $("sholat-info").textContent = pesanLokasiGagal(err);
      console.warn("[sholat] geolocation gagal saat mulai", err && err.code, err && err.message);
    });
  } else if (!tersimpan) {
    store.set("sholatSumber", sholatSumber).catch(() => {});
  } else {
    segarkanLokasiDiam();
  }
  // Tiap menit perbarui waktu berikutnya; ganti hari = ambil ulang tanggal dan jadwalnya
  setInterval(() => {
    const now = new Date();
    if (now.getDate() !== sholatHari) segarSholat();
    else renderSholat(now);
  }, 60000);
}
async function mulai() {
  jamUkur();
  jamLoop();
  try { jamGaya = (await store.get("jamGaya", "analog")) === "digital" ? "digital" : "analog"; } catch (e) {}
  terapkanGayaJam();
  $("jam-gaya").addEventListener("click", () => {
    jamGaya = jamGaya === "digital" ? "analog" : "digital";
    terapkanGayaJam();
    store.set("jamGaya", jamGaya).catch(() => {});
  });
  tick();
  initQuote();
  mulaiSholat();
  const tersimpan = await store.get("pins", []);
  pins = rapikanPins(tersimpan);
  if (JSON.stringify(pins) !== JSON.stringify(tersimpan)) {
    try { await store.set("pins", pins); } catch (e) {}
  }
  try { latarSendiri = bacaLatarSendiri(await store.get("latarSendiri", [])); } catch (e) {}
  try { latar = normLatar(await store.get("latar", null)); } catch (e) {}
  bangunLatar();
  terapkanLatar();
  try { await muatCacheMenu(); } catch (e) {}
  renderPins();
  tampilSumber();
  labelVersi();
  pantau();
  muatMenuBersama(false); // tidak ditunggu: halaman sudah tampil dengan salinan tersimpan
  muatKutipan(); // tidak ditunggu: kutipan default sudah tampil
}
mulai().catch((e) => msg("Gagal memuat menu: " + (e && e.message ? e.message : e)));
