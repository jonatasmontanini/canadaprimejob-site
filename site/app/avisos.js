/* Prime Plan — notificações: convite no Início (#avisos-slot), preferências no Perfil (#avisos-perfil) e inscrição do aparelho.
   Depende de js/cpj-backend.js (CPJ.sb) e do sw.js. Os envios são feitos pela função "push" do Supabase. */
(function () {
  'use strict';
  if (!window.CPJ || !CPJ.live || !CPJ.sb) return;
  var C = window.CPJ_CONFIG, UA = navigator.userAgent;
  var ios = /iphone|ipad|ipod/i.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var instalado = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  var suporta = 'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator;
  var K = 'cpjx-avisos'; // {uid, t: última confirmação no servidor, nao: até quando esconder o convite}
  var ls = function () { try { return JSON.parse(localStorage.getItem(K)) || {} } catch (e) { return {} } };
  var salvar = function (o) { try { localStorage.setItem(K, JSON.stringify(Object.assign(ls(), o))) } catch (e) {} };
  var OPC = [
    ['dinheiro', 'Guardar dinheiro', 'Uma vez por mês, para manter a sua meta em dia'],
    ['leitura', 'Meu plano e leituras', 'O próximo passo e os e-books que você começou'],
    ['estudo', 'Cursos', 'Hora de estudar e curso indicado para você'],
    ['novidades', 'Novidades de imigração', 'Quando sai uma mudança importante']
  ];
  var PADRAO = { dinheiro: true, leitura: true, estudo: true, novidades: true, hora: 19 };
  var S = { pronto: false, uid: null, ligado: false, prefs: null, ocupado: false, erro: '' };
  var sb = null, chave = null;

  var tz = function () { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo' } catch (e) { return 'America/Sao_Paulo' } };
  var lang = function () { return (document.documentElement.lang || 'pt').slice(0, 2).toLowerCase() };
  function b64(s) { s = (s + '==='.slice((s.length + 3) % 4)).replace(/-/g, '+').replace(/_/g, '/'); return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0) }) }
  async function rpc(nome, args) { var r = await sb.rpc(nome, args); if (r.error) throw r.error; return r.data }
  async function pegarChave() {
    if (chave) return chave;
    var r = await fetch(C.supabaseUrl.replace(/\/$/, '') + '/functions/v1/push', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: C.supabaseAnonKey }, body: '{"acao":"chave"}' });
    var j = await r.json(); if (!j.chave) throw new Error('chave');
    return (chave = j.chave);
  }
  // serviceWorker.ready nunca responde se o registro falhar: desiste depois de 10 s
  function reg() { return Promise.race([navigator.serviceWorker.ready, new Promise(function (_, no) { setTimeout(function () { no(new Error('sw')) }, 10000) })]) }

  async function inscrever() {
    var r = await reg(), s = await r.pushManager.getSubscription();
    if (!s) s = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(await pegarChave()) });
    var j = s.toJSON();
    await rpc('push_inscrever', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_aparelho: ios ? 'iPhone/iPad' : /android/i.test(UA) ? 'Android' : 'Computador' });
  }
  function gravarPrefs() { return rpc('push_salvar_prefs', { p: Object.assign({}, S.prefs || PADRAO, { tz: tz(), lang: lang() }) }) }

  async function ativar() {
    if (S.ocupado) return;
    S.ocupado = true; S.erro = '';
    try {
      // o pedido de permissão precisa ser a primeira coisa depois do toque (regra do Safari)
      var p = await Notification.requestPermission();
      desenhar();
      if (p === 'granted') {
        await inscrever(); S.prefs = S.prefs || Object.assign({}, PADRAO); await gravarPrefs();
        S.ligado = true; salvar({ uid: S.uid, t: Date.now() });
      }
    } catch (e) { S.erro = 'Não deu para ativar agora. Confira a internet e tente de novo.' }
    S.ocupado = false; desenhar();
    if (S.ligado && !folha()) abrir();
  }
  async function desativar() {
    try {
      var s = await (await reg()).pushManager.getSubscription();
      if (s) { await rpc('push_sair', { p_endpoint: s.endpoint }); await s.unsubscribe() }
      S.ligado = false; salvar({ uid: null, t: 0, nao: Date.now() + 30 * 864e5 });
    } catch (e) { S.erro = 'Não deu para desativar agora. Confira a internet e tente de novo.' }
    desenhar();
  }

  /* ---------- visual ---------- */
  var css = document.createElement('style');
  css.textContent = '.av-c{display:flex;gap:14px;align-items:flex-start;margin-top:14px;padding:16px;border-radius:20px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1)}.av-c .ic{flex:none;width:44px;height:44px;border-radius:14px;display:grid;place-items:center;background:var(--gold,#ffc21a);color:#151112}.av-c .ic svg{width:24px;height:24px}.av-c b{display:block;font-size:16px;line-height:1.25}.av-c p{margin:4px 0 0;font-size:14px;line-height:1.45;opacity:.78}.av-b{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.av-b button{min-height:44px;padding:0 18px;border-radius:999px;border:0;font:700 14px inherit;font-family:inherit;cursor:pointer;background:var(--gold,#ffc21a);color:#151112}.av-b button.l{background:none;color:inherit;opacity:.75;padding:0 10px}.av-b button:disabled{opacity:.5}' +
    '.av-row{display:flex;width:100%;align-items:center;gap:12px;min-height:56px;padding:10px 16px;margin-top:12px;border-radius:16px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);color:inherit;font:600 15px inherit;font-family:inherit;text-align:left;cursor:pointer}.av-row svg{width:22px;height:22px;flex:none}.av-row span{flex:1}.av-row em{font-style:normal;font-size:13px;opacity:.7}' +
    '.av-f{position:fixed;inset:0;z-index:120;background:rgba(0,0,0,.6);display:flex;align-items:flex-end;justify-content:center}.av-f .in{width:min(520px,100%);max-height:88vh;overflow:auto;background:#1c1718;color:#fff;border-radius:24px 24px 0 0;padding:22px 20px calc(22px + env(safe-area-inset-bottom))}.av-f h2{margin:0 0 4px;font-size:22px}.av-f .s{margin:0 0 10px;font-size:14px;line-height:1.45;opacity:.75}.av-t{display:flex;gap:14px;align-items:center;padding:12px 0;border-top:1px solid rgba(255,255,255,.1);cursor:pointer}.av-t span{flex:1;font-size:15px;font-weight:600}.av-t small{display:block;font-weight:400;font-size:13px;opacity:.7}.av-t input{appearance:none;-webkit-appearance:none;flex:none;width:50px;height:30px;min-height:0;margin:0;padding:0;border:0;border-radius:99px;background:rgba(255,255,255,.22);position:relative;cursor:pointer;transition:background .2s}.av-t input:after{content:"";position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:50%;background:#fff;transition:transform .2s}.av-t input:checked{background:#2fa36b}.av-t input:checked:after{transform:translateX(20px)}.av-t select{width:auto;min-height:44px;border-radius:12px;padding:0 12px;background:#2a2425;color:#fff;border:1px solid rgba(255,255,255,.2);font:600 15px inherit;font-family:inherit}.av-f :focus-visible,.av-c :focus-visible,.av-row:focus-visible{outline:3px solid var(--gold,#ffc21a);outline-offset:2px}.av-e{color:#ff8f9f;font-size:14px;margin:8px 0 0}@media (prefers-reduced-motion:reduce){.av-t input,.av-t input:after{transition:none}}';
  document.head.append(css);
  var SINO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9a6 6 0 0112 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z"/><path d="M10 20.5a2.2 2.2 0 004 0"/></svg>';
  var erro = function () { return S.erro ? '<p class="av-e" role="alert">' + S.erro + '</p>' : '' };

  function situacao() {
    if (ios && !instalado) return 'instalar';
    if (!suporta) return 'sem';
    if (!S.uid) return 'login';
    if (Notification.permission === 'denied') return 'bloqueado';
    return S.ligado ? 'ligado' : 'convite';
  }
  function por(id, html) { var el = document.getElementById(id); if (el && el.dataset.av !== html) { el.dataset.av = html; el.innerHTML = html } }
  function desenhar() {
    if (!S.pronto) return;
    var st = situacao(), h = '';
    if (!(ls().nao > Date.now()) && (st === 'convite' || st === 'instalar') && localStorage.getItem('cpj-user'))
      h = '<section class="av-c"><span class="ic">' + SINO + '</span><div>' + (st === 'convite'
        ? '<b>Quer que o app te lembre?</b><p>Avisos curtos para guardar dinheiro, ler e estudar, mais as novidades de imigração. No máximo um lembrete a cada 2 dias, e você escolhe o que recebe.</p><div class="av-b"><button type="button" data-av="ligar"' + (S.ocupado ? ' disabled' : '') + '>Ativar avisos</button><button type="button" class="l" data-av="nao">Agora não</button></div>'
        : '<b>Receba lembretes no iPhone</b><p>No iPhone, os avisos só funcionam com o app instalado na Tela de Início. Instale, entre com o seu e-mail e ative.</p><div class="av-b"><button type="button" data-av="instalar">Como instalar</button><button type="button" class="l" data-av="nao">Agora não</button></div>') + erro() + '</div></section>';
    por('avisos-slot', h);
    por('avisos-perfil', st === 'sem' ? '' : '<button type="button" class="av-row" data-av="abrir">' + SINO + '<span>Avisos e lembretes</span><em>' + (st === 'ligado' ? 'Ativados' : 'Desativados') + '</em></button>');
    var f = folha(); if (f) preencher(f.querySelector('.in'));
  }
  var folha = function () { return document.querySelector('.av-f') };
  function preencher(el) {
    var st = situacao(), P = S.prefs || PADRAO, h = '<h2 id="av-h">Avisos e lembretes</h2>';
    if (st === 'ligado') h += '<p class="s">Escolha o que você quer receber neste e nos seus outros aparelhos.</p>' +
      OPC.map(function (o) { return '<label class="av-t"><span>' + o[1] + '<small>' + o[2] + '</small></span><input type="checkbox" role="switch" data-avp="' + o[0] + '"' + (P[o[0]] ? ' checked' : '') + '></label>' }).join('') +
      '<label class="av-t"><span>Horário dos lembretes<small>No fuso do seu aparelho</small></span><select data-avp="hora">' + Array.from({ length: 17 }, function (_, i) { i += 6; return '<option value="' + i + '"' + (i === P.hora ? ' selected' : '') + '>' + i + ':00</option>' }).join('') + '</select></label>' +
      erro() + '<div class="av-b"><button type="button" data-av="fechar">Pronto</button><button type="button" class="l" data-av="desligar">Desativar neste aparelho</button></div>';
    else if (st === 'convite') h += '<p class="s">Avisos curtos para guardar dinheiro, ler e estudar, mais as novidades de imigração. No máximo um lembrete a cada 2 dias, e você escolhe o que recebe.</p>' + erro() + '<div class="av-b"><button type="button" data-av="ligar"' + (S.ocupado ? ' disabled' : '') + '>Ativar avisos</button><button type="button" class="l" data-av="fechar">Fechar</button></div>';
    else if (st === 'instalar') h += '<p class="s">No iPhone, os avisos só funcionam com o app instalado na Tela de Início. Instale, entre com o seu e-mail e ative.</p><div class="av-b"><button type="button" data-av="instalar">Como instalar</button><button type="button" class="l" data-av="fechar">Fechar</button></div>';
    else if (st === 'bloqueado') h += '<p class="s">Os avisos estão bloqueados neste aparelho. ' + (ios ? 'Abra os Ajustes do iPhone, toque em Notificações, depois em Prime Plan, e permita.' : 'Abra as configurações do site no navegador, toque em Notificações e permita. Depois volte aqui.') + '</p><div class="av-b"><button type="button" data-av="fechar">Fechar</button></div>';
    else h += '<p class="s">Entre na sua conta com o link ou o código que enviamos por e-mail para ativar os avisos.</p><div class="av-b"><button type="button" data-av="fechar">Fechar</button></div>';
    if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h }
  }
  var voltar = null;
  function abrir() {
    if (folha()) return;
    voltar = document.activeElement;
    var d = document.createElement('div'); d.className = 'av-f';
    d.innerHTML = '<div class="in" role="dialog" aria-modal="true" aria-labelledby="av-h"></div>';
    document.body.append(d); preencher(d.firstChild);
    var b = d.querySelector('button,input'); if (b) b.focus();
  }
  function fechar() { var f = folha(); if (f) f.remove(); if (voltar && voltar.isConnected) voltar.focus(); voltar = null }

  document.addEventListener('click', function (e) {
    if (e.target.classList && e.target.classList.contains('av-f')) return fechar();
    var t = e.target.closest && e.target.closest('[data-av]'); if (!t || t.tagName !== 'BUTTON') return;
    var a = t.dataset.av;
    if (a === 'ligar') ativar();
    else if (a === 'nao') { salvar({ nao: Date.now() + 14 * 864e5 }); desenhar() }
    else if (a === 'instalar') { fechar(); var i = document.getElementById('instb'); if (i) i.click() }
    else if (a === 'abrir') { S.erro = ''; abrir() }
    else if (a === 'fechar') fechar();
    else if (a === 'desligar') desativar();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && folha()) fechar() });
  document.addEventListener('change', function (e) {
    var k = e.target.dataset && e.target.dataset.avp; if (!k) return;
    var antes = S.prefs; S.prefs = Object.assign({}, PADRAO, S.prefs); S.prefs[k] = k === 'hora' ? +e.target.value : e.target.checked;
    S.erro = '';
    gravarPrefs().catch(function () { S.prefs = antes; S.erro = 'Não deu para salvar agora. Confira a internet e tente de novo.'; var f = folha(); if (f) f.querySelector('.in').dataset.h = ''; desenhar() });
  });
  // sair da conta: este aparelho para de receber (o servidor apaga a inscrição no próximo envio)
  document.addEventListener('click', function (e) {
    if (suporta && e.target.closest && e.target.closest('#a-out')) { salvar({ uid: null, t: 0 }); navigator.serviceWorker.getRegistration().then(function (r) { return r && r.pushManager.getSubscription() }).then(function (s) { return s && s.unsubscribe() }).catch(function () {}) }
  }, true);
  // o app redesenha as telas: preenche de novo quando os espaços reaparecem
  new MutationObserver(function () { var a = document.getElementById('avisos-slot'), b = document.getElementById('avisos-perfil'); if ((a && a.dataset.av == null) || (b && b.dataset.av == null)) desenhar() }).observe(document.body, { childList: true, subtree: true });

  /* ---------- início ---------- */
  // abriu pela notificação: conta a abertura e limpa o endereço
  var av = new URLSearchParams(location.search).get('av');
  if (av) history.replaceState(history.state, '', location.pathname + location.hash);
  async function entrar(s) {
    S.uid = s ? s.user.id : null;
    if (S.uid && suporta) {
      try {
        var r = await sb.from('push_prefs').select('dinheiro,estudo,leitura,novidades,hora').eq('user_id', S.uid).maybeSingle();
        if (r.data) S.prefs = r.data;
        var rg = await navigator.serviceWorker.getRegistration(), sub = rg && await rg.pushManager.getSubscription(), l = ls();
        // já estava ligado para esta conta: confirma a inscrição 1x por dia (ela pode mudar) e atualiza fuso e idioma
        if (Notification.permission === 'granted' && l.uid === S.uid) {
          S.ligado = true;
          if (!sub || Date.now() - (l.t || 0) > 864e5) { await inscrever(); if (r.data) await gravarPrefs(); salvar({ t: Date.now() }) }
        }
      } catch (e) {}
    }
    S.pronto = true; desenhar();
  }
  CPJ.sb.then(async function (c) {
    sb = c;
    if (av && /^[0-9a-f-]{36}$/.test(av)) rpc('push_abriu', { p_id: av }).catch(function () {});
    var g = await sb.auth.getSession(); await entrar(g.data.session);
    sb.auth.onAuthStateChange(function (ev, s) { if ((s ? s.user.id : null) !== S.uid) setTimeout(function () { entrar(s) }, 0) });
  }).catch(function () {});
})();
