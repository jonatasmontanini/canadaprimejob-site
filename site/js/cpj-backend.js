/* Canada Prime Job — liga o site ao Supabase (contas, progresso, leads e funil).
 * Coloque no <head> do index.html, ANTES do script principal:
 *   <script src="js/config.js"></script>
 *   <script src="js/cpj-backend.js"></script>
 * Sem config.js preenchido, nada muda: o site segue como protótipo.
 */
(function () {
  'use strict';
  var C = window.CPJ_CONFIG || {};
  var LIVE = !!(C.supabaseUrl && C.supabaseAnonKey && !/COLE_AQUI/.test(C.supabaseUrl + C.supabaseAnonKey));
  window.CPJ = { live: LIVE };
  if (!LIVE) return;

  var FN = C.supabaseUrl.replace(/\/$/, '') + '/functions/v1/lead';
  // chaves sincronizadas: as atuais e variações por e-book (ex.: cpj-read-wpg, cpj-ebquiz-wpg)
  var SYNC_RE = /^cpj-(done|read|ebquiz|rd2|qz2|cur|calc|quiz|fin|xp|perfil|buy|streak|fit|trilha)(-[a-z0-9-]{1,30})?$/;
  var isSync = function (k) { return SYNC_RE.test(k) };
  var isUnion = function (k) { return /^cpj-(done|read|ebquiz|buy|perfil|fit)/.test(k) };
  var syncKeys = function () { var o = []; for (var i = 0; i < ls.length; i++) { var k = ls.key(i); if (isSync(k)) o.push(k) } return o };
  var rawSet = Storage.prototype.setItem, rawGet = Storage.prototype.getItem, rawDel = Storage.prototype.removeItem;
  var ls = window.localStorage, ss = window.sessionStorage;
  var get = function (k, d) { try { var v = JSON.parse(rawGet.call(ls, k)); return v == null ? d : v } catch (e) { return d } };
  var put = function (k, v) { try { rawSet.call(ls, k, JSON.stringify(v)) } catch (e) {} };

  /* ---------- identidade anônima e UTM ---------- */
  var anon = rawGet.call(ls, 'cpjx-anon');
  if (!anon) { anon = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()); try { rawSet.call(ls, 'cpjx-anon', anon) } catch (e) {} }
  var q = new URLSearchParams(location.search), utm = get('cpjx-utm', {});
  ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'].forEach(function (k) { if (q.get(k)) utm[k] = q.get(k).slice(0, 120) });
  if (!utm.referrer && document.referrer && document.referrer.indexOf(location.host) < 0) utm.referrer = document.referrer.slice(0, 300);
  put('cpjx-utm', utm);
  // convite: ?ref=<codigo> (cpj_hash do e-mail de quem indicou) fica guardado até virar conta
  var REF = (q.get('ref') || '').toLowerCase().replace(/[^0-9a-z]/g, '').slice(0, 16);
  if (REF) put('cpj-ref', REF);

  /* ---------- Supabase (carregado sob demanda) ---------- */
  var sbP = import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm').then(function (m) {
    return m.createClient(C.supabaseUrl, C.supabaseAnonKey, { auth: { persistSession: true, detectSessionInUrl: true, flowType: 'pkce' } });
  });
  window.CPJ.sb = sbP; // usado por app/avisos.js (notificações)
  var session = null, profile = null;

  function track(nome, props) {
    sbP.then(function (sb) {
      return sb.from('events').insert({ nome: nome, anon_id: anon, user_id: session ? session.user.id : null, props: props || {}, pagina: location.pathname });
    }).catch(function () {});
  }
  window.CPJ.track = track;                                  // funil do diagnóstico (página inicial) e trilha (app)
  window.CPJ.entrar = function (email, nome) {               // link de acesso por e-mail, usado no fim do diagnóstico
    return sbP.then(function (sb) { return sb.auth.signInWithOtp({ email: email, options: { emailRedirectTo: location.origin + '/app/', data: { nome: nome, lang: (document.documentElement.lang || 'pt').slice(0, 2) } } }) });
  };
  // contexto de cada acesso (sem dados pessoais): origem, campanha, post, idioma, país aproximado pelo fuso e aparelho
  var TZ = { 'America/Sao_Paulo':'BR','America/Bahia':'BR','America/Fortaleza':'BR','America/Recife':'BR','America/Belem':'BR','America/Manaus':'BR','America/Cuiaba':'BR','America/Campo_Grande':'BR','America/Porto_Velho':'BR','America/Boa_Vista':'BR','America/Rio_Branco':'BR','America/Maceio':'BR','America/Araguaina':'BR','America/Santarem':'BR','America/Noronha':'BR',
    'America/Toronto':'CA','America/Vancouver':'CA','America/Winnipeg':'CA','America/Edmonton':'CA','America/Regina':'CA','America/Halifax':'CA','America/Moncton':'CA','America/St_Johns':'CA','America/Montreal':'CA',
    'Europe/Lisbon':'PT','America/New_York':'US','America/Chicago':'US','America/Denver':'US','America/Los_Angeles':'US','Europe/London':'GB','Europe/Dublin':'IE','Europe/Madrid':'ES','Europe/Paris':'FR','Europe/Berlin':'DE','Europe/Rome':'IT','Asia/Tokyo':'JP','Australia/Sydney':'AU','America/Argentina/Buenos_Aires':'AR','America/Santiago':'CL','America/Bogota':'CO','America/Mexico_City':'MX','America/Lima':'PE','America/Montevideo':'UY','America/Asuncion':'PY' };
  var tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '' } catch (e) {}
  var refHost = ''; try { refHost = utm.referrer ? new URL(utm.referrer).hostname.replace(/^www\./, '') : '' } catch (e) {}
  var ctxAcesso = {
    utm_source: utm.utm_source || '', utm_medium: utm.utm_medium || '', utm_campaign: (utm.utm_campaign || '').toLowerCase(), utm_content: utm.utm_content || '',
    ref: refHost, convite: REF || '', lang: (navigator.language || '').slice(0, 5), tz: tz, pais: TZ[tz] || (tz.split('/')[0] === 'America' ? 'Américas (outro)' : tz.split('/')[0] || ''),
    device: /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? 'celular' : 'computador', app: !!(window.matchMedia && matchMedia('(display-mode: standalone)').matches)
  };
  if (!ss.getItem('cpjx-visit')) { ss.setItem('cpjx-visit', '1'); track('visita', ctxAcesso) }
  if (!/\/admin\//.test(location.pathname)) track('pagina', Object.assign({ titulo: (document.title || '').slice(0, 80) }, ctxAcesso));

  /* ---------- contexto do último clique (cidade da escola etc.) ---------- */
  var ctx = {};
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target : e.target.parentElement; if (!t) return;
    var s = t.closest('[data-school]'); if (s) { ctx.cidade = s.dataset.city || ''; track('escola', { escola: s.dataset.school, cidade: s.dataset.city || '' }) }
    var d = t.closest('[data-dest]'); if (d) track('destino', { cidade: d.dataset.dest });
    var p = t.closest('[data-prog]'); if (p) track('programa', { programa: p.dataset.prog });
    if (t.closest('[data-course],[data-wait]')) track('curso', {});
    var af = t.closest('a[href*="hotmart.com"]');
    if (af) { var u = af.getAttribute('href') || '', m = /[?&]sck=[^&]*_([0-9A-Za-z]+)/.exec(u) || /[?&]off=([^&]+)/.exec(u);
      var cid = String(af.dataset.buy || af.dataset.id || af.dataset.curso || (m && m[1]) || u.split('/').pop().split('?')[0]).slice(0, 40);
      var cc = ((window.CPJ_CURSOS && window.CPJ_CURSOS.CR) || []).filter(function (x) { return String(x.id) === cid })[0];
      track('afiliado', { curso: cid, nome: (cc ? cc.t : (af.dataset.nome || af.textContent || '')).trim().slice(0, 80) }) }
    var pf = t.closest('[data-pdf]'); if (pf) track('pdf', { ebook: (pf.dataset.pdf && pf.dataset.pdf !== '1') ? pf.dataset.pdf : (pf.dataset.book || 'visto') });
  }, true);

  /* ---------- envio de leads ---------- */
  function sendLead(l) {
    var body = Object.assign({}, utm, {
      email: l.email, nome: l.nome || '', whatsapp: l.whats || '', momento: l.momento || '',
      origem: l.origem || 'site', cidade: ctx.cidade || '', consentimento: true, anon_id: anon, site: '', ref: get('cpj-ref', '') || ''
    });
    return fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: C.supabaseAnonKey }, body: JSON.stringify(body), keepalive: true })
      .then(function (r) { return r.json() }).catch(function () { return { ok: false } });
  }

  /* ---------- sincronização do progresso ---------- */
  var timers = {};
  function pushKey(k) {
    if (!session) return;
    clearTimeout(timers[k]);
    timers[k] = setTimeout(function () {
      sbP.then(function (sb) {
        sb.from('user_state').upsert({ user_id: session.user.id, chave: k, valor: get(k, {}), atualizado_em: new Date().toISOString() }).then(function () {});
        var x = typeof window.cpjXP === 'function' ? window.cpjXP() : null; // o site pode expor {xp, nivel}
        if (!x) { var ax = document.getElementById('a-xp'), al = document.getElementById('a-lvl'); var n = ax && parseInt(ax.textContent, 10); if (n >= 0) x = { xp: n, nivel: al ? al.textContent : '' } }
        if (x) sb.rpc('salvar_progresso', { p_xp: x.xp, p_nivel: x.nivel }).then(function () {});
      });
    }, 800);
  }

  Storage.prototype.setItem = function (k, v) {
    var before = (this === ls && k === 'cpj-leads') ? get('cpj-leads', []) : null;
    rawSet.call(this, k, v);
    if (this !== ls) return;
    if (k === 'cpj-leads') {
      var now = []; try { now = JSON.parse(v) || [] } catch (e) {}
      now.slice(before.length).forEach(function (l) { if (l && l.email && !l._srv) sendLead(l) });
    } else if (k === 'cpj-pop') { track('popup', {}) }
    else if (isSync(k)) {
      if (k === 'cpj-quiz') { try { if ((JSON.parse(v) || []).length) track('diagnostico', {}) } catch (e) {} }
      pushKey(k);
    }
  };

  function merge(k, local, remote) {
    if (/^cpj-(rd2|qz2)/.test(k)) { // { idDoEbook: {capitulo: 1} } -> une por e-book
      var o = {}, a = remote || {}, b = local || {};
      Object.keys(a).concat(Object.keys(b)).forEach(function (id) { o[id] = Object.assign({}, a[id] || {}, b[id] || {}) });
      return o;
    }
    if (k === 'cpj-buy') { // compra aprovada (st "ok", gravada pelo servidor) sempre vence
      var ob = Object.assign({}, remote || {}, local || {});
      Object.keys(remote || {}).forEach(function (id) { if (remote[id] && remote[id].st === 'ok') ob[id] = remote[id] });
      return ob;
    }
    if (isUnion(k)) return Object.assign({}, remote || {}, local || {});
    var empty = function (x) { return x == null || (Array.isArray(x) ? !x.length : typeof x === 'object' && !Object.keys(x).length) };
    return empty(local) ? remote : local;
  }

  async function onSession(s) {
    session = s; if (!s) return;
    var sb = await sbP, uid = s.user.id;
    var pr = await sb.from('profiles').select('nome,email,is_admin,xp,nivel').eq('id', uid).maybeSingle();
    profile = pr.data || { nome: (s.user.user_metadata || {}).nome || s.user.email.split('@')[0], email: s.user.email };
    put('cpj-user', { nome: profile.nome || profile.email.split('@')[0], email: profile.email });

    var st = await sb.from('user_state').select('chave,valor').eq('user_id', uid);
    var remote = {}; (st.data || []).forEach(function (r) { remote[r.chave] = r.valor });
    var changed = false, mudou = {};
    var dn = get('cpj-done', {}); if (!dn.login) { dn.login = 1; put('cpj-done', dn); mudou['cpj-done'] = 1 } // missão "criar conta" cumprida
    var keys = syncKeys(); Object.keys(remote).forEach(function (k) { if (isSync(k) && keys.indexOf(k) < 0) keys.push(k) });
    keys.forEach(function (k) {
      var local = get(k, null), m = merge(k, local, remote[k]);
      if (m == null) return;
      if (JSON.stringify(m) !== JSON.stringify(local)) { put(k, m); changed = true; mudou[k] = 1 }
      if (JSON.stringify(m) !== JSON.stringify(remote[k])) pushKey(k);
    });
    // e-books que a pessoa já pediu (em qualquer aparelho) entram na biblioteca
    var ld = await sb.from('leads').select('origem,email,nome').eq('user_id', uid);
    var L = get('cpj-leads', []), have = {}; L.forEach(function (l) { have[l.origem] = 1 });
    (ld.data || []).forEach(function (r) { if (!have[r.origem]) { L.push({ nome: r.nome, email: r.email, origem: r.origem, _srv: 1 }); have[r.origem] = 1; changed = true; mudou['cpj-leads'] = 1 } });
    put('cpj-leads', L);
    if (await pullCompras()) { changed = true; mudou['cpj-buy'] = 1 }
    if (await pullIndicacoes()) { changed = true; mudou['cpj-ind'] = 1 }

    var flag = 'cpjx-merged-' + uid;
    var leve = Object.keys(mudou).every(function (k) { return k === 'cpj-buy' || k === 'cpj-done' || k === 'cpj-ind' });
    if (changed && leve && typeof window.cpjRefresh === 'function') { ready(function () { window.cpjRefresh() }) }
    else if (changed && !ss.getItem(flag)) { ss.setItem(flag, '1'); location.reload(); return }
    ready(function () {
      var lbl = document.getElementById('loginlbl'); if (lbl) lbl.textContent = 'Minha área';
      if (location.hash === '#entrar') { history.replaceState(null, '', location.pathname + location.search); var b = document.getElementById('loginbtn'); b && b.click() }
      decorateArea();
    });
  }

  /* ---------- compras da Hotmart (gravadas pelo webhook) viram cpj-buy[id].st ---------- */
  var ST = { aprovado: 'ok', pendente: 'pendente' };
  async function pullCompras() {
    if (!session) return false;
    var sb = await sbP, r = await sb.from('compras').select('produto_id,status,atualizado_em').eq('user_id', session.user.id);
    if (!r.data || !r.data.length) return false;
    var buy = get('cpj-buy', {}), mud = false;
    r.data.forEach(function (c) {
      var st = ST[c.status] || 'estornado', cur = buy[c.produto_id] || {};
      if (cur.st !== st) { buy[c.produto_id] = Object.assign({}, cur, { st: st, t: Date.parse(c.atualizado_em) || Date.now() }); mud = true }
    });
    if (mud) { put('cpj-buy', buy); pushKey('cpj-buy') }
    return mud;
  }
  /* ---------- indicações: registra o convite e traz cpj-ind {n, l, eu} (o XP é calculado no site) ---------- */
  var meuCodigo = '';
  window.cpjRef = function () { return meuCodigo };
  async function pullIndicacoes() {
    if (!session) return false;
    var sb = await sbP, ref = get('cpj-ref', ''), uid = session.user.id;
    if (ref && !rawGet.call(ls, 'cpjx-ref-ok-' + uid)) {
      var rr = await sb.rpc('registrar_indicacao', { p_codigo: ref });
      if (rr.data && (rr.data.ok || rr.data.motivo === 'conta-antiga' || rr.data.motivo === 'codigo')) { try { rawSet.call(ls, 'cpjx-ref-ok-' + uid, '1') } catch (e) {} }
    }
    var r = await sb.rpc('minhas_indicacoes');
    if (!r.data) return false;
    meuCodigo = r.data.codigo || '';
    var novo = { n: r.data.n || 0, l: r.data.l || 0, eu: !!r.data.eu }, antes = get('cpj-ind', null);
    if (antes && antes.n === novo.n && antes.l === novo.l && antes.eu === novo.eu) return false;
    put('cpj-ind', novo);
    return true;
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && session) Promise.all([pullCompras(), pullIndicacoes()]).then(function (m) { if ((m[0] || m[1]) && typeof window.cpjRefresh === 'function') window.cpjRefresh() });
  });

  sbP.then(function (sb) {
    sb.auth.getSession().then(function (r) { onSession(r.data.session) });
    sb.auth.onAuthStateChange(function (ev, s) { if (ev === 'SIGNED_IN' && (!session || session.user.id !== s.user.id)) onSession(s) });
  });

  /* ---------- login real (link mágico e Google) ---------- */
  function redirect() { return location.origin + '/app/' }   // login (link mágico e Google) sempre cai no app
  /* Google só aparece quando o provedor estiver ligado no Supabase (CPJ_CONFIG.google = true) */
  function gBtn() { var g = document.getElementById('li-g'); if (g && !(window.CPJ_CONFIG || {}).google) g.style.display = 'none' }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', gBtn); else gBtn();
  function loginMsg(txt, ok) {
    var f = document.getElementById('lform'); if (!f) return;
    var m = document.getElementById('cpjx-lmsg');
    if (!m) { m = document.createElement('p'); m.id = 'cpjx-lmsg'; m.setAttribute('role', 'status'); m.style.cssText = 'margin:12px 0 0;font-weight:600'; f.after(m) }
    var esc = /\/app\//.test(location.pathname); m.style.color = ok ? (esc ? '#5fd3a5' : '#1f6b55') : (esc ? '#ff8f9f' : '#d0102f'); m.textContent = txt;
  }
  // Entrar com o código do e-mail: no iPhone o link abre no Safari, então o app instalado só entra pelo código
  function codigoForm(email) {
    var m = document.getElementById('cpjx-lmsg'), f = document.getElementById('cpjx-cod'); if (!m) return;
    if (f) f.remove();
    f = document.createElement('form'); f.id = 'cpjx-cod'; f.style.cssText = 'margin:14px 0 0;display:grid;gap:8px';
    var l = document.createElement('label'); l.htmlFor = 'cpjx-cod-i'; l.textContent = 'Está no app instalado? Digite o código que veio no e-mail:'; l.style.cssText = 'font-size:14px;font-weight:600';
    var i = document.createElement('input'); i.id = 'cpjx-cod-i'; i.inputMode = 'numeric'; i.autocomplete = 'one-time-code'; i.maxLength = 12; i.required = true; i.placeholder = '00000000'; i.style.cssText = 'min-height:48px;font-size:20px;letter-spacing:.2em;text-align:center';
    var b = document.createElement('button'); b.type = 'submit'; b.className = 'btn b-red full'; b.textContent = 'Entrar com o código';
    var er = document.createElement('p'); er.setAttribute('role', 'alert'); er.style.cssText = 'margin:0;font-size:14px;font-weight:600;color:' + (/\/app\//.test(location.pathname) ? '#ff8f9f' : '#d0102f');
    f.append(l, i, b, er); m.after(f);
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var tk = i.value.replace(/\D/g, ''); er.textContent = '';
      if (tk.length < 8) { er.textContent = 'Digite o código completo.'; return }
      b.disabled = true;
      sbP.then(function (sb) { return sb.auth.verifyOtp({ email: email, token: tk, type: 'email' }) }).then(function (r) {
        if (r.error) { b.disabled = false; er.textContent = 'Código errado ou vencido. Confira o e-mail mais recente.'; return }
        if (/\/app\//.test(location.pathname)) location.reload(); else location.href = redirect();
      }).catch(function () { b.disabled = false; er.textContent = 'Sem conexão. Tente de novo.' });
    });
  }
  window.addEventListener('submit', function (e) {
    var f = e.target;
    if (f.id === 'lform') {
      e.preventDefault(); e.stopImmediatePropagation();
      var email = document.getElementById('li-email').value.trim(), nome = document.getElementById('li-nome').value.trim();
      var btn = f.querySelector('[type=submit]'); btn.disabled = true;
      sbP.then(function (sb) { return sb.auth.signInWithOtp({ email: email, options: { emailRedirectTo: redirect(), data: { nome: nome, lang: (document.documentElement.lang || 'pt').slice(0, 2) } } }) })
        .then(function (r) {
          btn.disabled = false;
          if (r.error) loginMsg('Não deu certo: ' + r.error.message + '. Tente de novo em 1 minuto.', false);
          else { loginMsg('Pronto! Enviamos um link de acesso para ' + email + '. Abra o e-mail neste aparelho e toque no link.', true); codigoForm(email) }
        });
    }
  }, true);
  window.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('#li-g, #a-out') : null; if (!t) return;
    if (t.id === 'li-g') {
      e.preventDefault(); e.stopImmediatePropagation();
      sbP.then(function (sb) { sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirect() } }) });
    } else if (t.id === 'a-out' && session) {
      sbP.then(function (sb) { return sb.auth.signOut() }).then(function () {
        syncKeys().concat(['cpj-leads', 'cpj-user', 'cpj-ind']).forEach(function (k) { rawDel.call(ls, k) });
        location.reload();
      });
    }
  }, true);

  /* ---------- área logada: aviso de nuvem e link do admin ---------- */
  function decorateArea() {
    var aside = document.querySelector('#area .aside'); if (!aside) return;
    var box = document.getElementById('cpjx-cloud');
    if (!box) { box = document.createElement('div'); box.id = 'cpjx-cloud'; box.style.cssText = 'font-size:13px;line-height:1.4;padding:10px 12px;border-radius:12px;margin:10px 0;background:rgba(208,16,47,.08)'; var out = document.getElementById('a-out'); aside.insertBefore(box, out) }
    box.textContent = '';
    if (session) {
      box.append('✓ Progresso salvo na nuvem. Aparece igual no app.');
      if (profile && profile.is_admin) { var a = document.createElement('a'); a.href = 'admin/'; a.textContent = 'Abrir painel admin →'; a.style.cssText = 'display:block;margin-top:6px;font-weight:700;color:#d0102f'; box.append(a) }
    } else {
      box.append('Seu progresso está só neste aparelho. ');
      var b = document.createElement('button'); b.type = 'button'; b.textContent = 'Salvar na nuvem →';
      b.style.cssText = 'border:0;background:none;color:#d0102f;font-weight:700;cursor:pointer;padding:0';
      b.addEventListener('click', function () { var u = get('cpj-user', {}); var d = document.getElementById('ldlg'); if (!d) return; document.getElementById('li-email').value = u.email || ''; document.getElementById('li-nome').value = u.nome || ''; d.showModal() });
      box.append(b);
    }
  }

  /* ---------- textos do protótipo viram textos reais ---------- */
  var SWAP = [
    [/Cadastro anotado neste protótipo\. Quando o site estiver ligado à ferramenta de e-mail, o material chega na sua caixa de entrada na hora\./, 'O material está a caminho do seu e-mail (olhe também o spam e a aba Promoções).'],
    [/Cadastro anotado neste protótipo\. Na versão publicada, o e-book chega por e-mail\./, 'Pronto! O e-book está a caminho do seu e-mail.'],
    [/Sua conta também foi criada: o e-book já está na sua área\./, 'O e-book também já está na sua área. Entre com seu e-mail para salvar o progresso e usar no app.'],
    [/Sem senha: na versão publicada, você recebe um link de acesso no e-mail\. Neste protótipo, a entrada é imediata e os dados ficam só neste navegador\./, 'Sem senha: você recebe um link de acesso no e-mail. A mesma conta vale no site e no app.']
  ];
  function fixText(root) {
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) SWAP.forEach(function (s) { if (s[0].test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(s[0], s[1]) });
  }
  function ready(f) { document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', f) : f() }
  ready(function () {
    var p = document.getElementById('proto'); if (p) p.remove();
    fixText(document.body);
    new MutationObserver(function (ms) { ms.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1) fixText(n); else if (n.nodeType === 3 && n.parentNode) fixText(n.parentNode) }) }) })
      .observe(document.body, { childList: true, subtree: true });
    var areaEl = document.getElementById('area'); // não existe no app (/app/)
    if (areaEl) new MutationObserver(function () { if (!areaEl.hidden) decorateArea() })
      .observe(areaEl, { attributes: true, attributeFilter: ['hidden'] });
  });
})();
