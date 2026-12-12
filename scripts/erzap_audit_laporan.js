// ==UserScript==
// @name         ERZAP - Audit Akun & Audit Neraca
// @namespace    erzap-audit
// @version      1.4.2
// @description  Panel Audit Akun (Laba Rugi) dan Audit Neraca di bawah panel Pencarian ERZAP, khusus SENTOT, SURYO, dan MANAJEMEN PUSAT
// @author       Pak mon
// @match        https://*.erzap.com/laporans/laporan_laba_rugi/new*
// @match        https://*.erzap.com/laporans/neraca/new*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

/*
 * auditlaporan.js
 * Panel "Audit Akun" (Laporan Laba Rugi) dan "Audit Neraca" (halaman Neraca)
 * ditampilkan langsung di bawah panel "Pencarian". Tidak ada tombol atau popup.
 *
 * Panel berisi:
 *   - Filter periode: Tipe Rekap, Tahun, Dari Bulan, Sampai Bulan (di header biru).
 *   - Kotak pilih outlet (ketik untuk mencari; "Pilih semua" di baris atas).
 *   - Tombol "Ambil Laporan": memuat laporan untuk setiap outlet yang dipilih,
 *     lalu menampilkan Beranda dan satu tab per outlet di bawah panel.
 *
 * Cara pakai: buka halaman Laporan Laba Rugi atau Neraca di tenant ERZAP mana pun (*.erzap.com);
 * panel muncul otomatis di bawah panel Pencarian, hanya untuk akun yang diizinkan (lihat AKSES_JSON).
 */
(function () {
  "use strict";

  // ====== HAK AKSES & FITUR (JSON) ======
  // "public"  -> fitur yang boleh dipakai SEMUA user.
  // "private" -> fitur yang HANYA boleh dipakai role yang punya fitur itu (atau "*" = semua). Nama fitur: auditLaporan.
  // "role"    -> "nama" = teks yang dicocokkan dengan #info_kasir (tanpa membedakan huruf besar/kecil, cukup sebagian nama),
  //              "fitur" = fitur private yang boleh dipakai role itu.
  // Catatan: ini hanya pengaturan tampilan di browser, BUKAN pengamanan.
  // Jika JSON salah ketik, akses ditutup (panel tidak dipasang untuk siapa pun).
  var AKSES_JSON = `{
    "public": [],
    "private": ["auditLaporan"],
    "role": {
      "pusat": {
        "nama": ["SENTOT", "SURYO", "MANAJEMEN PUSAT"],
        "fitur": ["*"]
      }
    }
  }`;
  function rapihNama(t) { return (t || "").replace(/\s+/g, " ").trim(); }
  function bacaAkses() {
    try {
      var a = JSON.parse(AKSES_JSON) || {};
      var role = a.role && typeof a.role === "object" ? a.role : {};
      return {
        pub: Array.isArray(a.public) ? a.public.map(String) : [],
        role: Object.keys(role).map(function (k) {
          var r = role[k] || {};
          return {
            nama: Array.isArray(r.nama) ? r.nama.map(String) : [],
            fitur: Array.isArray(r.fitur) ? r.fitur.map(String) : []
          };
        })
      };
    } catch (err) {
      console.error("[auditlaporan.js] AKSES_JSON tidak valid -> akses ditutup:", err.message);
      return { pub: [], role: [] };
    }
  }
  var AKSES = bacaAkses();
  // Cadangan bila #info_kasir tidak ada: elemen daun berpola "NAMA (JABATAN)", mis. "SENTOT ARI HANDOKO (STAF IT)"
  var RE_LABEL_USER = /^[A-Z][A-Z.' -]{2,60}\([^()]{2,40}\)$/;
  function namaUser() {
    var kasir = document.getElementById("info_kasir");
    if (kasir) return rapihNama(kasir.textContent).toLowerCase();
    var semua = document.querySelectorAll("label, a, span, div, button");
    for (var i = 0; i < semua.length; i++) {
      if (semua[i].children.length) continue;
      var t = rapihNama(semua[i].textContent);
      if (RE_LABEL_USER.test(t)) return t.toLowerCase();
    }
    return "";
  }
  // true = boleh, false = tidak boleh, null = nama kasir belum terbaca (nama bisa dimuat belakangan)
  function cekAkses(fitur) {
    if (AKSES.pub.indexOf(fitur) !== -1) return true;
    var n = namaUser();
    if (!n) return null;
    for (var i = 0; i < AKSES.role.length; i++) {
      var r = AKSES.role[i];
      if (r.nama.some(function (u) { return n.indexOf(u.toLowerCase()) !== -1; })) {
        return r.fitur.indexOf("*") !== -1 || r.fitur.indexOf(fitur) !== -1;
      }
    }
    return false;
  }

  var OLD_BUTTON_ID = "btn-audit-akun";
  var HOST_ID = "auditakun-hasil";
  var LIST_URL = "/outlets/list_nama_outlet/new";
  var BULAN = ["januari", "februari", "maret", "april", "mei", "juni", "juli",
               "agustus", "september", "oktober", "november", "desember"];
  var FF = "system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif";

  // Konfigurasi per jenis laporan.
  // EBITDA = Laba/Rugi Operasional + Penyusutan + Amortisasi + Beban Bunga yang ada di dalam BEBAN.
  // Pendapatan/Beban Lain-lain dan Pajak Penghasilan ada di bawah Laba Operasional, jadi tidak ikut.
  var EB_DEP = /penyusutan|depresiasi/i;
  var EB_AMO = /amortisasi/i;
  var EB_INT = /^beban bunga/i;

  var LR_GROUPS = [
    { title: "PENJUALAN", key: "Penjualan Bersih", group: "PENJUALAN" },
    { title: "HARGA POKOK PENJUALAN", key: "Harga Pokok Penjualan", group: "HARGA POKOK PENJUALAN", collapsible: true },
    { title: "LABA KOTOR PENJUALAN", key: "Laba Kotor Penjualan" },
    { title: "BEBAN", key: "Total Beban", group: "BEBAN" },
    { title: "LABA/RUGI OPERASIONAL", key: "Laba/Rugi Operasional" },
    { title: "EBITDA", key: "_ebitda", ebitda: true, collapsible: true,
      calc: function (valueOf, i, eb) { var p = eb(i); return p ? p.ebitda : undefined; } },
    { title: "LABA/RUGI BERSIH SEBELUM PAJAK", key: "Laba/Rugi Bersih Sebelum Pajak" },
    { title: "LABA/RUGI BERSIH SETELAH PAJAK", key: "Laba/Rugi Bersih Setelah Pajak" }
  ];

  var NR_GROUPS = [
    { title: "TOTAL HARTA", key: "Total Harta", group: "HARTA", collapsible: true },
    { title: "HARTA LANCAR", key: "Total Harta Lancar", group: "Harta Lancar", collapsible: true },
    { title: "HARTA TETAP", key: "Total Harta Tetap", group: "Harta Tetap", collapsible: true },
    { title: "HARTA LAINNYA", key: "Total Harta Lainnya", group: "Harta Lainnya", collapsible: true },
    { title: "TOTAL KEWAJIBAN", key: "Total Kewajiban", group: "Kewajiban", collapsible: true },
    { title: "TOTAL MODAL", key: "Total Modal", group: "Modal", collapsible: true },
    { title: "TOTAL KEWAJIBAN DAN MODAL", key: "Total Kewajiban dan Modal", group: "KEWAJIBAN DAN MODAL", collapsible: true },
    { title: "SELISIH (HARTA - KEWAJIBAN DAN MODAL)", key: "_selisih", collapsible: true,
      calc: function (valueOf, i) {
        var h = valueOf(i, "Total Harta"), k = valueOf(i, "Total Kewajiban dan Modal");
        if (h === undefined || k === undefined) return undefined;
        return Math.round((h - k) * 100) / 100;
      } }
  ];

  var LR = {
    url: "/laporans/laporan_laba_rugi/new",
    marker: /PENJUALAN/i,
    title: "Audit Akun",
    tipe: [
      { value: 1, label: "Akumulasi" },
      { value: 2, label: "Month to Month" },
      { value: 3, label: "Year to Year" }
    ],
    tipeDefault: 2,
    groups: LR_GROUPS,
    addEbitda: true,
    sub: function (n) { return n + " outlet · nilai dalam Rupiah"; }
  };

  var NR = {
    url: "/laporans/neraca/new",
    marker: /\bHARTA\b/,
    title: "Audit Neraca",
    tipe: [
      { value: 1, label: "Standard" },
      { value: 2, label: "Month to Month" }
    ],
    tipeDefault: 2,
    addTotal: true,
    groups: NR_GROUPS,
    sub: function (n) { return n + " outlet · posisi akhir periode · nilai dalam Rupiah"; }
  };

  function pageCfg() {
    return /\/neraca\//i.test(location.pathname) ? NR : LR;
  }

  // Panel Pencarian di halaman; panel Audit ditampilkan tepat di bawahnya.
  function findSearchPanel() {
    var head = Array.prototype.find.call(document.querySelectorAll("div, span, td, th, h1, h2, h3, h4, h5"), function (el) {
      return el.childElementCount === 0 && el.textContent.trim() === "Pencarian";
    });
    if (!head) return null;
    return head.closest(".panel, .box, .card") || head.parentElement.parentElement;
  }

  function resultHost() {
    var host = document.getElementById(HOST_ID);
    if (host) return host;
    host = document.createElement("div");
    host.id = HOST_ID;
    host.style.cssText = "margin:12px 0;background:#fff;border:1px solid #dde4ea;border-radius:8px;display:flex;flex-direction:column;font-family:system-ui,sans-serif;";
    var panel = findSearchPanel();
    if (panel && panel.parentNode) panel.parentNode.insertBefore(host, panel.nextSibling);
    else document.body.appendChild(host);
    return host;
  }

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  // Ambil periode dari teks halaman, misalnya "1-November-2026 s/d 30-November-2026".
  function getPeriod() {
    var now = new Date();
    var fallback = { y: now.getFullYear(), m: now.getMonth() + 1 };
    var txt = document.body.innerText || "";
    var m = txt.match(/(\d{1,2})-([A-Za-z]+)-(\d{4})\s+s\/d\s+(\d{1,2})-([A-Za-z]+)-(\d{4})/);
    if (!m) return { dari: fallback, sampai: fallback };
    function mon(name) { return BULAN.indexOf(name.toLowerCase()) + 1; }
    return {
      dari: { y: +m[3], m: mon(m[2]) || fallback.m },
      sampai: { y: +m[6], m: mon(m[5]) || fallback.m }
    };
  }

  function loadOutlets() {
    return fetch(LIST_URL, { credentials: "same-origin" })
      .then(function (r) { return r.text(); })
      .then(function (html) {
        var doc = new DOMParser().parseFromString(html, "text/html");
        var rows = doc.querySelectorAll("tr[data-idoutlet][data-nama]");
        return Array.prototype.map.call(rows, function (row) {
          return { id: row.getAttribute("data-idoutlet"), nama: row.getAttribute("data-nama") };
        });
      });
  }

  // Combobox multi-pilih: chip outlet terpilih + kotak cari + daftar saran.
  function buildCombobox(state, onChange) {
    var wrap = document.createElement("div");
    wrap.style.cssText = "position:relative;flex:1;min-width:0;";

    var box = document.createElement("div");
    box.style.cssText = "display:flex;flex-wrap:nowrap;overflow-x:auto;overflow-y:hidden;gap:4px;align-items:center;min-height:26px;" +
      "padding:2px 5px;box-sizing:border-box;border:1px solid #c0c0c0;border-radius:4px;background:#fff;cursor:text;" +
      "font-family:" + FF + ";font-size:13px;";

    var input = document.createElement("input");
    input.type = "text";
    input.placeholder = "Ketik atau pilih outlet…";
    input.autocomplete = "off";
    input.style.cssText = "flex:1;min-width:140px;border:0;outline:0;background:transparent;font-family:inherit;font-size:13px;line-height:19.5px;padding:0 2px;";
    box.appendChild(input);

    var list = document.createElement("div");
    list.style.cssText = "display:none;position:absolute;left:0;right:0;top:100%;margin-top:2px;" +
      "max-height:240px;overflow-y:auto;background:#fff;border:1px solid #ccc;border-radius:4px;" +
      "box-shadow:0 6px 16px rgba(0,0,0,.15);z-index:5;";

    var active = -1;
    var shown = [];

    function isSelected(o) {
      return state.selected.some(function (s) { return s.id === o.id; });
    }

    var CHIP_LIMIT = 3;

    function makeChip(text, onRemove) {
      var chip = document.createElement("span");
      chip.className = "chip";
      chip.style.cssText = "display:inline-flex;align-items:center;gap:4px;background:#e8f4fd;color:#1d5f8a;" +
        "border-radius:3px;padding:2px 4px 2px 8px;font-size:12px;font-weight:600;flex:0 0 auto;white-space:nowrap;";
      var label = document.createElement("span");
      label.textContent = text;
      chip.appendChild(label);
      var x = document.createElement("button");
      x.type = "button";
      x.textContent = "×";
      x.style.cssText = "border:0;background:none;color:#1d5f8a;cursor:pointer;font-size:14px;line-height:1;padding:0 2px;";
      x.addEventListener("mousedown", function (e) { e.preventDefault(); onRemove(); });
      chip.appendChild(x);
      return chip;
    }

    function renderChips() {
      Array.prototype.slice.call(box.querySelectorAll(".chip")).forEach(function (c) { c.remove(); });
      var n = state.selected.length;
      if (n > CHIP_LIMIT) {
        box.insertBefore(makeChip(n + " outlet dipilih", function () {
          state.selected = [];
          renderChips(); render(input.value); onChange(state.selected);
        }), input);
        return;
      }
      state.selected.forEach(function (o) {
        box.insertBefore(makeChip(o.nama, function () { toggle(o); }), input);
      });
    }

    function open() { list.style.display = "block"; }
    function close() { list.style.display = "none"; active = -1; }

    function highlight() {
      Array.prototype.forEach.call(list.children, function (el, i) {
        el.style.background = (i > 0 && i - 1 === active) ? "#d9ecf9" : (i === 0 ? "#f7fbfe" : "");
      });
      var el = list.children[active + 1];
      if (active >= 0 && el && el.scrollIntoView) el.scrollIntoView({ block: "nearest" });
    }

    function toggle(o) {
      if (isSelected(o)) {
        state.selected = state.selected.filter(function (s) { return s.id !== o.id; });
      } else {
        state.selected.push(o);
      }
      input.value = "";
      renderChips();
      render("");
      onChange(state.selected);
    }

    function render(keyword) {
      var k = (keyword || "").toLowerCase();
      shown = state.outlets.filter(function (o) { return o.nama.toLowerCase().indexOf(k) !== -1; });
      list.innerHTML = "";
      if (!shown.length) {
        list.innerHTML = "<div style='padding:8px;color:#888;font-size:13px;'>Outlet tidak ditemukan</div>";
        return;
      }
      var allSelected = shown.every(isSelected);
      var all = document.createElement("div");
      all.textContent = (allSelected ? "☑  " : "☐  ") + "Pilih semua (" + shown.length + ")";
      all.style.cssText = "padding:7px 10px;font-size:13px;cursor:pointer;font-weight:700;color:#369bd7;" +
        "border-bottom:1px solid #e5ebf0;background:#f7fbfe;";
      all.addEventListener("mousedown", function (e) {
        e.preventDefault();
        if (allSelected) {
          state.selected = state.selected.filter(function (s) {
            return !shown.some(function (o) { return o.id === s.id; });
          });
        } else {
          shown.forEach(function (o) { if (!isSelected(o)) state.selected.push(o); });
        }
        input.value = "";
        renderChips(); render(""); onChange(state.selected);
      });
      list.appendChild(all);

      shown.forEach(function (o, i) {
        var item = document.createElement("div");
        var sel = isSelected(o);
        item.textContent = (sel ? "☑  " : "☐  ") + o.nama;
        item.style.cssText = "padding:6px 10px;font-size:13px;cursor:pointer;" + (sel ? "font-weight:700;color:#1d5f8a;" : "");
        item.addEventListener("mousedown", function (e) { e.preventDefault(); toggle(o); });
        item.addEventListener("mouseenter", function () { active = i; highlight(); });
        list.appendChild(item);
      });
      highlight();
    }

    box.addEventListener("mousedown", function (e) {
      if (e.target !== input) { e.preventDefault(); input.focus(); }
    });
    input.addEventListener("focus", function () { render(input.value); open(); });
    input.addEventListener("input", function () { render(input.value); open(); active = -1; highlight(); });
    input.addEventListener("blur", close);
    // klik/seret scrollbar daftar tidak boleh membuat kotak kehilangan fokus (daftar langsung tertutup)
    list.addEventListener("mousedown", function (e) { e.preventDefault(); });
    input.addEventListener("keydown", function (e) {
      if (list.style.display !== "block" && e.key !== "Enter") { render(input.value); open(); }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        active = Math.min(active + 1, shown.length - 1);
        highlight();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        active = Math.max(active - 1, 0);
        highlight();
      } else if (e.key === "Enter") {
        if (active >= 0 && shown[active]) { e.preventDefault(); toggle(shown[active]); }
      } else if (e.key === "Backspace" && !input.value && state.selected.length) {
        toggle(state.selected[state.selected.length - 1]);
      }
    });

    wrap.appendChild(box);
    wrap.appendChild(list);
    return {
      el: wrap,
      input: input,
      render: function () { renderChips(); render(input.value); }
    };
  }

  // Baca tabel laporan menjadi daftar baris. marker = penanda tabel yang dicari.
  function buildRowsArray(html, marker) {
    marker = marker || /PENJUALAN/i;
    var doc = new DOMParser().parseFromString(html, "text/html");
    var table = null;
    Array.prototype.some.call(doc.querySelectorAll("table"), function (t) {
      if (marker.test(t.textContent)) { table = t; return true; }
      return false;
    });
    if (!table) return null;

    var rows = [];
    var headers = null;
    Array.prototype.forEach.call(table.querySelectorAll("tr"), function (tr) {
      var cells = Array.prototype.map.call(tr.querySelectorAll("td,th"), function (c) {
        return c.textContent.replace(/\s+/g, " ").trim();
      });
      var filled = cells.filter(Boolean);
      if (!filled.length) return;

      var unique = filled.filter(function (v, i, a) { return a.indexOf(v) === i; });
      if (unique.length === 1 && cells[0] === unique[0]) {
        rows.push({ type: "section", label: unique[0] });
        return;
      }
      // Baris judul kolom (Jan, Feb, ..., Total): sel pertama kosong, sisanya teks tanpa angka.
      var rest = cells.slice(1);
      if ((!cells[0] || /^nama akun$/i.test(cells[0])) && !headers && rest.length > 1 && rest.some(Boolean) &&
          rest.every(function (c) { return c === "" || !/\d/.test(c); })) {
        headers = rest.slice();
        return;
      }
      rows.push({
        type: "line",
        label: cells[0] || "Subtotal",
        value: filled[filled.length - 1],
        values: rest,
        subtotal: !cells[0]
      });
    });
    rows.headers = headers;
    return rows;
  }

  // Baris Selisih (Total Harta - Total Kewajiban dan Modal) per kolom bulan dan kolom Total.
  function selisihRow(rows, headers, extra) {
    var harta = rows.filter(function (r) { return r.type === "line" && /^total harta$/i.test(r.label); })[0];
    var kk = rows.filter(function (r) { return r.type === "line" && /^total kewajiban dan modal$/i.test(r.label); })[0];
    if (!harta || !kk) return "";
    function diff(a, b) {
      var x = parseNum(a), y = parseNum(b);
      if (x === null || y === null) return "-";
      return fmtNum(Math.round((x - y) * 100) / 100);
    }
    var cells;
    if (headers && headers.length) {
      cells = headers.map(function (h, i) {
        return "<td class='num'>" + esc(diff((harta.values || [])[i] || "", (kk.values || [])[i] || "")) + "</td>";
      }).join("");
      if (extra) cells += "<td class='num tot'>" + esc(diff(harta.value, kk.value)) + "</td>";
    } else {
      cells = "<td class='num'>" + esc(diff(harta.value, kk.value)) + "</td>";
    }
    return "<tr class='key'><td>Selisih (Harta − Kewajiban dan Modal)</td>" + cells + "</tr>";
  }

  // Baris EBITDA di tab outlet (Laba Operasional + Penyusutan + Amortisasi + Beban Bunga dalam BEBAN), per kolom.
  function ebitdaRow(rows, headers, extra) {
    var op = rows.filter(function (r) { return r.type === "line" && !r.subtotal && /^laba\/rugi operasional$/i.test(r.label); })[0];
    if (!op) return "";
    var inBeban = false, add = [];
    rows.forEach(function (r) {
      if (r.type === "section") {
        if (/^BEBAN$/i.test(r.label)) inBeban = true;
        else if (/^(PENJUALAN|HARGA POKOK PENJUALAN|PENDAPATAN \(BEBAN\) LAIN-LAIN)$/i.test(r.label)) inBeban = false;
        return;
      }
      if (inBeban && !r.subtotal && (EB_DEP.test(r.label) || EB_AMO.test(r.label) || EB_INT.test(r.label))) add.push(r);
    });
    function calc(pick) {
      var o = parseNum(pick(op));
      if (o === null) return "-";
      var t = o;
      add.forEach(function (r) { var v = parseNum(pick(r)); if (v !== null) t += v; });
      return fmtNum(Math.round(t * 100) / 100);
    }
    var cells;
    if (headers && headers.length) {
      cells = headers.map(function (h, i) {
        var v = calc(function (r) { return (r.values || [])[i] || ""; });
        return "<td class='num" + (/^\(/.test(v) ? " neg" : "") + "'>" + esc(v) + "</td>";
      }).join("");
      if (extra) { var tv = calc(function (r) { return r.value; }); cells += "<td class='num tot" + (/^\(/.test(tv) ? " neg" : "") + "'>" + esc(tv) + "</td>"; }
    } else {
      var v1 = calc(function (r) { return r.value; });
      cells = "<td class='num" + (/^\(/.test(v1) ? " neg" : "") + "'>" + esc(v1) + "</td>";
    }
    return "<tr class='key'><td>EBITDA</td>" + cells + "</tr>";
  }

  function buildTable(html, marker, addTotal, addEbitda) {
    var rows = buildRowsArray(html, marker);
    if (rows === null) return null;

    var headers = rows.headers;
    var hasCols = !!(headers && headers.length);
    var cols = hasCols ? headers.length : 1;
    var extra = hasCols && !!addTotal;

    var out = "";
    if (hasCols) {
      out += "<thead><tr><th class='lbl'>Keterangan</th>" +
        headers.map(function (h) { return "<th class='num'>" + esc(h) + "</th>"; }).join("") +
        (extra ? "<th class='num'>Total</th>" : "") +
        "</tr></thead>";
    }
    out += "<tbody>";
    rows.forEach(function (r) {
      if (r.type === "section") {
        out += "<tr><td colspan='" + (cols + 1 + (extra ? 1 : 0)) + "' class='sec'>" + esc(r.label) + "</td></tr>";
        return;
      }
      var key = /bersih|laba|rugi|total/i.test(r.label);
      var cls = r.subtotal ? "sub" : (key ? "key" : "");
      var cellsHtml;
      if (hasCols) {
        cellsHtml = headers.map(function (h, i) {
          var v = (r.values && r.values[i]) || "";
          return "<td class='num" + (/^[(-]/.test(v) ? " neg" : "") + "'>" + esc(v) + "</td>";
        }).join("");
        if (extra) {
          cellsHtml += "<td class='num tot" + (/^[(-]/.test(r.value) ? " neg" : "") + "'>" + esc(r.value) + "</td>";
        }
      } else {
        cellsHtml = "<td class='num" + (/^[(-]/.test(r.value) ? " neg" : "") + "'>" + esc(r.value) + "</td>";
      }
      out += "<tr class='" + cls + "'><td>" + esc(r.label) + "</td>" + cellsHtml + "</tr>";
    });
    if (addTotal) out += selisihRow(rows, headers, extra);
    if (addEbitda) out += ebitdaRow(rows, headers, extra);
    out += "</tbody>";
    return out;
  }

  var TABLE_CSS =
    "table.lr{width:100%;border-collapse:collapse;font-size:13px;color:#2c3e50;font-variant-numeric:tabular-nums;}" +
    "table.lr td{padding:7px 12px;border-bottom:1px solid #eef1f4;}" +
    "table.lr td.num{text-align:right;white-space:nowrap;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;}" +
    "table.lr td.num{color:#1e8449;}" +
    "table.lr td.neg{color:#c0392b;}" +
    "table.lr td.tot{font-weight:700;background:#f7fbfe;border-left:1px solid #dde4ea;}" +
    "table.lr thead th{padding:7px 12px;background:#f7f9fb;color:#4a5a68;font-size:12px;font-weight:700;border-bottom:1px solid #dde4ea;white-space:nowrap;text-align:left;}" +
    "table.lr thead th.num{text-align:right;}" +
    "table.lr td:first-child{white-space:nowrap;}" +
    "table.lr td.sec{background:#f0f6fb;color:#1d5f8a;font-weight:700;letter-spacing:.04em;text-transform:uppercase;font-size:12px;padding:9px 12px;border-bottom:1px solid #d6e6f3;}" +
    "table.lr tr.sub td{border-top:1px solid #c9d3dc;font-weight:600;}" +
    "table.lr tr.key td{background:#e8f4fd;font-weight:700;border-top:2px solid #369bd7;border-bottom:2px solid #369bd7;}" +
    "table.lr tbody tr:hover td{background:#fafcfe;}" +
    "table.lr tr.key:hover td{background:#e8f4fd;}" +
    ".atabbar{display:flex;flex-wrap:nowrap;gap:6px;overflow-x:auto;overflow-y:hidden;padding:10px 12px;background:#fff;border-bottom:1px solid #e3eaf1;-webkit-overflow-scrolling:touch;scrollbar-width:thin;scrollbar-color:#9fb4c4 transparent;}" +
    ".atab{flex:0 0 auto;display:inline-flex;align-items:center;height:32px;border-radius:16px;background:#f0f4f8;border:1px solid #e0e7ee;transition:background .15s,border-color .15s;}" +
    ".atab:hover{background:#e6eef5;}" +
    ".atab.on{background:#3fa0d9;border-color:#3fa0d9;}" +
    ".atab-label{display:inline-flex;align-items:center;height:100%;max-width:200px;padding:0 6px 0 12px;border:0;background:none;font:600 13px/1 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#3d4f5e;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}" +
    ".atab-label i{margin-right:6px;font-size:12px;}" +
    ".atab.on .atab-label{color:#fff;}" +
    ".atab-x{width:22px;height:22px;margin:0 5px 0 0;padding:0;border:0;border-radius:50%;background:transparent;color:#8a98a6;font-size:16px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;}" +
    ".atab-x:hover{background:rgba(192,57,43,.12);color:#c0392b;}" +
    ".atab.on .atab-x{color:rgba(255,255,255,.85);}" +
    ".atab.on .atab-x:hover{background:rgba(255,255,255,.25);color:#fff;}" +
    "@media (max-width:640px){.atabbar{padding:8px 10px;gap:5px;}.atab{height:30px;}.atab-label{max-width:140px;font-size:12px;}.atab-label i{display:none;}}";

  function renderResult(result, cfg) {
    if (result.error) {
      return "<div style='padding:16px;color:#c0392b;font-size:13px;'>Gagal memuat laporan untuk " +
        esc(result.nama) + ".</div>";
    }
    var rows = buildTable(result.html, cfg.marker, cfg.addTotal, cfg.addEbitda);
    if (rows === null) {
      return "<div style='padding:16px;color:#666;font-size:13px;'>Tabel laporan tidak ditemukan.</div>";
    }
    return "<div style='padding:12px 14px 4px;font-size:15px;font-weight:700;color:#1d3b53;'>" + esc(result.nama) + "</div>" +
      "<div style='padding:0 14px 10px;font-size:12px;color:#7f8c99;'>" + esc(result.periode) + "</div>" +
      "<div style='padding:0 6px 12px;overflow-x:auto;'><table class='lr'>" + rows + "</table></div>";
  }

  // Ambil laporan untuk satu outlet (form POST yang sama dengan "Filter dan Lihat").
  function fetchOne(outlet, periode, token, cfg) {
    var fd = new FormData();
    fd.append("utf8", "✓");
    fd.append("authenticity_token", token);
    fd.append("laporan[jenis_rekap]", String(periode.jenis || cfg.tipeDefault));
    fd.append("laporan[idoutlet_own]", outlet.id);
    fd.append("outlet[nama]", outlet.nama);
    fd.append("laporan_dari[year]", String(periode.dari.y));
    fd.append("laporan_dari[month]", String(periode.dari.m));
    fd.append("laporan_sampai[year]", String(periode.sampai.y));
    fd.append("laporan_sampai[month]", String(periode.sampai.m));
    return fetch(cfg.url, { method: "POST", body: fd, credentials: "same-origin" })
      .then(function (r) { return r.text(); })
      .then(function (html) {
        return { nama: outlet.nama, html: html, periode: periodeText(periode) };
      })
      .catch(function () {
        return { nama: outlet.nama, error: true };
      });
  }

  function periodeText(p) {
    var nama = ["", "Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli",
                "Agustus", "September", "Oktober", "November", "Desember"];
    return "Periode " + nama[p.dari.m] + " " + p.dari.y + " s/d " + nama[p.sampai.m] + " " + p.sampai.y;
  }

  // Angka dari teks laporan: "Rp 1,234.00", "(Rp 1,234.00)", atau "-Rp 1,234.00".
  function parseNum(s) {
    var n = parseFloat(String(s).replace(/[^0-9.\-]/g, ""));
    if (isNaN(n)) return null;
    return /\(/.test(s) ? -Math.abs(n) : n;
  }

  function fmtNum(n) {
    var txt = "Rp " + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return n < 0 ? "(" + txt + ")" : txt;
  }

  // Baris bernilai dari laporan laba rugi, dengan grup bagian.
  // Selisih tidak nol ditampilkan dengan tanda minus di depan ("-Rp 1,234.00"); nol tanpa tanda ("Rp 0.00").
  function fmtSel(n) {
    if (Math.abs(n) <= 0.005) return fmtNum(0);
    return "-Rp " + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function parseRows(html) {
    var rows = buildRowsArray(html, LR.marker) || [];
    var MAJOR = /^(PENJUALAN|HARGA POKOK PENJUALAN|BEBAN|PENDAPATAN \(BEBAN\) LAIN-LAIN)$/i;
    var group = null;
    var out = [];
    rows.forEach(function (r) {
      if (r.type === "section") {
        if (MAJOR.test(r.label)) group = r.label.toUpperCase();
        return;
      }
      if (r.subtotal || !r.label || r.label === "Subtotal") return;
      var v = parseNum(r.value);
      if (v === null) return;
      out.push({ label: r.label, value: v, group: group });
    });
    return out;
  }

  // Baris bernilai dari neraca: bagian HARTA atau KEWAJIBAN dan MODAL, lalu sub-bagiannya.
  function parseNeracaRows(html) {
    var rows = buildRowsArray(html, NR.marker) || [];
    var major = null, group = null;
    var out = [];
    rows.forEach(function (r) {
      if (r.type === "section") {
        if (/^HARTA$/i.test(r.label)) { major = "HARTA"; group = null; }
        else if (/^KEWAJIBAN/i.test(r.label)) { major = "KEWAJIBAN DAN MODAL"; group = null; }
        else group = r.label;
        return;
      }
      if (r.subtotal || !r.label || r.label === "Subtotal") return;
      var v = parseNum(r.value);
      if (v === null) return;
      out.push({ label: r.label, value: v, group: group, major: major });
    });
    return out;
  }

  // ---- Grafik Supply-Demand (zona ala analisis teknikal saham) ----
  // Zona Supply = area di sekitar puncak (pivot high) tempat nilai sebelumnya berbalik turun.
  // Zona Demand = area di sekitar lembah (pivot low) tempat nilai sebelumnya berbalik naik.
  function sdChart(labels, vals) {
    var n = vals.length;
    if (n < 4) return { html: "<div style='padding:14px 16px;color:#7f8c99;font-size:13px;'>Perlu minimal 4 bulan data. Pilih Tipe Rekap Month to Month dan rentang Dari Bulan - Sampai Bulan yang lebih panjang.</div>", status: "" };
    var hi = [], lo = [];
    for (var i = 1; i < n - 1; i++) {
      if (vals[i] > vals[i - 1] && vals[i] > vals[i + 1]) hi.push(vals[i]);
      if (vals[i] < vals[i - 1] && vals[i] < vals[i + 1]) lo.push(vals[i]);
    }
    var mx = Math.max.apply(null, vals), mn = Math.min.apply(null, vals), rg = (mx - mn) || Math.abs(mx) || 1;
    function med(a) { var b = a.slice().sort(function (x, y) { return x - y; }), m = Math.floor(b.length / 2); return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; }
    var sup, dem;
    if (hi.length >= 2) sup = [med(hi), Math.max.apply(null, hi)];
    else if (hi.length === 1) sup = [hi[0] - rg * 0.03, hi[0] + rg * 0.03];
    else sup = [mx - rg * 0.2, mx];
    if (lo.length >= 2) dem = [Math.min.apply(null, lo), med(lo)];
    else if (lo.length === 1) dem = [lo[0] - rg * 0.03, lo[0] + rg * 0.03];
    else dem = [mn, mn + rg * 0.2];
    var last = vals[n - 1];
    var status = last > sup[1] ? "Posisi terakhir berada di atas zona Supply (menembus puncak sebelumnya)" :
      last >= sup[0] ? "Posisi terakhir berada di zona Supply (area puncak historis)" :
      last < dem[0] ? "Posisi terakhir berada di bawah zona Demand (menembus lembah sebelumnya)" :
      last <= dem[1] ? "Posisi terakhir berada di zona Demand (area lembah historis)" : "Posisi terakhir berada di antara zona Demand dan Supply";
    var W = 760, H = 270, L = 74, R = 16, T = 14, B = 30;
    var lo2 = Math.min(mn, dem[0]), hi2 = Math.max(mx, sup[1]), pad = (hi2 - lo2) * 0.08 || 1;
    var y0 = lo2 - pad, y1 = hi2 + pad;
    function X(i) { return L + (W - L - R) * i / (n - 1); }
    function Y(v) { return T + (H - T - B) * (1 - (v - y0) / (y1 - y0)); }
    function axis(v) { return (v / 1e9).toLocaleString("en-US", { maximumFractionDigits: 1 }) + " M"; }
    var g = "";
    for (var k = 0; k <= 4; k++) {
      var v = y0 + (y1 - y0) * k / 4, yy = Y(v);
      g += "<line x1='" + L + "' x2='" + (W - R) + "' y1='" + yy + "' y2='" + yy + "' stroke='#eef1f4'/>" +
        "<text x='" + (L - 6) + "' y='" + (yy + 4) + "' text-anchor='end' font-size='10' fill='#7f8c99'>" + axis(v) + "</text>";
    }
    g += "<rect x='" + L + "' y='" + Y(sup[1]) + "' width='" + (W - L - R) + "' height='" + Math.max(2, Y(sup[0]) - Y(sup[1])) + "' fill='rgba(229,57,53,.16)'/>" +
      "<rect x='" + L + "' y='" + Y(dem[1]) + "' width='" + (W - L - R) + "' height='" + Math.max(2, Y(dem[0]) - Y(dem[1])) + "' fill='rgba(46,158,91,.18)'/>";
    g += "<text x='" + (W - R - 4) + "' y='" + (Y(sup[1]) + 11) + "' text-anchor='end' font-size='10' font-weight='700' fill='#c0392b'>SUPPLY</text>" +
      "<text x='" + (W - R - 4) + "' y='" + (Y(dem[0]) - 4) + "' text-anchor='end' font-size='10' font-weight='700' fill='#1e8449'>DEMAND</text>";
    var pts = vals.map(function (v, i) { return X(i) + "," + Y(v); }).join(" ");
    g += "<polyline points='" + pts + "' fill='none' stroke='#1d5f8a' stroke-width='2'/>";
    vals.forEach(function (v, i) {
      g += "<circle cx='" + X(i) + "' cy='" + Y(v) + "' r='" + (i === n - 1 ? 4.5 : 3) + "' fill='" + (i === n - 1 ? "#1d5f8a" : "#fff") + "' stroke='#1d5f8a' stroke-width='1.5'><title>" +
        esc(labels[i] + ": " + fmtNum(v)) + "</title></circle>" +
        "<text x='" + X(i) + "' y='" + (H - 10) + "' text-anchor='middle' font-size='10' fill='#7f8c99'>" + esc(labels[i]) + "</text>";
    });
    var html = "<svg viewBox='0 0 " + W + " " + H + "' width='100%' style='max-width:" + W + "px;display:block;margin:0 auto;'>" + g + "</svg>" +
      "<div style='padding:6px 16px 0;font-size:12px;color:#4a5a68;'><b>" + esc(status) + "</b><br>" +
      "Zona Supply: " + esc(fmtNum(sup[0])) + " – " + esc(fmtNum(sup[1])) + " · Zona Demand: " + esc(fmtNum(dem[0])) + " – " + esc(fmtNum(dem[1])) + "</div>";
    return { html: html, status: status };
  }

  function renderBeranda(results, cfg) {
    var parse = cfg === NR ? parseNeracaRows : parseRows;
    var parsed = results.map(function (r) { return r.error ? [] : parse(r.html); });

    function valueOf(i, label) {
      var f = parsed[i].filter(function (x) { return x.label.toLowerCase() === label.toLowerCase(); })[0];
      return f ? f.value : undefined;
    }
    // Komponen EBITDA per outlet (hanya laporan laba rugi).
    function ebParts(i) {
      if (cfg === NR) return null;
      var op = valueOf(i, "Laba/Rugi Operasional");
      if (op === undefined) return null;
      var dep = 0, amo = 0, bunga = 0;
      parsed[i].forEach(function (x) {
        if (x.group !== "BEBAN") return;
        if (EB_DEP.test(x.label)) dep += x.value;
        else if (EB_AMO.test(x.label)) amo += x.value;
        else if (EB_INT.test(x.label)) bunga += x.value;
      });
      return { op: op, dep: dep, amo: amo, bunga: bunga, ebitda: Math.round((op + dep + amo + bunga) * 100) / 100, jual: valueOf(i, "Penjualan Bersih") };
    }
    function valueOfG(i, g) {
      return g.calc ? g.calc(valueOf, i, ebParts) : valueOf(i, g.key);
    }
    function matchG(x, g) {
      return x.group === g.group || x.major === g.group;
    }

    var GROUPS = cfg.groups;

    var maxAbs = 0;
    GROUPS.forEach(function (g) {
      results.forEach(function (r, i) {
        var v = valueOfG(i, g);
        if (v !== undefined) maxAbs = Math.max(maxAbs, Math.abs(v));
      });
    });
    if (!maxAbs) maxAbs = 1;

    function bar(name, v, isSel) {
      if (v === undefined) return "<div class='brow'><div class='bname'>" + esc(name) + "</div><div class='btrack'></div><div class='bval'>-</div></div>";
      var w = Math.max(1, Math.round(Math.abs(v) / maxAbs * 100));
      var red = isSel ? Math.abs(v) > 0.005 : v < 0;
      return "<div class='brow'><div class='bname'>" + esc(name) + "</div>" +
        "<div class='btrack'><div class='bfill' style='width:" + w + "%;background:" + (red ? "#e53935" : "#2e9e5b") + ";'></div></div>" +
        "<div class='bval" + (red ? " neg" : "") + "'>" + esc(isSel ? fmtSel(v) : fmtNum(v)) + "</div></div>";
    }

    function ebitdaDetail() {
      var P = results.map(function (r, i) { return ebParts(i); });
      var T = { op: 0, dep: 0, amo: 0, bunga: 0, ebitda: 0, jual: 0 };
      P.forEach(function (p) { if (!p) return; T.op += p.op; T.dep += p.dep; T.amo += p.amo; T.bunga += p.bunga; T.ebitda += p.ebitda; T.jual += p.jual || 0; });
      function mg(e, j) { return j > 0.005 ? (e / j * 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "%" : "-"; }
      function line(label, pick, bold, fmt) {
        var cells = P.map(function (p) { return "<td class='n'>" + (p ? esc(fmt ? fmt(p) : fmtNum(pick(p))) : "-") + "</td>"; }).join("");
        cells += "<td class='n'>" + esc(fmt ? fmt(T) : fmtNum(pick(T))) + "</td>";
        return "<tr" + (bold ? " style='font-weight:700;'" : "") + "><td>" + esc(label) + "</td>" + cells + "</tr>";
      }
      var head = "<tr><td>Komponen</td>" + results.map(function (r) { return "<td class='n'>" + esc(r.nama) + "</td>"; }).join("") + "<td class='n'>Total</td></tr>";
      var body = line("Laba/Rugi Operasional", function (p) { return p.op; }) +
        line("+ Penyusutan", function (p) { return p.dep; }) +
        line("+ Amortisasi", function (p) { return p.amo; }) +
        line("+ Beban Bunga (dalam Beban)", function (p) { return p.bunga; }) +
        line("EBITDA", function (p) { return p.ebitda; }, true) +
        line("Margin EBITDA (dari Penjualan Bersih)", null, false, function (p) { return mg(p.ebitda, p.jual || 0); });
      return "<details class='bdetails'><summary>Rincian EBITDA</summary>" +
        "<div class='bscroll'><table class='bdet'>" + head + body + "</table></div>" +
        "<div class='ebnote'>EBITDA = Laba/Rugi Operasional + Penyusutan + Amortisasi + Beban Bunga yang tercatat di dalam Beban. Pendapatan/Beban Lain-lain dan Pajak Penghasilan tidak ikut karena berada di bawah Laba Operasional.</div></details>";
    }

    function detail(g) {
      if (g.ebitda) return ebitdaDetail();
      if (!g.group) return "";
      var labels = [];
      parsed.forEach(function (p) {
        p.forEach(function (x) {
          if (matchG(x, g) && labels.indexOf(x.label) === -1) labels.push(x.label);
        });
      });
      if (!labels.length) return "";
      var head = "<tr><td>Baris</td>" + results.map(function (r) { return "<td class='n'>" + esc(r.nama) + "</td>"; }).join("") + "</tr>";
      var body = labels.map(function (lab) {
        return "<tr><td>" + esc(lab) + "</td>" + results.map(function (r, i) {
          var f = parsed[i].filter(function (x) { return x.label === lab && matchG(x, g); })[0];
          return "<td class='n'>" + (f ? esc(fmtNum(f.value)) : "-") + "</td>";
        }).join("") + "</tr>";
      }).join("");
      return "<details class='bdetails'><summary>Rincian " + esc(g.title) + "</summary>" +
        "<div class='bscroll'><table class='bdet'>" + head + body + "</table></div></details>";
    }

    var cards = GROUPS.map(function (g) {
      var total = 0;
      var rows = results.map(function (r, i) {
        var v = valueOfG(i, g);
        if (v !== undefined) total += v;
        return bar(r.nama, v, g.key === "_selisih");
      }).join("");
      var isSel = g.key === "_selisih";
      var selBad = isSel && Math.abs(total) > 0.005;
      var totalHtml = "<span class='btotal" + ((isSel ? selBad : total < 0) ? " neg" : "") + "'>" + esc(isSel ? fmtSel(total) : fmtNum(total)) + "</span>";
      if (g.collapsible) {
        return "<details class='bcard'><summary class='bhead bsumm'><span>" + esc(g.title) + "</span>" + totalHtml + "</summary>" +
          rows + detail(g) + "</details>";
      }
      return "<div class='bcard" + (selBad ? " bsel" : "") + "'><div class='bhead'><span>" + esc(g.title) + "</span>" + totalHtml + "</div>" +
        rows + detail(g) + "</div>";
    }).join("");

    // Peringatan di Beranda jika ada outlet dengan selisih (Harta - Kewajiban dan Modal) tidak nol.
    var selGroup = GROUPS.filter(function (g) { return g.key === "_selisih"; })[0];
    var warn = "";
    if (selGroup) {
      var bad = results.map(function (r, i) {
        return { nama: r.nama, v: valueOfG(i, selGroup) };
      }).filter(function (x) { return x.v !== undefined && Math.abs(x.v) > 0.005; });
      if (bad.length) {
        warn = "<div class='bwarn'><div class='bwarn-h'>⚠ Selisih ditemukan pada " + bad.length + " outlet</div>" +
          bad.map(function (x) {
            return "<div class='bwarn-r'><span>" + esc(x.nama) + "</span><span>" + esc(fmtNum(x.v)) + "</span></div>";
          }).join("") + "</div>";
      }
    }

    var style =
      "<style>" +
      ".bsel{border-color:#e6a39a;background:#fdf1ef;}.bsel .bhead{color:#c0392b;}.bsel .btotal{color:#c0392b;}" +
      ".bwarn{margin:0 16px 12px;padding:10px 14px;border:1px solid #f1b0a8;background:#fdf1ef;border-radius:8px;color:#8e2a20;font-size:13px;}" +
      ".bwarn-h{font-weight:700;margin-bottom:6px;}" +
      ".bwarn-r{display:flex;justify-content:space-between;gap:12px;padding:3px 0;font-size:12px;}" +
      ".bwarn-r span:last-child{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:nowrap;}" +
      ".bwrap{padding:4px 0 14px;}" +
      ".bsum{padding:14px 16px 6px;font-size:16px;font-weight:700;color:#1d3b53;}" +
      ".bsub{padding:0 16px 12px;font-size:12px;color:#7f8c99;}" +
      ".bcard{border:1px solid #e3eaf1;border-radius:8px;padding:12px 14px;margin:0 16px 12px;background:#fff;}" +
      ".bhead{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin-bottom:8px;font-size:13px;font-weight:700;color:#1d3b53;}" +
      ".btotal{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:14px;color:#1e8449;}" +
      ".btotal.neg{color:#c0392b;}" +
      ".brow{display:grid;grid-template-columns:minmax(120px,220px) minmax(0,1fr) 150px;gap:10px;align-items:center;padding:4px 0;font-size:12px;}" +
      ".bname{color:#4a5a68;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;}" +
      ".btrack{background:#f0f4f8;border-radius:3px;height:10px;overflow:hidden;}" +
      ".bfill{height:100%;border-radius:3px;}" +
      ".bval{text-align:right;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:nowrap;color:#1e8449;}" +
      ".bval.neg{color:#c0392b;}" +
      ".bcard summary{list-style:none;cursor:pointer;}" +
      ".bcard summary::-webkit-details-marker{display:none;}" +
      ".bsumm{justify-content:flex-start;}" +
      ".bsumm .btotal{margin-left:auto;}" +
      ".bsumm::before{content:'▾';margin-right:6px;color:#1d5f8a;}" +
      "details.bcard:not([open]) .bsumm::before{content:'▸';}" +
      ".bdetails{margin-top:8px;font-size:12px;}" +
      ".bdetails summary{cursor:pointer;color:#1d5f8a;font-weight:600;padding:4px 0;}" +
      ".bscroll{overflow:auto;max-height:360px;margin-top:6px;border:1px solid #e3eaf1;border-radius:6px;}" +
      ".bdet tr:first-child td{position:sticky;top:0;z-index:2;background:#eef3f8;font-weight:700;}" +
      ".bdet td:first-child{position:sticky;left:0;z-index:1;background:#fff;}" +
      ".bdet tr:first-child td:first-child{z-index:3;background:#eef3f8;}" +
      ".bdet{border-collapse:collapse;font-size:12px;width:100%;}" +
      ".bdet td{padding:4px 8px;border-bottom:1px solid #eef1f4;white-space:nowrap;color:#2c3e50;}" +
      ".bdet td.n{text-align:right;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;}" +
      ".ebnote{margin-top:8px;font-size:11px;color:#7f8c99;}" +
      "@media (max-width:640px){.brow{grid-template-columns:minmax(0,1fr) minmax(0,1fr);row-gap:4px;}.btrack{grid-column:1 / -1;order:3;}.bval{text-align:right;}}" +
      ".bsubbar{display:flex;gap:6px;padding:10px 16px 0;}" +
      ".bsubtab{border:1px solid #d5e0ea;background:#f0f4f8;color:#3d4f5e;border-radius:14px;padding:5px 14px;font:600 12px system-ui,sans-serif;cursor:pointer;}" +
      ".bsubtab.on{background:#3fa0d9;border-color:#3fa0d9;color:#fff;}" +
      ".lqgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:0 16px 12px;}" +
      ".lqcard{border:1px solid #e3eaf1;border-radius:8px;padding:10px 12px;background:#fff;}" +
      ".lqcard .t{font-size:11px;color:#7f8c99;font-weight:600;}" +
      ".lqcard .v{font:700 18px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;margin-top:4px;}" +
      ".lqcard .d{font-size:11px;color:#7f8c99;margin-top:2px;}" +
      ".lqgood{color:#1e8449;}.lqbad{color:#c0392b;}" +
      ".fdrank{color:#7f8c99;font-weight:700;}" +
      ".lqnote{margin:0 16px 12px;font-size:11px;color:#7f8c99;}" +
      "</style>";

    var main = "<div class='bwrap'><div class='bsum'>Ringkasan</div><div class='bsub'>" + cfg.sub(results.length) + "</div>" + warn + cards + "</div>";
    if (cfg !== NR) return style + main;

    // ---- Tab Liquidity (rasio likuiditas dari Neraca) ----
    function ratio(a, b) { return b > 0.005 ? a / b : null; }
    function fx(r) { return r === null ? "-" : r.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "x"; }
    function cls(r, lim) { return r === null ? "" : (r >= lim ? "lqgood" : "lqbad"); }
    var rowsL = results.map(function (r, i) {
      var hl = valueOf(i, "Total Harta Lancar") || 0;
      var kas = valueOf(i, "Total Kas/Bank") || 0;
      var piu = valueOf(i, "Piutang Dagang") || 0;
      var per = valueOf(i, "Persediaan Barang Dagang") || 0;
      var kw = valueOf(i, "Total Kewajiban") || 0;
      return { nama: r.nama, hl: hl, kas: kas, piu: piu, per: per, kw: kw };
    });
    var T = rowsL.reduce(function (a, x) {
      ["hl", "kas", "piu", "per", "kw"].forEach(function (k) { a[k] += x[k]; });
      return a;
    }, { hl: 0, kas: 0, piu: 0, per: 0, kw: 0 });
    function card(t, v, d, c) {
      return "<div class='lqcard'><div class='t'>" + esc(t) + "</div><div class='v " + (c || "") + "'>" + esc(v) + "</div><div class='d'>" + esc(d) + "</div></div>";
    }
    var cr = ratio(T.hl, T.kw), qr = ratio(T.hl - T.per, T.kw), cs = ratio(T.kas, T.kw);
    var cards2 = "<div class='lqgrid'>" +
      card("Current Ratio", fx(cr), "Harta Lancar / Kewajiban (acuan ≥ 1x)", cls(cr, 1)) +
      card("Quick Ratio", fx(qr), "(Harta Lancar - Persediaan) / Kewajiban", cls(qr, 1)) +
      card("Cash Ratio", fx(cs), "Kas/Bank / Kewajiban", cls(cs, 0.2)) +
      card("Modal Kerja", fmtNum(T.hl - T.kw), "Harta Lancar - Kewajiban", (T.hl - T.kw) >= 0 ? "lqgood" : "lqbad") +
      "</div>";
    function tr(x, bold) {
      var c1 = ratio(x.hl, x.kw), q1 = ratio(x.hl - x.per, x.kw), k1 = ratio(x.kas, x.kw), wc = x.hl - x.kw;
      return "<tr" + (bold ? " style='font-weight:700;'" : "") + "><td>" + esc(x.nama) + "</td>" +
        "<td class='n'>" + esc(fmtNum(x.kas)) + "</td><td class='n'>" + esc(fmtNum(x.piu)) + "</td>" +
        "<td class='n'>" + esc(fmtNum(x.per)) + "</td><td class='n'>" + esc(fmtNum(x.hl)) + "</td>" +
        "<td class='n'>" + esc(fmtNum(x.kw)) + "</td>" +
        "<td class='n " + cls(c1, 1) + "'>" + fx(c1) + "</td><td class='n " + cls(q1, 1) + "'>" + fx(q1) + "</td>" +
        "<td class='n " + cls(k1, 0.2) + "'>" + fx(k1) + "</td>" +
        "<td class='n " + (wc >= 0 ? "lqgood" : "lqbad") + "'>" + esc(fmtNum(wc)) + "</td></tr>";
    }
    var th = ["Outlet", "Kas/Bank", "Piutang Dagang", "Persediaan", "Harta Lancar", "Kewajiban", "Current", "Quick", "Cash", "Modal Kerja"];
    var tbl = "<div class='bscroll' style='margin:0 16px 12px;'><table class='bdet'><tr>" +
      th.map(function (h, k) { return "<td" + (k ? " class='n'" : "") + ">" + esc(h) + "</td>"; }).join("") + "</tr>" +
      tr({ nama: "TOTAL (" + results.length + " outlet)", hl: T.hl, kas: T.kas, piu: T.piu, per: T.per, kw: T.kw }, true) +
      rowsL.map(function (x) { return tr(x, false); }).join("") + "</table></div>";
    var liquidity = "<div class='bwrap'><div class='bsum'>Liquidity</div><div class='bsub'>" + results.length +
      " outlet · rasio likuiditas dari posisi akhir periode</div>" + cards2 + tbl +
      "<div class='lqnote'>Seluruh Kewajiban dianggap jangka pendek karena Neraca ERZAP tidak memisahkan kewajiban lancar. Hijau = memenuhi acuan, merah = di bawah acuan.</div></div>";

    // ---- Tab Fundamental (rasio ala analisis saham, dari Neraca + Laba Rugi) ----
    function pct(r) { return r === null ? "-" : (r * 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "%"; }
    function pctOf(a, b) { return Math.abs(b) > 0.005 ? a / b : null; }
    function lrVal(r, label) {
      if (!r.lr) return undefined;
      var f = parseRows(r.lr).filter(function (x) { return x.label.toLowerCase() === label.toLowerCase(); })[0];
      return f ? f.value : undefined;
    }
    var rowsF = results.map(function (r, i) {
      return {
        nama: r.nama,
        harta: valueOf(i, "Total Harta") || 0,
        kw: valueOf(i, "Total Kewajiban") || 0,
        modal: valueOf(i, "Total Modal") || 0,
        jual: lrVal(r, "Penjualan Bersih"),
        laba: lrVal(r, "Laba/Rugi Bersih Setelah Pajak")
      };
    });
    var hasLR = rowsF.some(function (x) { return x.jual !== undefined && x.laba !== undefined; });
    var TF = rowsF.reduce(function (a, x) {
      a.harta += x.harta; a.kw += x.kw; a.modal += x.modal;
      if (x.jual !== undefined) a.jual += x.jual;
      if (x.laba !== undefined) a.laba += x.laba;
      return a;
    }, { harta: 0, kw: 0, modal: 0, jual: 0, laba: 0 });
    function mets(x) {
      var ok = x.jual !== undefined && x.laba !== undefined;
      return {
        npm: ok ? pctOf(x.laba, x.jual) : null,
        roa: ok ? pctOf(x.laba, x.harta) : null,
        roe: ok && x.modal > 0.005 ? x.laba / x.modal : null,
        der: x.modal > 0.005 ? x.kw / x.modal : null,
        dar: pctOf(x.kw, x.harta),
        ato: ok && x.harta > 0.005 ? x.jual / x.harta : null
      };
    }
    function good(v, lim, below) { return v === null ? "" : ((below ? v <= lim : v >= lim) ? "lqgood" : "lqbad"); }
    var mT = mets({ harta: TF.harta, kw: TF.kw, modal: TF.modal, jual: hasLR ? TF.jual : undefined, laba: hasLR ? TF.laba : undefined });
    var cardsF = "<div class='lqgrid'>" +
      card("ROE", pct(mT.roe), "Laba Bersih / Modal", good(mT.roe, 0, false)) +
      card("ROA", pct(mT.roa), "Laba Bersih / Total Harta", good(mT.roa, 0, false)) +
      card("Net Profit Margin", pct(mT.npm), "Laba Bersih / Penjualan", good(mT.npm, 0, false)) +
      card("DER", fx(mT.der), "Kewajiban / Modal (acuan ≤ 1x)", good(mT.der, 1, true)) +
      card("Debt to Asset", pct(mT.dar), "Kewajiban / Total Harta (acuan ≤ 50%)", good(mT.dar, 0.5, true)) +
      card("Perputaran Aset", fx(mT.ato), "Penjualan / Total Harta", "") +
      "</div>";
    var order = rowsF.map(function (x, k) { return k; });
    var roeOf = function (k) { var v = mets(rowsF[k]).roe; return v === null ? -Infinity : v; };
    order.sort(function (a, b) { return roeOf(b) - roeOf(a); });
    function trF(x, rank, bold) {
      var m = mets(x);
      return "<tr" + (bold ? " style='font-weight:700;'" : "") + "><td class='n fdrank'>" + (rank || "") + "</td><td>" + esc(x.nama) + "</td>" +
        "<td class='n'>" + (x.jual === undefined ? "-" : esc(fmtNum(x.jual))) + "</td>" +
        "<td class='n " + (x.laba === undefined ? "" : (x.laba >= 0 ? "lqgood" : "lqbad")) + "'>" + (x.laba === undefined ? "-" : esc(fmtNum(x.laba))) + "</td>" +
        "<td class='n'>" + esc(fmtNum(x.harta)) + "</td><td class='n'>" + esc(fmtNum(x.modal)) + "</td>" +
        "<td class='n " + good(m.npm, 0, false) + "'>" + pct(m.npm) + "</td>" +
        "<td class='n " + good(m.roa, 0, false) + "'>" + pct(m.roa) + "</td>" +
        "<td class='n " + good(m.roe, 0, false) + "'>" + pct(m.roe) + "</td>" +
        "<td class='n " + good(m.der, 1, true) + "'>" + fx(m.der) + "</td>" +
        "<td class='n " + good(m.dar, 0.5, true) + "'>" + pct(m.dar) + "</td></tr>";
    }
    var thF = ["#", "Outlet", "Penjualan", "Laba Bersih", "Total Harta", "Modal", "NPM", "ROA", "ROE", "DER", "DAR"];
    var tblF = "<div class='bscroll' style='margin:0 16px 12px;'><table class='bdet'><tr>" +
      thF.map(function (h, k) { return "<td" + (k > 1 ? " class='n'" : "") + ">" + esc(h) + "</td>"; }).join("") + "</tr>" +
      trF({ nama: "TOTAL (" + results.length + " outlet)", harta: TF.harta, kw: TF.kw, modal: TF.modal, jual: hasLR ? TF.jual : undefined, laba: hasLR ? TF.laba : undefined }, "", true) +
      order.map(function (k, n) { return trF(rowsF[k], n + 1, false); }).join("") + "</table></div>";
    var fundamental = "<div class='bwrap'><div class='bsum'>Fundamental</div><div class='bsub'>" + results.length +
      " outlet · diurutkan menurut ROE · laba dan penjualan dari Laba Rugi periode yang sama (akumulasi)</div>" +
      (hasLR ? "" : "<div class='bwarn'>Data Laba Rugi tidak berhasil dimuat, rasio berbasis laba tidak ditampilkan.</div>") +
      cardsF + tblF +
      "<div class='lqnote'>NPM = Laba Bersih / Penjualan, ROA = Laba Bersih / Total Harta, ROE = Laba Bersih / Total Modal, DER = Kewajiban / Modal, DAR = Kewajiban / Total Harta. " +
      "Laba bersih adalah Laba/Rugi Bersih Setelah Pajak selama periode yang dipilih (tidak disetahunkan). Rasio dengan modal nol atau negatif ditampilkan \"-\". Rasio harga (PER, PBV) tidak ada karena usaha ini tidak punya harga saham.</div></div>";

    // ---- Tab Supply-Demand ----
    var rowsArr = results.map(function (r) { return r.error ? null : buildRowsArray(r.html, NR.marker); });
    function monthly(label) {
      var heads = null, sum = null;
      rowsArr.forEach(function (ra) {
        if (!ra || !ra.headers) return;
        if (!heads) heads = ra.headers;
        var row = ra.filter(function (x) { return x.type === "line" && !x.subtotal && x.label.toLowerCase() === label.toLowerCase(); })[0];
        if (!row) return;
        if (!sum) sum = heads.map(function () { return 0; });
        heads.forEach(function (h, k) { var v = parseNum(row.values[k] || ""); if (v !== null) sum[k] += v; });
      });
      return heads && sum ? { labels: heads, vals: sum } : null;
    }
    var SD = [
      { name: "Harta Lancar", get: function () { return monthly("Total Harta Lancar"); } },
      { name: "Kas/Bank", get: function () { return monthly("Total Kas/Bank"); } },
      { name: "Persediaan", get: function () { return monthly("Persediaan Barang Dagang"); } },
      { name: "Kewajiban", get: function () { return monthly("Total Kewajiban"); } },
      { name: "Modal", get: function () { return monthly("Total Modal"); } },
      { name: "Modal Kerja", get: function () {
        var a = monthly("Total Harta Lancar"), b = monthly("Total Kewajiban");
        return a && b ? { labels: a.labels, vals: a.vals.map(function (v, k) { return v - b.vals[k]; }) } : null;
      } }
    ];
    var sdBtns = "", sdPanes = "";
    SD.forEach(function (d, k) {
      var m = d.get();
      sdBtns += "<button type='button' class='bsubtab sdbtn" + (k === 0 ? " on" : "") + "' data-sd='" + k + "'>" + esc(d.name) + "</button>";
      sdPanes += "<div class='sdpane' data-sd='" + k + "'" + (k ? " style='display:none;'" : "") + ">" +
        (m ? sdChart(m.labels, m.vals).html : "<div style='padding:14px 16px;color:#7f8c99;font-size:13px;'>Data bulanan tidak tersedia. Pilih Tipe Rekap Month to Month dan Dari Bulan berbeda dengan Sampai Bulan (mis. Januari sampai Desember).</div>") + "</div>";
    });
    var supdem = "<div class='bwrap'><div class='bsum'>Supply - Demand</div><div class='bsub'>" + results.length +
      " outlet digabung · nilai per bulan · zona dihitung dari puncak dan lembah historis</div>" +
      "<div class='bsubbar' style='padding-top:0;flex-wrap:wrap;'>" + sdBtns + "</div>" + sdPanes +
      "<div class='lqnote' style='margin-top:10px;'>Zona Supply (merah) = rentang dari median sampai tertinggi seluruh puncak lokal. Zona Demand (hijau) = rentang dari terendah sampai median seluruh lembah lokal. " +
      "Titik besar adalah bulan terakhir. Ini pola historis untuk membantu membaca tren, bukan ramalan.</div></div>";

    return style +
      "<div class='bsubbar'><button type='button' class='bsubtab on' data-pane='ringkasan'>Ringkasan</button>" +
      "<button type='button' class='bsubtab' data-pane='liquidity'>Liquidity</button>" +
      "<button type='button' class='bsubtab' data-pane='fundamental'>Fundamental</button>" +
      "<button type='button' class='bsubtab' data-pane='supdem'>Supply-Demand</button></div>" +
      "<div class='bpane' data-pane='ringkasan'>" + main + "</div>" +
      "<div class='bpane' data-pane='liquidity' style='display:none;'>" + liquidity + "</div>" +
      "<div class='bpane' data-pane='fundamental' style='display:none;'>" + fundamental + "</div>" +
      "<div class='bpane' data-pane='supdem' style='display:none;'>" + supdem + "</div>";
  }

  // Beranda sebagai tab pertama, lalu satu tab per outlet.
  function showTabs(results, body, cfg) {
    body.innerHTML = "";

    var bar = document.createElement("div");
    bar.id = "auditakun-tabbar";
    bar.className = "atabbar";
    var panel = document.createElement("div");
    panel.style.cssText = "flex:1;overflow:auto;background:#fff;";

    var pages = [{ nama: "Beranda", html: renderBeranda(results, cfg) }].concat(
      results.map(function (r) { return { nama: r.nama, html: renderResult(r, cfg) }; })
    );

    var items = pages.map(function (p, i) {
      var wrap = document.createElement("div");
      wrap.className = "atab";
      var t = document.createElement("button");
      t.type = "button";
      t.className = "atab-label";
      t.title = p.nama;
      var ico = document.createElement("i");
      ico.className = i === 0 ? "fa fa-home" : "fa fa-building-o";
      t.appendChild(ico);
      t.appendChild(document.createTextNode(p.nama));
      wrap.appendChild(t);
      var item = { nama: p.nama, html: p.html, el: wrap, label: t, removable: i !== 0, result: i === 0 ? null : results[i - 1] };
      t.addEventListener("click", function () { select(item); });
      if (item.removable) {
        var x = document.createElement("button");
        x.type = "button";
        x.textContent = "×";
        x.title = "Tutup tab";
        x.className = "atab-x";
        x.addEventListener("click", function (e) { e.stopPropagation(); removeTab(item); });
        wrap.appendChild(x);
      }
      bar.appendChild(wrap);
      return item;
    });

    var active = null;

    panel.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest(".bsubtab");
      if (!b) return;
      if (b.hasAttribute("data-sd")) {
        var sd = b.getAttribute("data-sd");
        Array.prototype.forEach.call(panel.querySelectorAll(".sdbtn"), function (x) { x.classList.toggle("on", x === b); });
        Array.prototype.forEach.call(panel.querySelectorAll(".sdpane"), function (p) {
          p.style.display = p.getAttribute("data-sd") === sd ? "" : "none";
        });
        return;
      }
      var name = b.getAttribute("data-pane");
      Array.prototype.forEach.call(panel.querySelectorAll(".bsubtab:not(.sdbtn)"), function (x) {
        x.classList.toggle("on", x === b);
      });
      Array.prototype.forEach.call(panel.querySelectorAll(".bpane"), function (p) {
        p.style.display = p.getAttribute("data-pane") === name ? "" : "none";
      });
    });

    function select(item) {
      active = item;
      items.forEach(function (it) {
        var on = it === item;
        it.el.classList.toggle("on", on);
        it.el.setAttribute("aria-selected", on ? "true" : "false");
      });
      panel.innerHTML = item.html;
      if (item.el.scrollIntoView) item.el.scrollIntoView({ block: "nearest", inline: "nearest" });
    }

    // Beranda hanya merangkum outlet yang tabnya masih terbuka.
    function refreshBeranda() {
      var open = items.slice(1).map(function (it) { return it.result; }).filter(Boolean);
      var home = items[0];
      home.html = open.length
        ? renderBeranda(open, cfg)
        : "<p style='padding:14px;color:#666;font-size:13px;'>Tidak ada outlet yang terbuka. Pilih outlet lalu klik \"Ambil Laporan\" untuk memuat ulang.</p>";
      if (active === home) panel.innerHTML = home.html;
    }

    function removeTab(item) {
      var idx = items.indexOf(item);
      if (idx === -1) return;
      items.splice(idx, 1);
      item.el.remove();
      refreshBeranda();
      if (active === item) select(items[Math.max(0, idx - 1)]);
    }

    body.appendChild(bar);
    body.appendChild(panel);
    select(items[0]);
  }

  function fetchReports(state, area, btn, periode, cfg) {
    if (!state.selected.length) {
      area.innerHTML = "<p style='padding:14px;color:#c0392b;font-size:13px;'>Pilih minimal satu outlet terlebih dahulu.</p>";
      return;
    }
    var p = periode || getPeriod();
    var token = document.querySelector('meta[name="csrf-token"]');
    var tokenVal = token ? token.getAttribute("content") : "";

    btn.textContent = "Memuat…";
    var total = state.selected.length, done = 0;
    area.innerHTML = "<div style='padding:14px 16px;'>" +
      "<div id='auditakun-prog-label' style='font-size:13px;color:#4a5a68;margin-bottom:8px;'>Memuat laporan 0 / " + total + " outlet…</div>" +
      "<div style='height:10px;background:#f0f4f8;border-radius:5px;overflow:hidden;'>" +
      "<div id='auditakun-prog-fill' style='height:100%;width:0%;background:#3fa0d9;border-radius:5px;transition:width .2s;'></div></div></div>";
    var label = area.querySelector("#auditakun-prog-label");
    var fill = area.querySelector("#auditakun-prog-fill");

    Promise.all(state.selected.map(function (o) {
      var lrReq = cfg === NR ? fetchOne(o, { jenis: 1, dari: p.dari, sampai: p.sampai }, tokenVal, LR) : Promise.resolve(null);
      return Promise.all([fetchOne(o, p, tokenVal, cfg), lrReq]).then(function (a) {
        var res = a[0];
        if (a[1] && !a[1].error) res.lr = a[1].html;
        done++;
        if (label) label.textContent = "Memuat laporan " + done + " / " + total + " outlet…";
        if (fill) fill.style.width = Math.round(done / total * 100) + "%";
        return res;
      });
    }))
      .then(function (results) {
        btn.textContent = "Ambil Laporan";
        showTabs(results, area, cfg);
      });
  }

  // Filter periode: Tipe Rekap, Tahun, Dari Bulan, Sampai Bulan. Nilai awal mengikuti halaman.
  function buildPeriodPicker(cfg) {
    var def = getPeriod();
    var nowY = new Date().getFullYear();
    var years = [];
    for (var y = nowY + 1; y >= nowY - 5; y--) years.push(y);
    if (years.indexOf(def.dari.y) === -1) years.push(def.dari.y);
    years.sort(function (a, b) { return b - a; });

    var wrap = document.createElement("div");
    wrap.style.cssText = "display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;justify-content:flex-end;font-family:" + FF + ";font-size:13px;font-weight:400;color:#fff;";

    function field(labelText, el) {
      var f = document.createElement("label");
      f.style.cssText = "display:flex;flex-direction:column;gap:3px;min-width:0;";
      var s = document.createElement("span");
      s.textContent = labelText;
      s.style.cssText = "font-weight:600;font-size:12px;";
      f.appendChild(s);
      f.appendChild(el);
      return f;
    }

    function sel(options, value) {
      var el = document.createElement("select");
      el.style.cssText = "height:26px;min-width:120px;padding:2px 6px;border:1px solid #c0c0c0;border-radius:4px;background:#fff;font-family:" + FF + ";font-size:13px;";
      options.forEach(function (o) {
        var opt = document.createElement("option");
        opt.value = o.value;
        opt.textContent = o.label;
        if (String(o.value) === String(value)) opt.selected = true;
        el.appendChild(opt);
      });
      return el;
    }

    var jenisSel = sel(cfg.tipe, cfg.tipeDefault);
    var yearSel = sel(years.map(function (yr) { return { value: yr, label: String(yr) }; }), def.dari.y);
    var months = BULAN.map(function (n, i) { return { value: i + 1, label: n.charAt(0).toUpperCase() + n.slice(1) }; });
    var dariSel = sel(months, def.dari.m);
    var sampaiSel = sel(months, def.sampai.m);

    wrap.appendChild(field("Tipe Rekap", jenisSel));
    wrap.appendChild(field("Tahun", yearSel));
    wrap.appendChild(field("Dari Bulan", dariSel));
    wrap.appendChild(field("Sampai Bulan", sampaiSel));

    return {
      el: wrap,
      get: function () {
        var yr = +yearSel.value;
        return { jenis: +jenisSel.value, dari: { y: yr, m: +dariSel.value }, sampai: { y: yr, m: +sampaiSel.value } };
      }
    };
  }

  function openPanel() {
    var cfg = pageCfg();
    var host = resultHost();
    host.innerHTML = "";
    var state = { outlets: [], selected: [] };

    var style = document.createElement("style");
    style.textContent = TABLE_CSS;
    host.appendChild(style);

    var picker = buildPeriodPicker(cfg);

    var head = document.createElement("div");
    head.style.cssText = "background:#369bd7;color:#fff;padding:10px 14px;font-weight:700;border-radius:8px 8px 0 0;" +
      "display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;";
    head.innerHTML = "<span>" + esc(cfg.title) + "</span>";
    head.appendChild(picker.el);
    host.appendChild(head);

    var pick = document.createElement("div");
    pick.style.cssText = "padding:12px 14px;border-bottom:1px solid #eee;";

    var row = document.createElement("div");
    row.style.cssText = "display:flex;gap:8px;align-items:flex-start;margin-top:10px;";

    var combo = buildCombobox(state, function () {});
    var btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "Ambil Laporan";
    btn.style.cssText = "background:#3fa0d9;color:#fff;border:0;border-radius:4px;height:28px;padding:0 14px;cursor:pointer;font-weight:700;font-family:" + FF + ";font-size:13px;white-space:nowrap;";

    row.appendChild(combo.el);
    row.appendChild(btn);
    pick.appendChild(row);
    host.appendChild(pick);

    var area = document.createElement("div");
    area.style.cssText = "display:flex;flex-direction:column;";
    area.innerHTML = "<p style='padding:14px;color:#666;font-size:13px;'>Pilih satu atau lebih outlet, lalu klik \"Ambil Laporan\".</p>";
    host.appendChild(area);

    btn.addEventListener("click", function () { fetchReports(state, area, btn, picker.get(), cfg); });

    loadOutlets().then(function (outlets) {
      state.outlets = outlets;
      combo.render();
    }).catch(function () {
      combo.input.placeholder = "Gagal memuat outlet";
    });
  }

  function mountPanel() {
    // Hanya untuk role yang punya fitur "auditLaporan". Nama kasir bisa dimuat belakangan, jadi selama belum terbaca
    // (null) dicoba lagi; bila tidak boleh, selesai tanpa memasang apa pun (tidak ada percobaan ulang).
    var akses = cekAkses("auditLaporan");
    if (akses === null) return false;
    if (!akses) return true;
    var old = document.getElementById(OLD_BUTTON_ID);
    if (old) old.remove();
    var popup = document.getElementById("auditakun-overlay");
    if (popup) popup.remove();
    if (!findSearchPanel()) return false;
    openPanel();
    return true;
  }

  window.__auditLaporanTimer && clearInterval(window.__auditLaporanTimer);
  if (!mountPanel()) {
    var tries = 0;
    window.__auditLaporanTimer = setInterval(function () {
      tries++;
      if (mountPanel() || tries >= 30) clearInterval(window.__auditLaporanTimer);
    }, 500);
  }

  // ====== RINGKASAN LABA RUGI (lipat, persen, pajak, Flow) ======
  // Memperkaya Beranda panel "Audit Akun" (hanya halaman Laporan Laba Rugi). Dulu script terpisah labarugiringkasan.js.
  // Bekerja pada markup panel ini (.bwrap/.bsum/.bcard/.brow), jadi otomatis hanya untuk role yang boleh memakai panel.
  (function () {
    if (!/laporan_laba_rugi/i.test(location.pathname)) return;

    var TAX_COLOR = '#e0a800';

    function num(s) {
      var n = parseFloat(String(s).replace(/[^0-9.]/g, '')) || 0;
      if (!n) return 0;
      return /[(\-]/.test(s) ? -n : n;
    }

    function fmt(n) {
      var t = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      return n < 0 ? '(Rp ' + t + ')' : 'Rp ' + t;
    }

    function fmtPct(n) {
      return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';
    }

    function titleOf(card) {
      var s = card.querySelector(':scope > summary');
      return s && s.firstElementChild ? s.firstElementChild.textContent.trim() : '';
    }

    // 1) kartu div.bcard -> details.bcard (sama seperti HARGA POKOK PENJUALAN)
    function foldCards(wrap) {
      var ref = wrap.querySelector(':scope > details.bcard');
      var sumCls = ref ? ref.querySelector('summary').className : 'bhead bsumm';
      var refCls = ref ? ref.className : 'bcard';
      Array.prototype.slice.call(wrap.querySelectorAll(':scope > div.bcard')).forEach(function (card) {
        var head = card.querySelector(':scope > .bhead');
        if (!head) return;
        var det = document.createElement('details');
        det.className = refCls;
        det.setAttribute('style', card.getAttribute('style') || '');
        var sum = document.createElement('summary');
        sum.className = sumCls;
        while (head.firstChild) sum.appendChild(head.firstChild);
        det.appendChild(sum);
        Array.prototype.slice.call(card.children).forEach(function (c) {
          if (c !== head) det.appendChild(c);
        });
        card.replaceWith(det);
        det.open = false;
      });
    }

    // 2) kartu "PAJAK (PPh)" = Sebelum Pajak - Setelah Pajak (total dan per outlet)
    function addTax(wrap) {
      if (wrap.querySelector(':scope > .bpajak')) return;
      var cards = Array.prototype.slice.call(wrap.querySelectorAll(':scope > details.bcard'));
      var pre = null, post = null;
      cards.forEach(function (c) {
        var t = titleOf(c);
        if (/Sebelum Pajak/i.test(t)) pre = c;
        else if (/Setelah Pajak/i.test(t)) post = c;
      });
      if (!pre || !post) return;

      var tax = post.cloneNode(true);
      tax.classList.add('bpajak');
      tax.open = false;
      var bd = tax.querySelector(':scope > .bdetails');
      if (bd) bd.remove();

      var preMap = {};
      Array.prototype.forEach.call(pre.querySelectorAll(':scope > .brow'), function (r) {
        preMap[r.querySelector('.bname').textContent.trim()] = num(r.querySelector('.bval').textContent);
      });
      var postMap = {};
      Array.prototype.forEach.call(post.querySelectorAll(':scope > .brow'), function (r) {
        postMap[r.querySelector('.bname').textContent.trim()] = num(r.querySelector('.bval').textContent);
      });

      var rows = Array.prototype.slice.call(tax.querySelectorAll(':scope > .brow'));
      var diffs = rows.map(function (r) {
        var k = r.querySelector('.bname').textContent.trim();
        return (preMap[k] || 0) - (postMap[k] || 0);
      });
      var mx = 1;
      diffs.forEach(function (d) { if (Math.abs(d) > mx) mx = Math.abs(d); });
      rows.forEach(function (r, i) {
        var d = diffs[i];
        r.querySelector('.bval').textContent = Math.abs(d) < 0.005 ? 'Rp 0.00' : fmt(d);
        var f = r.querySelector('.bfill');
        if (f) {
          f.style.width = (Math.abs(d) / mx * 100) + '%';
          f.style.background = TAX_COLOR;
        }
      });

      var total = num(pre.querySelector(':scope > summary .btotal').textContent) -
                  num(post.querySelector(':scope > summary .btotal').textContent);
      var ts = tax.querySelector(':scope > summary');
      ts.firstElementChild.textContent = 'PAJAK (PPh)';
      var tt = ts.querySelector('.btotal');
      tt.textContent = fmt(total);
      tt.classList.remove('neg');
      wrap.appendChild(tax);
    }

    // 3) persentase terhadap PENJUALAN di bawah angka total
    function addPercent(wrap) {
      var cards = Array.prototype.slice.call(wrap.querySelectorAll(':scope > details.bcard'));
      var base = 0;
      cards.forEach(function (c) {
        if (/^PENJUALAN$/i.test(titleOf(c))) {
          base = num(c.querySelector(':scope > summary .btotal').textContent);
        }
      });
      if (!base) return;
      cards.forEach(function (c) {
        var s = c.querySelector(':scope > summary');
        var t = s.querySelector('.btotal');
        if (!t || s.querySelector('.bpct')) return;
        var pct = document.createElement('span');
        pct.className = 'bpct';
        pct.textContent = fmtPct(num(t.textContent) / base * 100);
        pct.style.cssText = 'display:block;text-align:right;font-size:11px;font-weight:bold;color:#777;';
        var box = document.createElement('span');
        box.className = 'bpct-box';
        box.style.cssText = 'display:inline-flex;flex-direction:column;align-items:flex-end;line-height:1.3;margin-left:auto;';
        t.before(box);
        box.appendChild(t);
        box.appendChild(pct);
        s.style.alignItems = 'center';
      });
    }

    // Gaya kolom persen per cabang lewat CSS (bukan inline) supaya layar kecil tetap rapi.
    // Desktop: 4 kolom (nama, bar, nominal, persen); jarak nominal ke persen = 2 spasi (2ch), gap grid 10px.
    // HP (<=640px): ikut tata letak 2 kolom auditlaporan.js; persen tampil di bawah nominal.
    function ensureStyle() {
      if (document.getElementById('lr-ringkasan-style')) return;
      var st = document.createElement('style');
      st.id = 'lr-ringkasan-style';
      st.textContent =
        '.brow.lr-cols{grid-template-columns:minmax(120px,220px) minmax(0,1fr) 150px 6ch;}' +
        '.brow.lr-cols .bval{padding-right:calc(2ch - 10px);}' +
        '@media (max-width:640px){' +
          '.brow.lr-cols{grid-template-columns:minmax(0,1fr) minmax(0,1fr);}' +
          '.brow.lr-cols .bval{padding-right:0;}' +
          '.brow.lr-cols .bpct-row{grid-column:2;}' +
        '}';
      document.head.appendChild(st);
    }

    // 4) persen per cabang di tiap kartu = nilai cabang / TOTAL penjualan semua cabang.
    //    Jumlah persen semua cabang = persen di judul kartu (mis. HPP -76.97% dipecah per cabang).
    function addBranchPercent(wrap) {
      ensureStyle();
      var cards = Array.prototype.slice.call(wrap.querySelectorAll(':scope > details.bcard'));
      var base = 0;
      cards.forEach(function (c) {
        if (/^PENJUALAN$/i.test(titleOf(c))) base = num(c.querySelector(':scope > summary .btotal').textContent);
      });
      if (!base) return;
      cards.forEach(function (card) {
        Array.prototype.forEach.call(card.querySelectorAll(':scope > .brow'), function (r) {
          if (r.querySelector(':scope > .bpct-row')) return;
          var v = r.querySelector('.bval');
          if (!v) return;
          var p = num(v.textContent) / base * 100;
          if (Math.abs(p) < 0.005) p = 0;
          var d = document.createElement('div');
          d.className = 'bpct-row';
          d.textContent = fmtPct(p);
          d.style.cssText = 'text-align:right;font-weight:bold;color:#777;font-family:inherit;white-space:nowrap;';
          r.classList.add('lr-cols');
          r.appendChild(d);
        });
      });
    }

    // 5) tabel Rincian: nominal hijau, nominal berkurung (negatif) merah
    function colorDetails(wrap) {
      Array.prototype.forEach.call(wrap.querySelectorAll('table.bdet td.n'), function (td) {
        var t = td.textContent.trim();
        if (!/\d/.test(t) || !/Rp/.test(t)) return;
        var neg = /^\(/.test(t) || /^-/.test(t) || /\(Rp/.test(t);
        td.style.color = neg ? '#c0392b' : '#1e8449';
      });
    }

    // 6) Dua tab di Beranda: "Ringkasan" (kartu) dan "Flow" (diagram Sankey Penjualan -> Laba Bersih).
    function cardTotal(wrap, re) {
      var found = null;
      Array.prototype.forEach.call(wrap.querySelectorAll(':scope > details.bcard'), function (c) {
        if (re.test(titleOf(c))) found = c;
      });
      if (!found) return null;
      var t = found.querySelector(':scope > summary .btotal');
      return t ? num(t.textContent) : null;
    }

    function sankeySvg(d) {
      var W = 1100, H = 460, NW = 14, PADX = 14, PADY = 16, GAP = 30, LABW = 250;
      var nodes = [], byId = {}, links = [];
      function N(id, col, label, signed, base, color) {
        var n = { id: id, col: col, label: label, signed: signed, base: Math.max(0, base), color: color, inS: 0, outS: 0, h: 0, y: 0, x: 0 };
        nodes.push(n); byId[id] = n; return n;
      }
      function L(a, b, v, color) {
        v = Math.max(0, v);
        if (v <= 0.005) return;
        links.push({ a: byId[a], b: byId[b], v: v, color: color || byId[b].color });
      }
      var other = d.lsp - d.lo;
      N('S', 0, 'Penjualan', d.sales, d.sales, '#1d5f8a');
      N('H', 1, 'Harga Pokok Penjualan', -d.hpp, d.hpp, '#e53935');
      N('LK', 1, 'Laba Kotor Penjualan', d.lk, d.lk, '#2e9e5b');
      N('B', 2, 'Beban', d.beban, d.beban, '#e67e22');
      N('LO', 2, 'Laba/Rugi Operasional', d.lo, d.lo, '#2e9e5b');
      if (Math.abs(other) >= 0.005) N('O', 3, other >= 0 ? 'Pendapatan Lain-lain' : 'Beban Lain-lain', other, Math.abs(other), '#7f8c8d');
      N('LSP', 3, 'Laba/Rugi Sebelum Pajak', d.lsp, d.lsp, '#2e9e5b');
      N('T', 4, 'Pajak', d.tax, d.tax, '#e0a800');
      N('LB', 4, 'Laba/Rugi Setelah Pajak', d.lb, d.lb, '#1e8449');
      L('S', 'H', d.hpp); L('S', 'LK', d.lk);
      L('LK', 'B', d.beban); L('LK', 'LO', d.lo);
      if (byId.O) {
        if (other >= 0) { L('LO', 'LSP', d.lo); L('O', 'LSP', other, '#7f8c8d'); }
        else { L('LO', 'O', -other, '#7f8c8d'); L('LO', 'LSP', d.lo + other); }
      } else {
        L('LO', 'LSP', d.lo);
      }
      L('LSP', 'T', d.tax); L('LSP', 'LB', d.lb);

      links.forEach(function (l) { l.a.outS += l.v; l.b.inS += l.v; });
      nodes.forEach(function (n) { n.size = Math.max(n.base, n.inS, n.outS); });

      var cols = [[], [], [], [], []];
      nodes.forEach(function (n) { cols[n.col].push(n); });
      var scale = Infinity;
      cols.forEach(function (c) {
        var sum = 0; c.forEach(function (n) { sum += n.size; });
        if (sum > 0) scale = Math.min(scale, (H - 2 * PADY - (c.length - 1) * GAP) / sum);
      });
      if (!isFinite(scale) || scale <= 0) return '';
      var stepX = (W - 2 * PADX - NW - LABW) / 4;
      cols.forEach(function (c, ci) {
        var total = 0;
        c.forEach(function (n) { n.h = Math.max(n.size * scale, 3); total += n.h; });
        total += (c.length - 1) * GAP;
        var y = PADY + (H - 2 * PADY - total) / 2;
        c.forEach(function (n) { n.x = PADX + ci * stepX; n.y = y; y += n.h + GAP; });
      });

      nodes.forEach(function (n) {
        var outs = links.filter(function (l) { return l.a === n; }).sort(function (p, q) { return p.b.y - q.b.y; });
        var ins = links.filter(function (l) { return l.b === n; }).sort(function (p, q) { return p.a.y - q.a.y; });
        var off = 0; outs.forEach(function (l) { l.sy = n.y + off; l.lh = l.v * scale; off += l.lh; });
        off = 0; ins.forEach(function (l) { l.ty = n.y + off; off += l.v * scale; });
      });

      function pct(v) { return d.sales ? fmtPct(v / d.sales * 100) : ''; }
      var out = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" style="display:block;font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;" xmlns="http://www.w3.org/2000/svg">';
      links.forEach(function (l) {
        var x0 = l.a.x + NW, x1 = l.b.x, xm = (x0 + x1) / 2, h = l.lh;
        var dd = 'M' + x0 + ',' + l.sy + ' C' + xm + ',' + l.sy + ' ' + xm + ',' + l.ty + ' ' + x1 + ',' + l.ty +
                 ' L' + x1 + ',' + (l.ty + h) + ' C' + xm + ',' + (l.ty + h) + ' ' + xm + ',' + (l.sy + h) + ' ' + x0 + ',' + (l.sy + h) + ' Z';
        out += '<path d="' + dd + '" fill="' + l.color + '" fill-opacity="0.3"><title>' + l.a.label + ' → ' + l.b.label + ': ' + fmt(l.v) + ' (' + pct(l.v) + ' dari penjualan)</title></path>';
      });
      nodes.forEach(function (n) {
        out += '<rect x="' + n.x + '" y="' + n.y + '" width="' + NW + '" height="' + n.h + '" rx="2" fill="' + n.color + '"><title>' + n.label + ': ' + fmt(n.signed) + ' (' + pct(n.signed) + ')</title></rect>';
        var ty = n.y + n.h / 2, tx = n.x + NW + 6;
        var neg = n.signed < 0;
        out += '<text x="' + tx + '" y="' + (ty - 2) + '" font-size="12" font-weight="700" fill="#1d3b53" stroke="#fff" stroke-width="3" paint-order="stroke">' + n.label + '</text>';
        out += '<text x="' + tx + '" y="' + (ty + 13) + '" font-size="11" font-weight="600" fill="' + (neg ? '#c0392b' : '#1e8449') + '" stroke="#fff" stroke-width="3" paint-order="stroke">' + fmt(n.signed) + '  ·  ' + pct(n.signed) + '</text>';
      });
      out += '</svg>';
      return out;
    }

    function buildFlow(wrap) {
      var d = {
        sales: cardTotal(wrap, /^PENJUALAN$/i),
        hpp: cardTotal(wrap, /^HARGA POKOK PENJUALAN$/i),
        lk: cardTotal(wrap, /^Laba Kotor Penjualan$/i),
        beban: cardTotal(wrap, /^BEBAN$/i),
        lo: cardTotal(wrap, /^Laba\/Rugi Operasional$/i),
        lsp: cardTotal(wrap, /Sebelum Pajak$/i),
        lb: cardTotal(wrap, /Setelah Pajak$/i)
      };
      var ok = Object.keys(d).every(function (k) { return d[k] !== null; });
      if (!ok || !(d.sales > 0)) return '<div style="padding:16px;color:#777;font-size:13px;">Data belum cukup untuk membuat diagram Flow.</div>';
      d.hpp = Math.abs(d.hpp);
      d.tax = d.lsp - d.lb;
      var svg = sankeySvg(d);
      if (!svg) return '<div style="padding:16px;color:#777;font-size:13px;">Data belum cukup untuk membuat diagram Flow.</div>';
      return '<div style="border:1px solid #e3eaf1;border-radius:8px;padding:10px 6px;background:#fff;">' + svg +
             '<div style="padding:4px 12px 2px;font-size:11px;color:#777;">Lebar aliran sebanding dengan nominal. Persen = terhadap total penjualan. Nilai negatif ditampilkan tanpa lebar aliran.</div></div>';
    }

    function applyTab(wrap) {
      var tab = wrap.dataset.lrTab || 'ringkasan';
      var flow = wrap.querySelector(':scope > .lrflow');
      Array.prototype.forEach.call(wrap.querySelectorAll(':scope > details.bcard'), function (c) {
        c.style.display = tab === 'flow' ? 'none' : '';
      });
      if (flow) flow.style.display = tab === 'flow' ? 'block' : 'none';
      Array.prototype.forEach.call(wrap.querySelectorAll(':scope > .lrtabs button'), function (b) {
        var on = b.dataset.tab === tab;
        b.style.cssText = 'padding:4px 16px;font-size:12px;font-weight:600;border-radius:6px;cursor:pointer;border:1px solid #1d5f8a;' +
          (on ? 'background:#1d5f8a;color:#fff;' : 'background:#fff;color:#1d5f8a;');
      });
    }

    function setTab(wrap, tab) {
      wrap.dataset.lrTab = tab;
      if (tab === 'flow') {
        var flow = wrap.querySelector(':scope > .lrflow');
        if (flow) flow.innerHTML = buildFlow(wrap);
      }
      applyTab(wrap);
    }

    function addTabs(wrap) {
      var sub = wrap.querySelector(':scope > .bsub');
      if (!sub) return;
      if (!wrap.querySelector(':scope > .lrtabs')) {
        var bar = document.createElement('div');
        bar.className = 'lrtabs';
        bar.style.cssText = 'display:flex;gap:6px;margin:6px 16px 12px;';
        [['ringkasan', 'Ringkasan'], ['flow', 'Flow']].forEach(function (t) {
          var b = document.createElement('button');
          b.type = 'button';
          b.dataset.tab = t[0];
          b.textContent = t[1];
          b.addEventListener('click', function (e) { e.stopPropagation(); setTab(wrap, t[0]); });
          bar.appendChild(b);
        });
        sub.after(bar);
        var flow = document.createElement('div');
        flow.className = 'lrflow';
        flow.style.cssText = 'margin:0 16px 12px;display:none;';
        bar.after(flow);
        wrap.dataset.lrTab = 'ringkasan';
      }
      applyTab(wrap);
    }

    function enhance() {
      var wraps = document.querySelectorAll('.bwrap');
      Array.prototype.forEach.call(wraps, function (wrap) {
        if (!wrap.querySelector(':scope > .bsum')) return;
        try {
          foldCards(wrap);
          addTax(wrap);
          addPercent(wrap);
          addBranchPercent(wrap);
          colorDetails(wrap);
          addTabs(wrap);
          // Beranda awal: semua kartu tertutup (sekali saja per render, supaya klik buka/tutup user tidak ditimpa)
          if (!wrap.dataset.lrInit && wrap.querySelector(':scope > .bpajak')) {
            Array.prototype.forEach.call(wrap.querySelectorAll(':scope > details.bcard'), function (c) { c.open = false; });
            wrap.dataset.lrInit = '1';
          }
        } catch (e) {
          console.error('[Laba Rugi Ringkasan]', e);
        }
      });
    }

    var timer = null;
    function schedule() {
      clearTimeout(timer);
      timer = setTimeout(enhance, 150);
    }

    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
    enhance();
  })();
})();
