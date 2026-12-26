/* Canada Prime Job · idiomas PT / EN / ES
   - Escolhe o idioma: ?lang= > escolha salva > idioma do navegador (pt/es) > país do visitante (Cloudflare /cdn-cgi/trace, 1x) > inglês.
   - Traduz o texto da página e tudo que o JS gerar depois (MutationObserver), usando window.CPJ_I18N_DICT (i18n-dict.js).
   - Texto que não está no dicionário fica em português; nada quebra.
   - Carregar no <head>, SEM defer/async, para traduzir antes da primeira pintura. */
(function () {
  'use strict';
  var LANGS = ['pt', 'en', 'es'];
  var KEY = 'cpj-lang', GEO = 'cpj-geo';
  var PT_C = 'BR PT AO MZ CV GW ST TL'.split(' ');
  var ES_C = 'ES MX AR CO CL PE VE EC GT CU BO DO HN PY SV NI CR PA UY PR GQ'.split(' ');
  var me = document.currentScript;
  var ver = me && me.src ? (me.src.match(/\?.*$/) || [''])[0] : ''; // a versão do i18n.js vale também para o dicionário
  var base = me && me.src ? me.src.replace(/i18n\.js(\?.*)?$/, '') : 'js/';
  var ls = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
             set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };

  function byCountry(c) { return !c ? null : PT_C.indexOf(c) >= 0 ? 'pt' : ES_C.indexOf(c) >= 0 ? 'es' : 'en'; }
  function browserLang() {
    var l = (navigator.languages && navigator.languages[0]) || navigator.language || '';
    l = l.slice(0, 2).toLowerCase();
    return l === 'pt' || l === 'es' ? l : null;
  }
  var q = (location.search.match(/[?&]lang=(pt|en|es)\b/) || [])[1];
  if (q) ls.set(KEY, q);
  var saved = ls.get(KEY);
  /* primeira visita, navegador fora de pt/es: pergunta o país ao Cloudflare (uma vez só, fica salvo) */
  if (!saved && !browserLang() && !ls.get(GEO)) {
    try {
      var x = new XMLHttpRequest(); x.open('GET', '/cdn-cgi/trace', false); x.send();
      var cc = x.status === 200 && (x.responseText.match(/^loc=([A-Z]{2})$/m) || [])[1];
      ls.set(GEO, cc || 'XX');
    } catch (e) { ls.set(GEO, 'XX'); }
  }
  var geo = ls.get(GEO);
  var lang = saved || browserLang() || (geo && geo !== 'XX' ? byCountry(geo) : null) || 'en';

  /* ---------- dicionário ---------- */
  var EX = null, NUM = null, WILD = null, idx = 0;
  function norm(s) { return s.replace(/\s+/g, ' ').trim(); }
  var NRE = /\d+(?:[.,]\d+)*/g;
  function index() {
    var D = window.CPJ_I18N_DICT; if (!D || EX) return !!EX;
    EX = {}; NUM = {}; WILD = [];
    for (var k in D) {
      EX[k] = D[k];
      if (k.indexOf('{}') >= 0) {
        var re = '^' + k.split('{}').map(function (p) { return p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('(.*?)') + '$';
        WILD.push([new RegExp(re), D[k]]);
      } else if (/\d/.test(k)) NUM[k.replace(NRE, '#')] = D[k];
    }
    WILD.sort(function (a, b) { return b[0].source.length - a[0].source.length; });
    return true;
  }
  function fmtNum(n) {
    if (lang !== 'en') return n;
    return n.replace(/[.,]/g, function (c) { return c === '.' ? ',' : '.'; });
  }
  function lookup(t) {
    var e = EX[t]; if (e) return e[idx];
    if (/\d/.test(t)) {
      var nums = t.match(NRE), k = t.replace(NRE, '#'), n = NUM[k];
      if (n) { var i = 0, out = n[idx].replace(NRE, function () { return '\u0000'; });
        return out.replace(/\u0000/g, function () { return fmtNum(nums[i++] || ''); }); }
    }
    for (var j = 0; j < WILD.length; j++) {
      var m = t.match(WILD[j][0]);
      if (m) { var g = 1; return WILD[j][1][idx].replace(/\{\}/g, function () {
        var v = m[g++] || ''; if (/^[\d.,\s]+$/.test(v)) return fmtNum(v); var vt = norm(v), tv = vt && vt.length < t.length ? lookup(vt) : null; return tv != null ? v.replace(vt, function () { return tv; }) : v; }); }
    }
    if (lang === 'en' && /\d[.,]\d/.test(t) && /^[\s\d.,%+\-·/:()$R€A-Z]*$/.test(t)) return t.replace(NRE, fmtNum);
    return null;
  }
  function tr(s) {
    if (lang === 'pt' || !s || !EX) return null;
    var t = norm(s); if (!t || !/[A-Za-zÀ-ú\d]/.test(t)) return null;
    var r = lookup(t); if (r == null || r === t) return null;
    var lead = s.match(/^\s*/)[0], trail = s.match(/\s*$/)[0];
    return lead + r + trail;
  }

  /* ---------- aplicar no DOM ---------- */
  var SKIP = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1, CODE: 1, PRE: 1 };
  var ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  var busy = false;
  function skipEl(el) { return !el || SKIP[el.tagName] || (el.closest && el.closest('[translate="no"],.notranslate,[contenteditable]')); }
  function doText(n) {
    if (skipEl(n.parentElement)) return;
    var cur = n.nodeValue;
    if (n.__cpjOut !== undefined && cur === n.__cpjOut) { /* já traduzido */ }
    else { n.__cpjPt = cur; }
    var src = n.__cpjPt, r = lang === 'pt' ? null : tr(src), want = r == null ? src : r;
    if (want !== cur) { n.nodeValue = want; }
    n.__cpjOut = want;
  }
  function doAttrs(el) {
    if (!el.getAttribute || skipEl(el)) return;
    var store = el.__cpjA || (el.__cpjA = {});
    for (var i = 0; i < ATTRS.length; i++) {
      var a = ATTRS[i], v = el.getAttribute(a); if (v == null) continue;
      var rec = store[a];
      if (!rec || v !== rec.out) rec = store[a] = { pt: v };
      var r = lang === 'pt' ? null : tr(rec.pt), want = r == null ? rec.pt : r;
      if (want !== v) el.setAttribute(a, want);
      rec.out = want;
    }
    if (el.tagName === 'INPUT' && /^(button|submit)$/i.test(el.type)) {
      var r2 = el.__cpjV; if (!r2 || el.value !== r2.out) r2 = el.__cpjV = { pt: el.value };
      var t2 = lang === 'pt' ? null : tr(r2.pt); el.value = t2 == null ? r2.pt : t2; r2.out = el.value;
    }
    if (el.tagName === 'META' && /^(description|og:title|og:description)$/.test(el.getAttribute('name') || el.getAttribute('property') || '')) {
      var r3 = el.__cpjC; var c = el.getAttribute('content') || '';
      if (!r3 || c !== r3.out) r3 = el.__cpjC = { pt: c };
      var t3 = lang === 'pt' ? null : tr(r3.pt); var w3 = t3 == null ? r3.pt : t3; if (w3 !== c) el.setAttribute('content', w3); r3.out = w3;
    }
    if (lang !== 'pt') ebLink(el);
  }
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { doText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    if (root.nodeType === 1) { if (SKIP[root.tagName]) return; doAttrs(root); }
    var w = document.createTreeWalker(root, 5, null), n;
    while ((n = w.nextNode())) { if (n.nodeType === 3) doText(n); else doAttrs(n); }
  }
  function applyAll() {
    busy = true;
    document.documentElement.lang = lang === 'pt' ? 'pt-BR' : lang;
    walk(document.documentElement);
    busy = false;
    markMenu();
  }

  /* ---------- e-books traduzidos (ler/<id>/<lang>/ e files/<id>.<lang>.pdf) ---------- */
  var EBOK = {};
  function probe(url, cb) {
    if (EBOK[url] !== undefined) return cb(EBOK[url]);
    fetch(url, { method: 'HEAD', cache: 'no-store' }).then(function (r) { EBOK[url] = r.ok; cb(r.ok); }, function () { EBOK[url] = false; cb(false); });
  }
  function ebLink(el) {
    var t = el.tagName, a = t === 'IFRAME' ? 'src' : t === 'A' ? 'href' : null; if (!a) return;
    var v = el.getAttribute(a); if (!v) return;
    var m = v.match(/^(.*\bler\/[\w-]+\/)(?:index\.html)?(#.*)?$/), alt;
    if (m) alt = m[1] + lang + '/' + (m[2] || '');
    else if ((m = v.match(/^(.*\bfiles\/[\w-]+)\.pdf(#.*)?$/))) alt = m[1] + '.' + lang + '.pdf' + (m[2] || '');
    if (!alt) return;
    var test = alt.replace(/#.*$/, '');
    probe(new URL(test, location.href).href, function (ok) {
      if (ok && el.getAttribute(a) === v) { busy = true; el.setAttribute(a, alt); busy = false; }
    });
  }

  /* PDFs abertos por JS (window.open / fetch) */
  function ebUrl(u) {
    if (lang === 'pt' || typeof u !== 'string') return u;
    var m = u.match(/^(.*\bfiles\/[\w-]+)\.pdf(#.*)?$/);
    return m ? m[1] + '.' + lang + '.pdf' + (m[2] || '') : u;
  }
  var _open = window.open;
  window.open = function (u) { var a = [].slice.call(arguments); a[0] = ebUrl(u); return _open.apply(window, a); };
  if (window.fetch) {
    var _fetch = window.fetch;
    window.fetch = function (u, o) {
      var t = ebUrl(u);
      if (t === u) return _fetch.apply(window, arguments);
      return _fetch(t, o).then(function (r) { return r.ok ? r : _fetch(u, o); }, function () { return _fetch(u, o); });
    };
  }

  /* ---------- observador ---------- */
  var mo = new MutationObserver(function (list) {
    if (busy || !EX && lang !== 'pt') return;
    busy = true;
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      if (r.type === 'childList') { for (var j = 0; j < r.addedNodes.length; j++) walk(r.addedNodes[j]); }
      else if (r.type === 'characterData') doText(r.target);
      else if (r.type === 'attributes') doAttrs(r.target);
    }
    busy = false;
  });
  function observe() {
    mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true,
      attributeFilter: ATTRS.concat(['value', 'content', 'src', 'href']) });
  }

  /* ---------- seletor de idioma ---------- */
  var LBL = { pt: 'Português', en: 'English', es: 'Español' };
  var menuEl = null;
  function css() {
    var s = document.createElement('style');
    s.textContent = '.cpj-lang{position:relative;display:inline-flex;flex:none;font:600 13px/1 Inter,system-ui,sans-serif;z-index:60}' +
      '.cpj-lang>button{display:inline-flex;align-items:center;gap:6px;height:38px;padding:0 12px;border-radius:999px;border:1px solid color-mix(in srgb,currentColor 30%,transparent);background:color-mix(in srgb,currentColor 8%,transparent);color:inherit;font:inherit;cursor:pointer;letter-spacing:.04em}' +
      '.cpj-lang>button:hover{background:color-mix(in srgb,currentColor 16%,transparent)}.cpj-lang svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.8}' +
      '.cpj-lang ul{position:absolute;right:0;top:calc(100% + 8px);margin:0;padding:6px;list-style:none;background:#1d1819;border:1px solid #30282a;border-radius:14px;box-shadow:0 18px 40px rgba(0,0,0,.35);min-width:150px;opacity:0;transform:translateY(-6px);pointer-events:none;transition:opacity .2s,transform .2s}' +
      '.cpj-lang.open ul{opacity:1;transform:none;pointer-events:auto}' +
      '.cpj-lang li button{display:flex;width:100%;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border:0;border-radius:9px;background:none;color:#f7f1f1;font:500 14px Inter,system-ui,sans-serif;cursor:pointer;text-align:left}' +
      '.cpj-lang li button:hover{background:#2a2324}.cpj-lang li button[aria-current=true]{color:#ff4a66;font-weight:700}' +
      '.cpj-lang li button small{opacity:.55;font-size:11px;letter-spacing:.06em}' +
      '.cpj-lang.float{position:fixed;left:14px;bottom:14px}.cpj-lang.float ul{left:0;right:auto}.cpj-lang.float>button{background:rgba(15,12,13,.82);color:#fff;backdrop-filter:blur(8px)}' +
      '.cpj-lang.up ul{top:auto;bottom:calc(100% + 8px)}.cpj-lang-foot{grid-column:1/-1;display:flex;margin-top:18px}' +
      '.cpj-lang.compact>button{width:40px;height:40px;padding:0;justify-content:center;font-size:12px}.cpj-lang.compact svg{display:none}' +
      '#nav .links a{white-space:nowrap}' +
      '.cpj-lang.in-ann{position:absolute;right:10px;top:4px;z-index:40;display:none}.cpj-lang.in-ann>button{width:auto;height:30px;padding:0 9px;gap:4px;color:#fff;border-color:rgba(255,255,255,.55);background:rgba(0,0,0,.18);font-size:12px}.cpj-lang.in-ann>button::after{content:"";width:0;height:0;border-left:4px solid transparent;border-right:4px solid transparent;border-top:5px solid currentColor;margin-left:2px}' +
      '@media (max-width:760px){.cpj-lang.in-nav{display:none}.cpj-lang.in-ann{display:inline-flex}.ann{padding-right:64px!important;padding-left:12px!important}}';
    document.head.appendChild(s);
  }
  var menus = [];
  function markMenu() {
    menus.forEach(function (w) {
      w.querySelector('.cpj-l-c').textContent = lang.toUpperCase();
      [].forEach.call(w.querySelectorAll('li button'), function (b) { b.setAttribute('aria-current', b.dataset.l === lang); });
      w.firstChild.setAttribute('aria-label', { pt: 'Idioma', en: 'Language', es: 'Idioma' }[lang] + ': ' + LBL[lang]);
    });
  }
  function makeMenu(extra) {
    var w = document.createElement('div'); w.className = 'cpj-lang notranslate ' + (extra || ''); w.setAttribute('translate', 'no');
    w.innerHTML = '<button type="button" aria-haspopup="true" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/></svg><span class="cpj-l-c"></span></button><ul role="menu">' +
      LANGS.map(function (l) { return '<li><button type="button" role="menuitem" data-l="' + l + '">' + LBL[l] + '<small>' + l.toUpperCase() + '</small></button></li>'; }).join('') + '</ul>';
    var btn = w.firstChild;
    btn.addEventListener('click', function (e) { e.stopPropagation(); menus.forEach(function (o) { if (o !== w) o.classList.remove('open'); }); var o = w.classList.toggle('open'); btn.setAttribute('aria-expanded', o); });
    w.querySelector('ul').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-l]'); if (!b) return;
      w.classList.remove('open'); if (b.dataset.l === lang) return; ls.set(KEY, b.dataset.l);
      var u = new URL(location.href); u.searchParams.delete('lang'); location.replace(u.href);
    });
    menus.push(w);
    return w;
  }
  function mountMenu() {
    if (menus.length || window.CPJ_I18N_NOMENU) return;
    css();
    document.addEventListener('click', function () { menus.forEach(function (w) { w.classList.remove('open'); w.firstChild.setAttribute('aria-expanded', false); }); });
    var custom = document.querySelectorAll('[data-cpj-lang]');
    if (custom.length) { [].forEach.call(custom, function (h) { h.appendChild(makeMenu(h.getAttribute('data-cpj-lang'))); }); }
    else {
      var lb = document.getElementById('loginbtn'), app = document.querySelector('header.top'), ft = document.querySelector('footer');
      if (app) { var xc = app.querySelector('#xpchip'); app.insertBefore(makeMenu('compact'), xc && xc.parentNode === app ? xc : null); }
      else if (lb && lb.parentNode && lb.offsetParent !== null) lb.parentNode.insertBefore(makeMenu('in-nav compact'), lb);
      var ann = document.querySelector('.ann');
      if (ann && !app) {
        var am = makeMenu('in-ann compact'); document.body.appendChild(am);
        var place = function () { am.style.top = Math.max(0, ann.offsetTop + (ann.offsetHeight - 30) / 2) + 'px'; };
        place(); window.addEventListener('resize', place); window.addEventListener('load', place);
      }
      if (ft) { var fw = ft.querySelector('.wrap') || ft; var box = document.createElement('div'); box.className = 'cpj-lang-foot'; box.appendChild(makeMenu('up')); fw.appendChild(box); }
      if (!menus.length) { document.body.appendChild(makeMenu('float up')); }
    }
    markMenu();
  }

  function setLang(l) {
    if (LANGS.indexOf(l) < 0) return;
    lang = l; idx = l === 'es' ? 1 : 0;
    window.CPJ_LANG = l;
    if (l === 'pt' || EX) { applyAll(); done(); return; }
    var s = document.createElement('script'); s.src = base + 'i18n-dict.js' + ver;
    s.onload = function () { index(); applyAll(); done(); };
    s.onerror = done;
    document.head.appendChild(s);
  }
  function done() {
    document.documentElement.classList.remove('cpj-i18n-wait');
    try { document.dispatchEvent(new CustomEvent('cpj:lang', { detail: lang })); } catch (e) {}
  }

  /* ---------- início ---------- */
  idx = lang === 'es' ? 1 : 0;
  window.CPJ_LANG = lang;
  window.CPJ_setLang = function (l) { if (LANGS.indexOf(l) < 0) return; ls.set(KEY, l); var u = new URL(location.href); u.searchParams.delete('lang'); location.replace(u.href); };
  window.CPJ_t = function (s) { return tr(s) || s; };
  document.documentElement.lang = lang === 'pt' ? 'pt-BR' : lang;
  if (lang !== 'pt') {
    var st = document.createElement('style');
    st.textContent = 'html.cpj-i18n-wait body{opacity:0!important}';
    document.head.appendChild(st);
    document.documentElement.classList.add('cpj-i18n-wait');
    setTimeout(done, 1500);
  }
  if (lang !== 'pt') {
    if (document.readyState === 'loading') {
      window.__cpjDictReady = function () { index(); };
      document.write('<script src="' + base + 'i18n-dict.js"><\/script><script>window.__cpjDictReady&&__cpjDictReady()<\/script>');
    }
  }
  function boot() {
    if (lang !== 'pt' && !window.CPJ_I18N_DICT) { setLang(lang); }
    else { index(); applyAll(); done(); }
    mountMenu();
  }
  observe();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

})();
