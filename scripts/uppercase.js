// ==UserScript==
// @name         ERZAP Uppercase Semua Input
// @namespace    partdistro.erzap
// @version      2.0.0
// @description  Semua input text & textarea otomatis HURUF BESAR saat diketik / paste
// @match        https://*.erzap.com/*
// @match        https://erzap.com/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  // Field yang dikecualikan (tambahkan sesuai kebutuhan): cocok ke id / name / class
  const EXCLUDE_PATTERN = /pass|email|e-mail|url|website|username|user_name|login|token|search|cari|captcha|kode_verif/i;

  function isTarget(el) {
    if (!el || !el.tagName) return false;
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

  // Tampilan huruf besar untuk semua field text (kecuali yang dikecualikan lewat atribut)
  const style = document.createElement('style');
  style.textContent = 'input[type="text"]:not([data-no-upper]), textarea:not([data-no-upper]) { text-transform: uppercase; }';
  document.head.appendChild(style);
})();
