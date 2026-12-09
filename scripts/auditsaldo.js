// ==UserScript==
// @name         ERZAP - Audit Saldo
// @namespace    partdistro.erzap
// @version      1.4.2
// @description  Panel Audit Saldo di halaman Lihat Saldo: pilih akun, tahun, rentang bulan (dari - sampai) dan banyak outlet, lalu lihat Beranda ringkasan + satu tab per outlet
// @match        https://*.erzap.com/jurnals/perkiraan_saldo*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=erzap.com
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
  "use strict";

  var HOST_ID = "auditsaldo-hasil";
  var LIST_URL = "/outlets/list_nama_outlet/new";
  var POST_URL = "/jurnals/perkiraan_saldo/new";
  var CONCURRENCY = 5;
  var BULAN = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember"
  ];
  var FF = "system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif";

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function parseNum(s) {
    var str = String(s == null ? "" : s).trim();
    var n = parseFloat(str.replace(/[^0-9.\-]/g, ""));
    if (isNaN(n)) return 0;
    return (/\(/.test(str) && n > 0) ? -n : n;
  }

  function fmt(n) {
    if (Math.abs(n) < 0.005) return "Rp 0.00";
    var t = "Rp " + Math.abs(n).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    return n < 0 ? "-" + t : t;
  }

  function fmtPct(v, base) {
    if (!base || Math.abs(base) < 0.005) return "0.0%";
    var p = (v / base) * 100;
    return (Math.abs(p) < 0.05 ? 0 : p).toFixed(1) + "%";
  }

  // Teks periode: "Maret" atau "Maret – Mei".
  function periodeText(range) {
    return range.from === range.to
      ? BULAN[range.to - 1]
      : BULAN[range.from - 1] + " – " + BULAN[range.to - 1];
  }

  function inRange(mo, range) {
    return +mo.no >= range.from && +mo.no <= range.to;
  }

  // ---------- Sumber data halaman ----------

  function accountOptions() {
    var s = document.querySelector('select[name="perkiraan_saldo[idperkiraan]"]');
    if (!s || s.options.length < 2) return null;
    return Array.prototype.map.call(s.options, function (o) {
      return { value: o.value, label: (o.textContent || "").trim() || "Kas dan Bank" };
    });
  }

  function yearOptions() {
    var s = document.querySelector('select[name="perkiraan_saldo[year]"]');
    var now = new Date().getFullYear();
    var years = [];
    if (s) {
      Array.prototype.forEach.call(s.options, function (o) {
        if (o.value) years.push(+o.value);
      });
    }
    if (!years.length) years = [now, now - 1];
    return {
      years: years.sort(function (a, b) { return b - a; }),
      def: s && s.value ? +s.value : now
    };
  }

  function loadOutlets() {
    return fetch(LIST_URL, { credentials: "same-origin" })
      .then(function (r) { return r.text(); })
      .then(function (html) {
        var doc = new DOMParser().parseFromString(html, "text/html");
        var rows = doc.querySelectorAll("tr[data-idoutlet][data-nama]");
        return Array.prototype.map.call(rows, function (row) {
          return {
            id: row.getAttribute("data-idoutlet"),
            nama: row.getAttribute("data-nama")
          };
        });
      });
  }

  function parseSaldo(html) {
    var doc = new DOMParser().parseFromString(html, "text/html");
    var t = doc.querySelector("#tabel_perkiraan_saldo table");
    if (!t || !t.tHead || !t.tBodies[0]) return null;

    var hs = Array.prototype.map.call(t.tHead.rows[0].cells, function (c) {
      return (c.textContent || "").replace(/\s+/g, " ").trim();
    });
    var hasTot = hs.length > 3 && /^total$/i.test(hs[hs.length - 1]);
    var accN = hs.slice(2, hasTot ? hs.length - 1 : hs.length);

    var months = [];
    Array.prototype.forEach.call(t.tBodies[0].rows, function (r) {
      var c = Array.prototype.map.call(r.cells, function (x) {
        return (x.textContent || "").replace(/\s+/g, " ").trim();
      });
      if (c.length < 3 || !/^\d+$/.test(c[0])) return;
      var vals = accN.map(function (_, idx) { return parseNum(c[2 + idx]); });
      var total = hasTot
        ? parseNum(c[2 + accN.length])
        : vals.reduce(function (a, b) { return a + b; }, 0);
      months.push({ no: +c[0], bulan: c[1], vals: vals, total: total });
    });

    return { accN: accN, months: months };
  }

  function fetchOne(outlet, akun, year, token) {
    var fd = new FormData();
    fd.append("utf8", "✓");
    fd.append("authenticity_token", token);
    fd.append("perkiraan_saldo[idperkiraan]", akun);
    fd.append("outlet[nama]", "");
    fd.append("perkiraan_saldo[idoutlets]", outlet.id);
    fd.append("perkiraan_saldo[year]", String(year));
    return fetch(POST_URL, { method: "POST", body: fd, credentials: "same-origin" })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(function (html) { return { id: outlet.id, nama: outlet.nama, data: parseSaldo(html) }; })
      .catch(function () { return { id: outlet.id, nama: outlet.nama, error: true }; });
  }

  function pool(items, n, worker) {
    return new Promise(function (resolve) {
      var i = 0, active = 0, out = [];
      function next() {
        if (i >= items.length && active === 0) return resolve(out);
        while (active < n && i < items.length) {
          (function (k) {
            active++;
            worker(items[k], k).then(function (r) { out[k] = r; active--; next(); });
          })(i++);
        }
      }
      next();
    });
  }

  // ---------- Gaya ----------

  var CSS =
    ".as{font-family:" + FF + ";}" +
    ".as table.lr{width:max-content;min-width:100%;border-collapse:separate;border-spacing:0;font-size:13px;color:#2c3e50;font-variant-numeric:tabular-nums;}" +
    ".as table.lr th,.as table.lr td{padding:8px 12px;border-bottom:1px solid #e6ecf2;border-right:1px solid #f0f4f8;box-sizing:border-box;}" +
    ".as table.lr th:last-child,.as table.lr td:last-child{border-right:0;}" +
    ".as table.lr thead th{position:sticky;top:0;z-index:3;background:#f7f9fb;color:#4a5a68;font-size:12px;font-weight:700;border-bottom:2px solid #d5dfe8;white-space:nowrap;text-align:left;}" +
    ".as table.lr thead th.num{text-align:right;}" +
    ".as table.lr td.num{text-align:right;white-space:nowrap;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:#1e8449;background:#fff;}" +
    ".as table.lr td.num .pct{display:inline-block;margin-left:5px;font-size:11px;color:#6c7a89;font-weight:400;}" +
    ".as table.lr td.num .mom{display:block;font-size:11px;color:#6c7a89;margin-top:1px;}" +
    ".as table.lr td.num .mom.up{color:#1e8449;}" +
    ".as table.lr td.num .mom.dn{color:#c0392b;}" +
    ".as table.lr td.num.neg,.as table.lr td.neg{color:#c0392b;}" +
    ".as table.lr th.tc,.as table.lr td.tc{position:sticky;right:0;z-index:2;background:#f3f8fc;font-weight:700;box-shadow:-2px 0 0 #dde4ea;}" +
    ".as table.lr thead th.tc{top:0;z-index:5;background:#eef3f8;}" +
    ".as table.lr tbody tr.key td.tc{bottom:0;z-index:4;background:#e3f0fa;}" +
    ".as table.lr tbody tr:hover td.tc{background:#e9f2f9;}" +
    ".as table.lr .sk{position:sticky;left:0;z-index:2;background:#fff;box-shadow:2px 0 0 #dde4ea;width:210px;min-width:210px;max-width:210px;white-space:normal;word-break:break-word;line-height:1.35;}" +
    ".as table.lr thead th.sk{position:sticky;top:0;left:0;z-index:5;background:#eef3f8;}" +
    ".as table.lr td.cc{background:#fff;font-weight:400;}" +
    ".as table.lr td.cc.neg{color:#c0392b;}" +
    ".as table.lr thead th.cc{background:#f7f9fb;color:#4a5a68;border-bottom-color:#d5dfe8;}" +
    ".as table.lr tbody tr:hover td{background:#f9fcff;}" +
    ".as table.lr tbody tr:hover td.cc{background:#f9fcff;}" +
    ".as table.lr tbody tr:hover td.sk{background:#f2f6fa;}" +
    ".as table.lr tbody tr.key td{position:sticky;bottom:0;z-index:3;font-weight:700;background:#f7fbfe;border-top:2px solid #369bd7;border-bottom:2px solid #369bd7;box-shadow:0 -2px 4px rgba(0,0,0,.05);}" +
    ".as table.lr tbody tr.key td.num.neg,.as table.lr tbody tr.key td.neg{color:#c0392b;}" +
    ".as table.lr tbody tr.key td .pct{color:#6c7a89;font-weight:600;}" +
    ".as table.lr tbody tr.key td.cc{background:#f7fbfe;}" +
    ".as table.lr tbody tr.key td.sk{position:sticky;bottom:0;left:0;z-index:4;background:#edf5fb;color:#2c3e50;box-shadow:2px -2px 4px rgba(0,0,0,.08);}" +
    ".as table.lr tbody tr.key:hover td{background:#e6f2fa;}" +
    ".as table.lr tbody tr.key:hover td.cc{background:#e6f2fa;}" +
    ".as table.lr tbody tr.key:hover td.sk{background:#dcecf7;}" +
    ".as .as-scroll{margin:0 12px 12px;overflow-x:auto;overflow-y:auto;max-height:70vh;border:1px solid #dde4ea;border-radius:6px;-webkit-overflow-scrolling:touch;}" +
    ".as table.lr td.num,.as table.lr thead th.num{min-width:168px;}" +
    ".as .as-scroll.scrolled .sk{box-shadow:2px 0 6px rgba(0,0,0,.14);}" +
    ".as .as-scroll.scrolled thead th.sk{box-shadow:2px 2px 6px rgba(0,0,0,.18);}" +
    ".as .as-scroll.scrolled tbody tr.key td.sk{box-shadow:2px -2px 6px rgba(0,0,0,.16);}" +
    "@media (max-width:640px){" +
      ".as .as-scroll{margin:0 8px 10px;}" +
      ".as table.lr .sk{width:136px;min-width:136px;max-width:136px;font-size:12px;}" +
      ".as table.lr td.num,.as table.lr thead th.num{min-width:146px;padding:7px 9px;}" +
      ".as .brow{grid-template-columns:minmax(0,1fr) minmax(0,1fr);row-gap:4px;}" +
      ".as .btrack{grid-column:1 / -1;order:3;}" +
    "}" +
    ".as .atabbar{display:flex;flex-wrap:nowrap;gap:6px;overflow-x:auto;overflow-y:hidden;padding:10px 12px;background:#fff;border-bottom:1px solid #e3eaf1;scrollbar-width:thin;scrollbar-color:#9fb4c4 transparent;}" +
    ".as .atab{flex:0 0 auto;display:inline-flex;align-items:center;height:32px;border-radius:16px;background:#f0f4f8;border:1px solid #e0e7ee;}" +
    ".as .atab:hover{background:#e6eef5;}" +
    ".as .atab.on{background:#3fa0d9;border-color:#3fa0d9;}" +
    ".as .atab-label{display:inline-flex;align-items:center;height:100%;max-width:200px;padding:0 6px 0 12px;border:0;background:none;font:600 13px/1 " + FF + ";color:#3d4f5e;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}" +
    ".as .atab-label i{margin-right:6px;font-size:12px;}" +
    ".as .atab.on .atab-label{color:#fff;}" +
    ".as .atab-x{width:22px;height:22px;margin:0 5px 0 0;padding:0;border:0;border-radius:50%;background:transparent;color:#8a98a6;font-size:16px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;}" +
    ".as .atab-x:hover{background:rgba(192,57,43,.12);color:#c0392b;}" +
    ".as .atab.on .atab-x{color:rgba(255,255,255,.85);}" +
    ".as .atab.on .atab-x:hover{background:rgba(255,255,255,.25);color:#fff;}" +
    ".as .bwrap{padding:4px 0 14px;}" +
    ".as .bsum{padding:14px 16px 6px;font-size:16px;font-weight:700;color:#1d3b53;}" +
    ".as .bsub{padding:0 16px 12px;font-size:12px;color:#7f8c99;}" +
    ".as .bcard{border:1px solid #e3eaf1;border-radius:8px;padding:12px 14px;margin:0 16px 12px;background:#fff;}" +
    ".as .bhead{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin-bottom:4px;padding-bottom:10px;border-bottom:2px solid #d5dfe8;font-size:13px;font-weight:700;color:#1d3b53;}" +
    ".as .btotal{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:14px;color:#1e8449;}" +
    ".as .btotal.neg{color:#c0392b;}" +
    ".as .brow{display:grid;grid-template-columns:minmax(120px,220px) minmax(0,1fr) 230px;gap:10px;align-items:center;padding:7px 0;font-size:12px;border-bottom:1px solid #eef2f6;}" +
    ".as .bcard .brow:last-of-type{border-bottom:0;}" +
    ".as .bname{color:#4a5a68;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;}" +
    ".as .btrack{background:#f0f4f8;border-radius:3px;height:10px;overflow:hidden;}" +
    ".as .bfill{height:100%;border-radius:3px;}" +
    ".as .bval{text-align:right;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:nowrap;color:#1e8449;}" +
    ".as .bval.neg{color:#c0392b;}" +
    ".as .bpct{display:inline-block;width:68px;min-width:68px;margin-left:8px;text-align:right;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;font-weight:400;color:inherit;opacity:.85;}" +
    ".as .bwarn{margin:0 16px 12px;padding:10px 14px;border:1px solid #f1b0a8;background:#fdf1ef;border-radius:8px;color:#8e2a20;font-size:13px;}" +
    ".as .bwarn-h{font-weight:700;margin-bottom:6px;padding-bottom:8px;border-bottom:2px solid #f1b0a8;}" +
    ".as .bwarn-l{max-height:180px;overflow-y:auto;}" +
    ".as .bwarn-r{display:flex;justify-content:space-between;gap:12px;padding:5px 0;font-size:12px;border-bottom:1px solid #f1c9c3;}" +
    ".as .bwarn-r:last-child{border-bottom:0;}" +
    ".as .bwarn-r span:last-child{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:nowrap;}" +
    ".as .bdetails{margin-top:10px;font-size:12px;}" +
    ".as .bdetails summary{cursor:pointer;color:#1d5f8a;font-weight:600;padding:4px 0;}" +
    ".as .bscroll{overflow-x:auto;overflow-y:auto;max-height:420px;margin-top:6px;border:1px solid #e3eaf1;border-radius:6px;}" +
    ".as .bdet{border-collapse:separate;border-spacing:0;font-size:12px;width:max-content;min-width:100%;font-variant-numeric:tabular-nums;}" +
    ".as .bdet th,.as .bdet td{padding:6px 10px;border-bottom:1px solid #eef1f4;border-right:1px solid #f3f6f9;color:#2c3e50;}" +
    ".as .bdet th:last-child,.as .bdet td:last-child{border-right:0;}" +
    ".as .bdet th{background:#f7f9fb;font-weight:700;color:#4a5a68;text-align:left;position:sticky;top:0;z-index:3;border-bottom:2px solid #dde4ea;}" +
    ".as .bdet td{background:#fff;}" +
    ".as .bdet .sk{position:sticky;left:0;z-index:2;background:#fff;box-shadow:2px 0 0 #dde4ea;width:190px;min-width:190px;max-width:190px;white-space:normal;word-break:break-word;line-height:1.35;}" +
    ".as .bdet th.sk{position:sticky;top:0;left:0;z-index:5;background:#eef3f8;}" +
    ".as .bdet th.n,.as .bdet td.n{text-align:right;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:nowrap;min-width:135px;}" +
    ".as .bdet td.n{color:#1e8449;}" +
    ".as .bdet td.n.neg,.as .bdet td.neg{color:#c0392b;}" +
    ".as .bdet tr.tot td{position:sticky;bottom:0;z-index:3;font-weight:700;background:#f7fbfe;border-top:2px solid #369bd7;border-bottom:2px solid #369bd7;box-shadow:0 -2px 4px rgba(0,0,0,.05);}" +
    ".as .bdet tr.tot td.n{color:#1e8449;}" +
    ".as .bdet tr.tot td.n.neg,.as .bdet tr.tot td.neg{color:#c0392b;}" +
    ".as .bdet tr.tot td.sk{position:sticky;bottom:0;left:0;z-index:4;background:#edf5fb;color:#2c3e50;box-shadow:2px -2px 4px rgba(0,0,0,.08);}" +
    ".as .bdet th.tc,.as .bdet td.tc{position:sticky;right:0;z-index:2;background:#f3f8fc;font-weight:700;box-shadow:-2px 0 0 #dde4ea;}" +
    ".as .bdet th.tc{top:0;z-index:5;background:#eef3f8;}" +
    ".as .bdet tr.tot td.tc{bottom:0;z-index:4;background:#e3f0fa;}" +
    ".as .bdet tr:hover td:not(.tot):not(.tc){background:#fafcfe;}" +
    ".as .bdet tr:hover td.sk:not(.tot){background:#f2f6fa;}";

  // ---------- Tampilan ----------

  // Persen perubahan terhadap saldo awal (pakai nilai mutlak saldo awal agar tanda mengikuti arah naik/turun).
  function chgPct(d, base) {
    if (base === null || base === undefined || Math.abs(base) < 0.005) return "";
    var p = d / Math.abs(base) * 100;
    if (Math.abs(p) < 0.05) p = 0;
    return (p > 0 ? "+" : "") + p.toFixed(1) + "%";
  }

  function bar(name, v, maxAbs, base) {
    var w = Math.max(1, Math.round(Math.abs(v) / maxAbs * 100));
    var neg = v < -0.005;
    return "<div class='brow'><div class='bname' title='" + esc(name) + "'>" + esc(name) + "</div>" +
      "<div class='btrack'><div class='bfill' style='width:" + w + "%;background:" + (neg ? "#e53935" : "#2e9e5b") + ";'></div></div>" +
      "<div class='bval" + (neg ? " neg" : "") + "'>" + esc(fmt(v)) +
      (base !== undefined ? "<span class='bpct'>" + esc(chgPct(v, base) || "–") + "</span>" : "") + "</div></div>";
  }

  function monthOf(r, m) {
    return r.data.months.filter(function (x) { return +x.no === +m; })[0];
  }

  function renderHome(results, range, ctx) {
    var m = range.to;
    var ok = results.filter(function (r) { return r.data && r.data.months.length; });
    var failed = results.filter(function (r) { return r.error || !r.data || !r.data.months.length; });
    var bln = BULAN[m - 1];
    var periode = periodeText(range);
    // Perubahan: rentang > 1 bulan = saldo bulan "sampai" dikurangi saldo bulan "dari";
    // satu bulan = dibanding bulan sebelumnya.
    var baseNo = range.from < m ? range.from : m - 1;
    var sub = ok.length + " outlet · " + esc(ctx.akunLabel) + " · " + esc(periode) + " " + ctx.year + " · nilai dalam Rupiah";

    if (!ok.length) {
      return "<div class='bwrap'><div class='bsum'>Ringkasan</div><div class='bsub'>" + sub + "</div>" +
        "<p style='padding:0 16px;color:#666;font-size:13px;'>" +
        (results.length ? "Tidak ada data saldo untuk outlet yang terbuka." : "Tidak ada outlet yang terbuka. Pilih outlet lalu klik \"Ambil Saldo\".") + "</p></div>";
    }

    var rows = ok.map(function (r) {
      var cur = monthOf(r, m), prev = baseNo >= 1 ? monthOf(r, baseNo) : null;
      return {
        nama: r.nama,
        v: cur ? cur.total : 0,
        d: (cur && prev) ? cur.total - prev.total : null,
        b: prev ? prev.total : null,
        r: r,
        cur: cur
      };
    });
    var total = rows.reduce(function (a, x) { return a + x.v; }, 0);
    var sorted = rows.slice().sort(function (a, b) { return b.v - a.v; });
    var maxAbs = Math.max.apply(null, sorted.map(function (x) { return Math.abs(x.v); })) || 1;

    var neg = [];
    rows.forEach(function (x) {
      var accN = x.r.data.accN;
      x.r.data.months.filter(function (mo) { return inRange(mo, range); }).forEach(function (mo) {
        accN.forEach(function (a, i) {
          if (mo.vals[i] < -0.005) neg.push({ nama: x.nama, akun: a, bln: BULAN[mo.no - 1], v: mo.vals[i] });
        });
        if (accN.length > 1 && mo.total < -0.005) {
          neg.push({ nama: x.nama, akun: "TOTAL OUTLET", bln: BULAN[mo.no - 1], v: mo.total });
        }
      });
    });

    var html = "<div class='bwrap'><div class='bsum'>Ringkasan " + esc(periode) + " " + ctx.year + "</div><div class='bsub'>" + sub + "</div>";

    if (failed.length) {
      html += "<div class='bwarn'><div class='bwarn-h'>⚠ Gagal memuat " + failed.length + " outlet</div>" +
        failed.map(function (f) { return "<div class='bwarn-r'><span>" + esc(f.nama) + "</span></div>"; }).join("") + "</div>";
    }
    if (neg.length) {
      // Total jumlah saldo negatif; baris "TOTAL OUTLET" tidak dijumlah agar tidak dihitung ganda.
      var negSum = neg.reduce(function (a, x) { return x.akun === "TOTAL OUTLET" ? a : a + x.v; }, 0);
      html += "<div class='bwarn'><div class='bwarn-h' style='display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;'><span>⚠ Saldo negatif: " + neg.length + " akun-bulan (" + esc(periode) + ")</span>" +
        "<span style='font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;'>Total: " + esc(fmt(negSum)) + "</span></div><div class='bwarn-l'>" +
        neg.map(function (x) {
          return "<div class='bwarn-r'><span>" + esc(x.nama) + " · " + esc(x.akun) + " · " + esc(x.bln) + "</span><span>" + esc(fmt(x.v)) + "</span></div>";
        }).join("") + "</div></div>";
    }

    html += "<div class='bcard'><div class='bhead'><span>SALDO " + esc(bln.toUpperCase()) + "</span><span class='btotal" + (total < 0 ? " neg" : "") + "'>" + esc(fmt(total)) + "</span></div>" +
      sorted.map(function (x) { return bar(x.nama, x.v, maxAbs); }).join("") + rincian(rows, m) + "</div>";

    if (baseNo >= 1) {
      // Urut menurut kode/nama outlet (A, P, S ...; angka diurutkan sebagai angka: P2 sebelum P10).
      var chg = rows.filter(function (x) { return x.d !== null; }).sort(function (a, b) {
        return a.nama.localeCompare(b.nama, "id", { numeric: true, sensitivity: "base" });
      });
      var chgTotal = chg.reduce(function (a, x) { return a + x.d; }, 0);
      var chgBase = chg.reduce(function (a, x) { return a + x.b; }, 0);
      var maxD = Math.max.apply(null, chg.map(function (x) { return Math.abs(x.d); })) || 1;
      html += "<div class='bcard'><div class='bhead'><span>PERUBAHAN DARI " + esc(BULAN[baseNo - 1].toUpperCase()) + (range.from < m ? " KE " + esc(bln.toUpperCase()) : "") + "</span><span class='btotal" + (chgTotal < 0 ? " neg" : "") + "'>" + esc(fmt(chgTotal)) + "<span class='bpct'>" + esc(chgPct(chgTotal, chgBase) || "–") + "</span></span></div>" +
        chg.map(function (x) { return bar(x.nama, x.d, maxD, x.b); }).join("") + "</div>";
    }
    return html + "</div>";
  }

  function rincian(rows, m) {
    var accs = [];
    rows.forEach(function (x) {
      if (!x.cur) return;
      x.r.data.accN.forEach(function (a, i) {
        if (Math.abs(x.cur.vals[i]) > 0.005 && accs.indexOf(a) === -1) accs.push(a);
      });
    });
    if (!accs.length) return "";
    accs.sort(function (a, b) { return a.localeCompare(b, "id"); });

    var head = "<thead><tr><th class='sk'>Akun</th>" +
      rows.map(function (x) { return "<th class='n'>" + esc(x.nama) + "</th>"; }).join("") +
      "<th class='n tc'>Total</th></tr></thead>";

    var bodyRows = accs.map(function (a) {
      var rowSum = 0;
      var cells = rows.map(function (x) {
        var i = x.cur ? x.r.data.accN.indexOf(a) : -1;
        var v = i === -1 ? null : x.cur.vals[i];
        var isZero = v === null || Math.abs(v) < 0.005;
        if (!isZero) rowSum += v;
        return "<td class='n" + (!isZero && v < -0.005 ? " neg" : "") + "'>" +
          (isZero ? "-" : esc(fmt(v))) + "</td>";
      }).join("");
      return "<tr><td class='sk' title='" + esc(a) + "'>" + esc(a) + "</td>" + cells +
        "<td class='n tc" + (rowSum < -0.005 ? " neg" : "") + "'>" + (Math.abs(rowSum) < 0.005 ? "-" : esc(fmt(rowSum))) + "</td></tr>";
    }).join("");

    var totCells = rows.map(function (x) {
      var v = x.cur ? x.cur.total : 0;
      return "<td class='n" + (v < -0.005 ? " neg" : "") + "'>" + esc(fmt(v)) + "</td>";
    }).join("");

    var grand = rows.reduce(function (a, x) { return a + (x.cur ? x.cur.total : 0); }, 0);
    totCells += "<td class='n tc" + (grand < -0.005 ? " neg" : "") + "'>" + esc(fmt(grand)) + "</td>";

    var body = "<tbody>" + bodyRows + "<tr class='tot'><td class='sk'>Total</td>" + totCells + "</tr></tbody>";

    return "<details class='bdetails'><summary>Rincian per kas/bank (" + accs.length + " akun)</summary>" +
      "<div class='bscroll'><table class='bdet'>" + head + body + "</table></div></details>";
  }

  function renderOutlet(r, range, ctx) {
    var m = range.to;
    var title = "<div style='padding:12px 14px 4px;font-size:15px;font-weight:700;color:#1d3b53;'>" + esc(r.nama) + "</div>" +
      "<div style='padding:0 14px 10px;font-size:12px;color:#7f8c99;'>" + esc(ctx.akunLabel) + " · " + esc(periodeText(range)) + " " + ctx.year + "</div>";
    if (r.error) {
      return title + "<div style='padding:0 14px 16px;color:#c0392b;font-size:13px;'>Gagal memuat saldo untuk outlet ini.</div>";
    }
    var d = r.data;
    var mons = d ? d.months.filter(function (mo) { return inRange(mo, range); }) : [];
    if (!d || !mons.length) {
      return title + "<div style='padding:0 14px 16px;color:#666;font-size:13px;'>Data saldo tidak ditemukan.</div>";
    }

    var keep = [];
    d.accN.forEach(function (_, i) {
      if (mons.some(function (mo) { return Math.abs(mo.vals[i]) > 0.005; })) keep.push(i);
    });
    var hidden = d.accN.length - keep.length;
    var showTot = keep.length > 1;

    function cc(mo) { return +mo.no === +m ? " cc" : ""; }
    function prevMo(mo) {
      return d.months.filter(function (x) { return +x.no === +mo.no - 1; })[0] || null;
    }
    // Perubahan bulan ke bulan (MoM) terhadap saldo bulan sebelumnya.
    function mom(v, pv) {
      if (pv === null || pv === undefined) return "<span class='mom'>–</span>";
      if (Math.abs(pv) < 0.005) return "<span class='mom'>" + (Math.abs(v) < 0.005 ? "0.0%" : "baru") + "</span>";
      var p = (v - pv) / Math.abs(pv) * 100;
      if (Math.abs(p) < 0.05) return "<span class='mom'>0.0%</span>";
      return "<span class='mom " + (p > 0 ? "up" : "dn") + "'>" + (p > 0 ? "▲ +" : "▼ ") + p.toFixed(1) + "%</span>";
    }
    function nc(v, mo, extra, isTotalRow, i) {
      var pct = isTotalRow
        ? (Math.abs(mo.total) < 0.005 ? "0.0%" : "100.0%")
        : fmtPct(v, mo.total);
      return "<td class='num" + (v < -0.005 ? " neg" : "") + (extra || "") + "'>" +
        esc(fmt(v)) + "<span class='pct'>(" + esc(pct) + ")</span>" +
        mom(v, (function () { var pm = prevMo(mo); return pm ? (isTotalRow ? pm.total : pm.vals[i]) : null; })()) + "</td>";
    }

    var thead = "<thead><tr><th class='sk'>Akun</th>" +
      mons.map(function (mo) {
        return "<th class='num" + cc(mo) + "'>" + esc(BULAN[mo.no - 1] || mo.bulan) + "</th>";
      }).join("") +
      "<th class='num tc'>Total</th></tr></thead>";

    function tcell(v) {
      return "<td class='num tc" + (v < -0.005 ? " neg" : "") + "'>" + (Math.abs(v) < 0.005 ? "-" : esc(fmt(v))) + "</td>";
    }
    var tbody = "<tbody>" + keep.map(function (i) {
      var sum = mons.reduce(function (a, mo) { return a + mo.vals[i]; }, 0);
      return "<tr><td class='sk' title='" + esc(d.accN[i]) + "'>" + esc(d.accN[i]) + "</td>" +
        mons.map(function (mo) { return nc(mo.vals[i], mo, cc(mo), false, i); }).join("") +
        tcell(sum) + "</tr>";
    }).join("");

    if (showTot) {
      tbody += "<tr class='key'><td class='sk'>Total</td>" +
        mons.map(function (mo) { return nc(mo.total, mo, cc(mo), true); }).join("") +
        tcell(mons.reduce(function (a, mo) { return a + mo.total; }, 0)) + "</tr>";
    }
    tbody += "</tbody>";

    return title + "<div class='as-scroll'><table class='lr'>" + thead + tbody + "</table></div>" +
      (hidden > 0
        ? "<div style='padding:0 14px 6px;font-size:12px;color:#7f8c99;'>" + hidden + " kas/bank dengan saldo nol pada periode ini disembunyikan.</div>"
        : "") +
      "<div style='padding:0 14px 12px;font-size:12px;color:#7f8c99;'>(%) = porsi terhadap total outlet · ▲▼ = perubahan dari bulan sebelumnya.</div>";
  }

  function bindScroll(sc) {
    sc.addEventListener("scroll", function () {
      sc.classList.toggle("scrolled", sc.scrollLeft > 2);
    }, { passive: true });
  }

  function showTabs(results, body, getR, ctx) {
    body.innerHTML = "";
    var bar = document.createElement("div");
    bar.className = "atabbar";
    var panel = document.createElement("div");
    panel.style.cssText = "flex:1;overflow:auto;background:#fff;";

    var items = [];
    var active = null;

    function openResults() {
      return items.slice(1).map(function (it) { return it.result; });
    }

    function makeItem(nama, isHome, result) {
      var wrap = document.createElement("div");
      wrap.className = "atab";
      var t = document.createElement("button");
      t.type = "button";
      t.className = "atab-label";
      t.title = nama;
      var ico = document.createElement("i");
      ico.className = isHome ? "fa fa-home" : "fa fa-building-o";
      t.appendChild(ico);
      t.appendChild(document.createTextNode(nama));
      wrap.appendChild(t);
      var item = { el: wrap, result: result, home: isHome };
      item.render = isHome
        ? function () { return renderHome(openResults(), getR(), ctx); }
        : function () { return renderOutlet(result, getR(), ctx); };
      t.addEventListener("click", function () { select(item); });
      if (!isHome) {
        var x = document.createElement("button");
        x.type = "button";
        x.textContent = "×";
        x.title = "Tutup tab";
        x.className = "atab-x";
        x.addEventListener("click", function (e) { e.stopPropagation(); removeTab(item); });
        wrap.appendChild(x);
      }
      bar.appendChild(wrap);
      items.push(item);
      return item;
    }

    function select(item) {
      active = item;
      items.forEach(function (it) { it.el.classList.toggle("on", it === item); });
      panel.innerHTML = item.render();
      var sc = panel.querySelector(".as-scroll");
      if (sc) bindScroll(sc);
      if (item.el.scrollIntoView) item.el.scrollIntoView({ block: "nearest", inline: "nearest" });
    }

    function removeTab(item) {
      var idx = items.indexOf(item);
      if (idx === -1) return;
      items.splice(idx, 1);
      item.el.remove();
      if (active === item) select(items[Math.max(0, idx - 1)]);
      else if (active === items[0]) select(items[0]);
    }

    makeItem("Beranda", true, null);
    results.forEach(function (r) { makeItem(r.nama, false, r); });

    body.appendChild(bar);
    body.appendChild(panel);
    select(items[0]);
    return { refresh: function () { if (active) select(active); } };
  }

  // ---------- Kotak pilih outlet (multi) ----------

  function buildCombobox(state) {
    var wrap = document.createElement("div");
    wrap.style.cssText = "position:relative;flex:1;min-width:0;";

    var box = document.createElement("div");
    box.style.cssText = "display:flex;flex-wrap:nowrap;overflow-x:auto;overflow-y:hidden;gap:4px;align-items:center;min-height:26px;" +
      "padding:2px 5px;box-sizing:border-box;border:1px solid #c0c0c0;border-radius:4px;background:#fff;cursor:text;font-family:" + FF + ";font-size:13px;";

    var input = document.createElement("input");
    input.type = "text";
    input.placeholder = "Ketik atau pilih outlet…";
    input.autocomplete = "off";
    input.style.cssText = "flex:1;min-width:140px;border:0;outline:0;background:transparent;font-family:inherit;font-size:13px;line-height:19.5px;padding:0 2px;";
    box.appendChild(input);

    var list = document.createElement("div");
    list.style.cssText = "display:none;position:absolute;left:0;right:0;top:100%;margin-top:2px;max-height:240px;overflow-y:auto;" +
      "background:#fff;border:1px solid #ccc;border-radius:4px;box-shadow:0 6px 16px rgba(0,0,0,.15);z-index:5;";

    var active = -1, shown = [], CHIP_LIMIT = 3;

    function isSelected(o) {
      return state.selected.some(function (s) { return s.id === o.id; });
    }

    function makeChip(text, onRemove) {
      var chip = document.createElement("span");
      chip.className = "chip";
      chip.style.cssText = "display:inline-flex;align-items:center;gap:4px;background:#e8f4fd;color:#1d5f8a;border-radius:3px;padding:2px 4px 2px 8px;font-size:12px;font-weight:600;flex:0 0 auto;white-space:nowrap;";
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
          renderChips();
          render(input.value);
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
      if (isSelected(o)) state.selected = state.selected.filter(function (s) { return s.id !== o.id; });
      else state.selected.push(o);
      input.value = "";
      renderChips();
      render("");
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
      all.textContent = (allSelected ? "☑ " : "☐ ") + "Pilih semua (" + shown.length + ")";
      all.style.cssText = "padding:7px 10px;font-size:13px;cursor:pointer;font-weight:700;color:#369bd7;border-bottom:1px solid #e5ebf0;background:#f7fbfe;";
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
        renderChips();
        render("");
      });
      list.appendChild(all);

      shown.forEach(function (o, i) {
        var item = document.createElement("div");
        var sel = isSelected(o);
        item.textContent = (sel ? "☑ " : "☐ ") + o.nama;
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
    input.addEventListener("keydown", function (e) {
      if (list.style.display !== "block" && e.key !== "Enter") { render(input.value); open(); }
      if (e.key === "ArrowDown") {
        e.preventDefault(); active = Math.min(active + 1, shown.length - 1); highlight();
      } else if (e.key === "ArrowUp") {
        e.preventDefault(); active = Math.max(active - 1, 0); highlight();
      } else if (e.key === "Enter") {
        if (active >= 0 && shown[active]) { e.preventDefault(); toggle(shown[active]); }
      } else if (e.key === "Backspace" && !input.value && state.selected.length) {
        toggle(state.selected[state.selected.length - 1]);
      }
    });

    wrap.appendChild(box);
    wrap.appendChild(list);
    return { el: wrap, input: input, render: function () { renderChips(); render(input.value); } };
  }

  // ---------- Panel ----------

  function selectEl(options, value, minW) {
    var el = document.createElement("select");
    el.style.cssText = "height:26px;min-width:" + (minW || 110) + "px;max-width:260px;padding:2px 6px;border:1px solid #c0c0c0;border-radius:4px;background:#fff;color:#333;font-family:" + FF + ";font-size:13px;";
    options.forEach(function (o) {
      var opt = document.createElement("option");
      opt.value = o.value;
      opt.textContent = o.label;
      if (String(o.value) === String(value)) opt.selected = true;
      el.appendChild(opt);
    });
    return el;
  }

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

  function mountHost() {
    var host = document.getElementById(HOST_ID);
    if (host) return host;
    var anchor = document.getElementById("ajax_target");
    if (!anchor || !anchor.parentNode) return null;
    host = document.createElement("div");
    host.id = HOST_ID;
    host.className = "as";
    host.style.cssText = "margin:12px 0;background:#fff;border:1px solid #dde4ea;border-radius:8px;display:flex;flex-direction:column;";
    anchor.parentNode.insertBefore(host, anchor.nextSibling);
    return host;
  }

  function openPanel() {
    var accs = accountOptions();
    if (!accs) return false;
    var host = mountHost();
    if (!host) return false;
    host.innerHTML = "";

    var state = { outlets: [], selected: [], ctl: null };

    var style = document.createElement("style");
    style.textContent = CSS;
    host.appendChild(style);

    var yo = yearOptions();
    var now = new Date();
    var akunSel = selectEl(accs, accs[0].value, 200);
    var yearSel = selectEl(yo.years.map(function (y) { return { value: y, label: String(y) }; }), yo.def, 90);
    var monthOpts = BULAN.map(function (n, i) { return { value: i + 1, label: n }; });
    var dariSel = selectEl(monthOpts, 1, 120);
    var sampaiSel = selectEl(monthOpts, yo.def === now.getFullYear() ? now.getMonth() + 1 : 12, 120);
    function getRange() { return { from: +dariSel.value, to: +sampaiSel.value }; }

    var head = document.createElement("div");
    head.style.cssText = "background:#369bd7;color:#fff;padding:10px 14px;font-weight:700;border-radius:8px 8px 0 0;" +
      "display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;";
    head.innerHTML = "<span>Audit Saldo</span>";
    var filters = document.createElement("div");
    filters.style.cssText = "display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;justify-content:flex-end;font-size:13px;font-weight:400;color:#fff;";
    filters.appendChild(field("Akun", akunSel));
    filters.appendChild(field("Tahun", yearSel));
    filters.appendChild(field("Dari Bulan", dariSel));
    filters.appendChild(field("Sampai Bulan", sampaiSel));
    head.appendChild(filters);
    host.appendChild(head);

    head.style.position = "sticky";
    head.style.zIndex = "20";
    head.style.boxShadow = "0 2px 6px rgba(0,0,0,.18)";
    function stickTop() {
      var bottom = 0;
      var els = document.elementsFromPoint(Math.floor(window.innerWidth / 2), 4);
      els.forEach(function (el) {
        if (host.contains(el)) return;
        for (var p = el; p && p !== document.documentElement; p = p.parentElement) {
          var pos = getComputedStyle(p).position;
          if (pos === "fixed" || pos === "sticky") {
            bottom = Math.max(bottom, p.getBoundingClientRect().bottom);
            break;
          }
        }
      });
      head.style.top = Math.max(0, Math.round(bottom)) + "px";
    }
    stickTop();
    window.addEventListener("resize", stickTop);
    window.addEventListener("scroll", stickTop, { passive: true });

    var pick = document.createElement("div");
    pick.style.cssText = "padding:12px 14px;border-bottom:1px solid #eee;";
    var row = document.createElement("div");
    row.style.cssText = "display:flex;gap:8px;align-items:flex-start;";
    var combo = buildCombobox(state);
    var btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "Ambil Saldo";
    btn.style.cssText = "background:#3fa0d9;color:#fff;border:0;border-radius:4px;height:28px;padding:0 14px;cursor:pointer;font-weight:700;font-family:" + FF + ";font-size:13px;white-space:nowrap;";
    row.appendChild(combo.el);
    row.appendChild(btn);
    pick.appendChild(row);
    host.appendChild(pick);

    var area = document.createElement("div");
    area.style.cssText = "display:flex;flex-direction:column;";
    area.innerHTML = "<p style='padding:14px;color:#666;font-size:13px;'>Pilih satu atau lebih outlet, lalu klik \"Ambil Saldo\".</p>";
    host.appendChild(area);

    // Jaga urutan rentang (dari <= sampai), lalu render ulang tanpa memuat data lagi.
    function onRangeChange(changed) {
      var r = getRange();
      if (r.from > r.to) {
        if (changed === "dari") sampaiSel.value = String(r.from);
        else dariSel.value = String(r.to);
      }
      if (state.ctl) state.ctl.refresh();
    }
    dariSel.addEventListener("change", function () { onRangeChange("dari"); });
    sampaiSel.addEventListener("change", function () { onRangeChange("sampai"); });

    btn.addEventListener("click", function () {
      if (!state.selected.length) {
        area.innerHTML = "<p style='padding:14px;color:#c0392b;font-size:13px;'>Pilih minimal satu outlet terlebih dahulu.</p>";
        return;
      }
      var meta = document.querySelector('meta[name="csrf-token"]');
      var token = meta ? meta.getAttribute("content") : "";
      if (!token) {
        var inp = document.querySelector('input[name="authenticity_token"]');
        token = inp ? inp.value : "";
      }
      var akun = akunSel.value;
      var ctx = { akunLabel: akunSel.options[akunSel.selectedIndex].textContent, year: +yearSel.value };
      var list = state.selected.slice();
      var total = list.length, done = 0;

      btn.disabled = true;
      btn.textContent = "Memuat…";
      area.innerHTML = "<div style='padding:14px 16px;'>" +
        "<div class='as-prog-l' style='font-size:13px;color:#4a5a68;margin-bottom:8px;'>Memuat saldo 0 / " + total + " outlet… (0%)</div>" +
        "<div style='height:10px;background:#f0f4f8;border-radius:5px;overflow:hidden;'>" +
        "<div class='as-prog-f' style='height:100%;width:0%;background:#3fa0d9;border-radius:5px;transition:width .2s;'></div></div></div>";
      var label = area.querySelector(".as-prog-l");
      var fill = area.querySelector(".as-prog-f");

      pool(list, CONCURRENCY, function (o) {
        return fetchOne(o, akun, ctx.year, token).then(function (res) {
          done++;
          var pct = Math.round(done / total * 100);
          if (label) label.textContent = "Memuat saldo " + done + " / " + total + " outlet… (" + pct + "%)";
          if (fill) fill.style.width = pct + "%";
          return res;
        });
      }).then(function (results) {
        btn.disabled = false;
        btn.textContent = "Ambil Saldo";
        state.ctl = showTabs(results, area, getRange, ctx);
      });
    });

    loadOutlets().then(function (outlets) {
      state.outlets = outlets;
      combo.render();
    }).catch(function () {
      combo.input.placeholder = "Gagal memuat outlet";
    });
    return true;
  }

  // ====== HAK AKSES (JSON) ======
  // public  = semua user. private = hanya role yang punya fitur itu ("*" = semua fitur).
  // Fitur private: auditSaldo (panel Audit Saldo). Hanya tampilan, bukan pengamanan (server tetap memeriksa).
  // Nama dicocokkan dengan #info_kasir sebagai kata utuh (tanpa membedakan huruf besar/kecil).
  var AKSES_JSON = `{
    "public": [],
    "private": ["auditSaldo"],
    "role": {
      "pusat": {
        "nama": ["SURYO", "SENTOT", "MANAJEMEN", "MANAJEMENT", "WIWIT", "ISA", "SILVI", "CEO TIMORITEL", "OWNER"],
        "fitur": ["*"]
      }
    }
  }`;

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
      console.error("[auditsaldo.js] AKSES_JSON tidak valid -> akses ditutup:", err.message);
      return { pub: [], role: [] };
    }
  }

  // Pencocokan kata utuh: "ISA" cocok dengan "ISA RAHMA", tidak dengan "LISA" atau "ISAAC".
  function kata(s) {
    return " " + String(s == null ? "" : s).replace(/[^0-9a-z]+/gi, " ").trim().toLowerCase() + " ";
  }

  // true = boleh, false = tidak boleh, null = nama user belum terbaca
  function cekAkses(fitur) {
    var ak = bacaAkses();
    if (ak.pub.indexOf(fitur) !== -1) return true;
    var el = document.getElementById("info_kasir");
    var nama = el ? kata(el.textContent) : "";
    if (!nama.trim()) return null;
    return ak.role.some(function (r) {
      var punya = r.fitur.indexOf("*") !== -1 || r.fitur.indexOf(fitur) !== -1;
      return punya && r.nama.some(function (u) { u = kata(u); return u.trim() !== "" && nama.indexOf(u) !== -1; });
    });
  }

  function coba() {
    var izin = cekAkses("auditSaldo");
    if (izin === null) return false;   // belum terbaca: ulangi
    if (izin === false) return true;   // tidak berhak: selesai tanpa panel
    return openPanel();
  }

  window.__auditSaldoTimer && clearInterval(window.__auditSaldoTimer);
  if (!coba()) {
    var tries = 0;
    window.__auditSaldoTimer = setInterval(function () {
      tries++;
      if (coba() || tries >= 60) clearInterval(window.__auditSaldoTimer);
    }, 500);
  }
})();