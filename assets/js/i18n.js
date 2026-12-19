/* MedicsConnect language layer. English is the source text in the app; this swaps in the chosen language as screens render.
   Dictionaries: assets/i18n/en.json (source list) + assets/i18n/<lang>.json (same order). Stored database values stay English. */
(function () {
  'use strict';
  var LANGS = [['en', 'English'], ['fr', 'Français'], ['es', 'Español'], ['pt', 'Português'], ['ar', 'العربية'], ['hi', 'हिन्दी'], ['zh', '中文'], ['de', 'Deutsch'], ['sw', 'Kiswahili'], ['ru', 'Русский']];
  var RTL = { ar: 1 }, LOCALE = { en: 'en', fr: 'fr', es: 'es', pt: 'pt', ar: 'ar', hi: 'hi', zh: 'zh-CN', de: 'de', sw: 'sw', ru: 'ru' };
  var FONT = { ar: 'Noto+Sans+Arabic:wght@400;500;700;800', hi: 'Noto+Sans+Devanagari:wght@400;500;700;800', zh: 'Noto+Sans+SC:wght@400;500;700;800' };
  var me = document.currentScript, base = me && me.src ? me.src.replace(/[^\/]*$/, '') : 'assets/js/', dir = base.replace(/js\/$/, 'i18n/');
  function pick() {
    try { var s = localStorage.getItem('mc_lang'); if (s && LOCALE[s]) return s; } catch (e) { }
    var n = String(navigator.language || 'en').slice(0, 2).toLowerCase(); return LOCALE[n] ? n : 'en';
  }
  var lang = pick(), DICT = {}, PATS = [], busy = false, mo = null, ready = false;
  var root = document.documentElement; root.lang = lang; root.dir = RTL[lang] ? 'rtl' : 'ltr';
  if (lang !== 'en') root.classList.add('i18n-wait');
  if (FONT[lang]) { var lk = document.createElement('link'); lk.rel = 'stylesheet'; lk.href = 'https://fonts.googleapis.com/css2?family=' + FONT[lang] + '&display=swap'; document.head.appendChild(lk); }

  var HAS = /[A-Za-z]/;
  function norm(s) { var i = 0; return s.replace(/\d+/g, function () { return '{' + (i++) + '}'; }); }
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function lookup(t) {
    if (DICT[t] != null) return DICT[t];
    var nums = t.match(/\d+/g);
    if (nums) { var k = norm(t); if (DICT[k] != null) return DICT[k].replace(/\{(\d+)\}/g, function (m, i) { return nums[+i] != null ? nums[+i] : m; }); }
    var cap = t.charAt(0).toUpperCase() + t.slice(1); if (cap !== t && DICT[cap] != null) return DICT[cap].charAt(0).toLowerCase() + DICT[cap].slice(1);
    for (var i = 0; i < PATS.length; i++) {
      var m = PATS[i].re.exec(t); if (m) { var out = PATS[i].tr; PATS[i].names.forEach(function (nm, j) { out = out.split('{' + nm + '}').join(tr(m[j + 1]) || m[j + 1]); }); return out; }
    }
    return null;
  }
  function tr(s) { var t = s.trim(); if (!t || !HAS.test(t)) return null; var r = lookup(t); return r == null ? null : s.replace(t, r); }

  var ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
  function skipText(n) { var p = n.parentNode; return !p || /^(SCRIPT|STYLE|TEXTAREA|NOSCRIPT|CODE)$/.test(p.nodeName) || (p.closest && p.closest('[data-noi18n]')); }
  function inlineKey(el) {
    if (!el.children || !el.children.length) return null; var ok = false;
    for (var i = 0; i < el.children.length; i++) { var n = el.children[i].nodeName; if (n === 'EM' || n === 'B' || n === 'STRONG') ok = true; else if (!/^(BR|SMALL)$/.test(n)) return null; }
    return ok ? el.innerHTML : null;
  }
  /* collect translatable units under a node (used by the translator and by the string crawler) */
  function units(node, fn) {
    if (node.nodeType === 3) { if (!skipText(node)) fn('t', node, node.nodeValue); return; }
    if (node.nodeType !== 1 || (node.closest && node.closest('[data-noi18n]'))) return;
    var els = [node].concat([].slice.call(node.querySelectorAll('*')));
    els.forEach(function (el) {
      var k = inlineKey(el); if (k) fn('h', el, k);
      ATTRS.forEach(function (a) { if (el.hasAttribute(a)) fn('a:' + a, el, el.getAttribute(a)); });
    });
    var w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, null), n;
    while ((n = w.nextNode())) { if (skipText(n)) continue; if (n.parentNode.__h) continue; fn('t', n, n.nodeValue); }
  }
  function translateNode(node) {
    if (lang === 'en' || !ready) return;
    units(node, function (type, el, val) {
      if (type === 'h') { var r = lookup(val.trim()); if (r != null) { el.innerHTML = r; el.__h = true; [].slice.call(el.querySelectorAll('*')).forEach(function (c) { c.__h = true; }); } return; }
      if (type === 't') { if (el.__done === val) return; var t = tr(val); if (t != null) { el.nodeValue = t; el.__done = t; } return; }
      var a = type.slice(2), t2 = tr(val); if (t2 != null) el.setAttribute(a, t2);
    });
  }

  /* switcher UI */
  function label() { return lang.toUpperCase(); }
  function inject() {
    ['.lnav__r', '.apptop', '.top__r'].forEach(function (sel) {
      var c = document.querySelector(sel); if (!c || c.querySelector('.langbtn')) return;
      var b = document.createElement('button'); b.type = 'button'; b.className = 'langbtn'; b.setAttribute('data-lang-open', ''); b.setAttribute('data-noi18n', ''); b.setAttribute('aria-label', 'Language'); b.innerHTML = '<i class="fa-solid fa-globe"></i><span>' + label() + '</span>';
      if (sel === '.apptop') c.insertBefore(b, c.querySelector('.coinchip')); else c.insertBefore(b, c.firstChild);
    });
  }
  function closeLang() { [].slice.call(document.querySelectorAll('.langsheet')).forEach(function (x) { x.remove(); }); }
  function openLang() {
    closeLang(); var el = document.createElement('div'); el.className = 'sheet langsheet'; el.setAttribute('data-noi18n', '');
    el.innerHTML = '<div class="sheet__bg" data-lang-close></div><div class="sheet__p"><i class="grab"></i><h3 style="margin-bottom:1rem"><i class="fa-solid fa-globe" style="color:var(--coral2)"></i> Language</h3><div class="langgrid">' + LANGS.map(function (l) { return '<button type="button" data-lang="' + l[0] + '" class="' + (l[0] === lang ? 'on' : '') + '"><span>' + l[1] + '</span>' + (l[0] === lang ? '<i class="fa-solid fa-check"></i>' : '') + '</button>'; }).join('') + '</div></div>';
    document.body.appendChild(el); requestAnimationFrame(function () { el.classList.add('open'); });
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-lang-open],[data-lang],[data-lang-close]'); if (!t) return;
    if (t.hasAttribute('data-lang-open')) return openLang();
    if (t.hasAttribute('data-lang-close')) return closeLang();
    var l = t.getAttribute('data-lang'); try { localStorage.setItem('mc_lang', l); } catch (x) { }
    if (l === lang) return closeLang(); location.reload();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeLang(); });

  function observe() { mo.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS }); }
  function start() {
    inject();
    if (lang === 'en') {
      // English needs no translating, but the globe button must still appear on screens the app renders later.
      mo = new MutationObserver(function () { if (busy) return; busy = true; mo.disconnect(); try { inject(); } finally { observe(); busy = false; } });
      observe(); window.I18N.ready = true; return;
    }
    mo = new MutationObserver(function (muts) {
      if (busy) return; busy = true; mo.disconnect();
      try { muts.forEach(function (m) { if (m.type === 'childList') m.addedNodes.forEach(translateNode); else if (m.type === 'characterData') translateNode(m.target); else if (m.target) translateNode(m.target); }); inject(); } finally { observe(); busy = false; }
    });
    Promise.all([fetch(dir + 'en.json?v=20261204a').then(function (r) { return r.json(); }), fetch(dir + lang + '.json?v=20261204a').then(function (r) { return r.json(); })]).then(function (r) {
      var src = r[0], tg = r[1];
      for (var i = 0; i < src.length; i++) {
        if (tg[i] == null || tg[i] === '') continue; var names = (src[i].match(/\{[a-z]+\}/g) || []).map(function (x) { return x.slice(1, -1); });
        if (names.length) { var re = '^' + esc(src[i]).replace(/\\\{[a-z]+\\\}/g, '(.+?)') + '$'; PATS.push({ re: new RegExp(re), names: names, tr: tg[i] }); } else DICT[src[i]] = tg[i];
      }
      ready = true; busy = true; translateNode(document.body); busy = false; observe(); window.I18N.ready = true; root.classList.remove('i18n-wait');
    }).catch(function () { root.classList.remove('i18n-wait'); });
    setTimeout(function () { root.classList.remove('i18n-wait'); }, 2500);
  }
  window.I18N = { t: function (s) { return lang !== 'en' && ready ? (tr(s) || s) : s; }, lang: lang, locale: LOCALE[lang], langs: LANGS, units: units, norm: norm, ready: false };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
