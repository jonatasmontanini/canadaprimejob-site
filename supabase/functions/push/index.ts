// Canada Prime Job — função "push" (Supabase Edge Function, Deno): envia as notificações do app.
// Publicar com "Verify JWT" DESLIGADO: a própria função confere quem chama.
// Ações (POST {acao}):
//   chave   -> público: devolve a chave pública para o app se inscrever (cria as chaves na 1a vez)
//   teste   -> admin logado: manda o aviso só para os aparelhos do próprio admin
//   enviar  -> admin logado: manda agora um aviso salvo ({id})
//   cron    -> só o agendamento do banco (cabeçalho x-cron-key): avisos agendados + lembretes automáticos
import webpush from "npm:web-push@3.6.7";
import { escolher, texto, type Candidato, type Lang } from "./regras.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
const URL_ = env("SUPABASE_URL"), KEY = env("SUPABASE_SERVICE_ROLE_KEY");
const CONTATO = "mailto:contato@canadaprimejob.com";
const APP = "/app/";

const json = (b: unknown, status = 200, h: Record<string, string> = {}) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json", ...h } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info" };

// deno-lint-ignore no-explicit-any
async function db(path: string, method = "GET", body?: unknown, prefer = "return=representation"): Promise<any> {
  const r = await fetch(`${URL_}/rest/v1/${path}`, {
    method, headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json", Prefer: prefer },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const t = await r.text();
  if (!r.ok) throw Object.assign(new Error(`${path.split("?")[0]} ${r.status}: ${t.slice(0, 200)}`), { status: r.status });
  return t ? JSON.parse(t) : null;
}

type Cfg = { vapid_publica: string; vapid_privada: string; cron_chave: string };
async function config(): Promise<Cfg> {
  const [c] = await db("push_config?id=eq.1");
  if (c.vapid_publica) return c;
  const k = webpush.generateVAPIDKeys();
  // só grava se ainda estiver vazio: duas chamadas ao mesmo tempo não trocam a chave
  await db("push_config?id=eq.1&vapid_publica=is.null", "PATCH", { vapid_publica: k.publicKey, vapid_privada: k.privateKey });
  return (await db("push_config?id=eq.1"))[0];
}

type Insc = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string };
type Msg = { titulo: string; corpo: string; destino: string; tag: string };

async function mandar(cfg: Cfg, i: Insc, envio: string, m: Msg): Promise<boolean> {
  // o id do envio vai na URL para contar quem abriu
  const url = `${APP}?av=${envio}${m.destino}`;
  // "web_push: 8030" = formato declarativo do iPhone (iOS 18.4+); os outros usam o avisos-sw.js com o mesmo conteúdo
  const payload = JSON.stringify({ web_push: 8030, notification: { title: m.titulo, body: m.corpo, navigate: (env("SITE_URL") || "https://canadaprimejob.com") + url, tag: m.tag } });
  try {
    const d = webpush.generateRequestDetails({ endpoint: i.endpoint, keys: { p256dh: i.p256dh, auth: i.auth } }, payload,
      { vapidDetails: { subject: CONTATO, publicKey: cfg.vapid_publica, privateKey: cfg.vapid_privada }, TTL: 86400, urgency: "normal" });
    const r = await fetch(d.endpoint, { method: "POST", headers: d.headers as Record<string, string>, body: d.body as unknown as BodyInit, signal: AbortSignal.timeout(10000) });
    await r.body?.cancel();
    if (r.status === 404 || r.status === 410) await db(`push_inscricoes?id=eq.${i.id}`, "DELETE", undefined, "return=minimal"); // aparelho saiu
    else if (!r.ok) console.error("push", new URL(i.endpoint).host, r.status);
    return r.ok;
  } catch (e) { console.error("push", String(e).slice(0, 200)); return false; }
}

// Registra o envio ANTES de mandar (índice único): se já existir, a pessoa não recebe de novo.
async function paraPessoa(cfg: Cfg, user_id: string, linha: Record<string, unknown>, m: Msg): Promise<number> {
  let envio: string;
  try { envio = (await db("push_envios", "POST", { user_id, ...linha }))[0].id; }
  catch (e) { if ((e as { status?: number }).status === 409) return 0; throw e; }
  const ap: Insc[] = await db(`push_inscricoes?user_id=eq.${user_id}`);
  const ok = (await Promise.all(ap.map((i) => mandar(cfg, i, envio, m)))).filter(Boolean).length;
  await db(`push_envios?id=eq.${envio}`, "PATCH", { entregues: ok }, "return=minimal");
  return ok;
}

async function emLotes<T>(xs: T[], f: (x: T) => Promise<number>, n = 20): Promise<number> {
  let tot = 0;
  for (let i = 0; i < xs.length; i += n) {
    const r = await Promise.allSettled(xs.slice(i, i + n).map(f));
    r.forEach((x) => { if (x.status === "fulfilled") { if (x.value > 0) tot++; } else console.error(String(x.reason).slice(0, 200)); });
  }
  return tot;
}

// deno-lint-ignore no-explicit-any
const msgAviso = (a: any, l: Lang): Msg => ({
  titulo: a[`titulo_${l}`] && a[`corpo_${l}`] ? a[`titulo_${l}`] : a.titulo_pt,
  corpo: a[`titulo_${l}`] && a[`corpo_${l}`] ? a[`corpo_${l}`] : a.corpo_pt,
  destino: a.destino, tag: "aviso-" + a.id,
});

// deno-lint-ignore no-explicit-any
async function enviarAviso(cfg: Cfg, a: any): Promise<number> {
  let n = 0;
  // a API devolve no máximo 1000 pessoas por vez; quem já recebeu sai da busca seguinte
  for (let k = 0; k < 50; k++) {
    const alvo: { user_id: string; lang: Lang }[] = await db("rpc/push_publico", "POST", { p_categoria: a.categoria, p_idioma: a.idioma, p_aviso: a.id });
    if (!alvo.length) break;
    n += await emLotes(alvo, (p) => paraPessoa(cfg, p.user_id, { tipo: "aviso", aviso_id: a.id }, msgAviso(a, p.lang)));
  }
  await db(`push_avisos?id=eq.${a.id}`, "PATCH", { status: "enviado", enviado_em: new Date().toISOString() }, "return=minimal");
  return n;
}

async function admin(req: Request): Promise<{ id: string; lang: Lang } | null> {
  const t = req.headers.get("authorization") ?? "";
  const r = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: KEY, Authorization: t } });
  if (!r.ok) return null;
  const u = await r.json();
  const [p] = await db(`profiles?id=eq.${encodeURIComponent(u.id)}&select=id,is_admin`);
  return p?.is_admin ? { id: p.id, lang: "pt" } : null;
}

const UUID = /^[0-9a-f-]{36}$/;

export async function tratar(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ erro: "método" }, 405, CORS);
  // deno-lint-ignore no-explicit-any
  let b: any; try { b = await req.json(); } catch { return json({ erro: "json" }, 400, CORS); }
  try {
    const cfg = await config();
    if (b.acao === "chave") return json({ chave: cfg.vapid_publica }, 200, CORS);

    if (b.acao === "cron") {
      if (req.headers.get("x-cron-key") !== cfg.cron_chave) return json({ erro: "acesso negado" }, 403);
      let avisos = 0;
      for (let k = 0; k < 5; k++) { const [a] = await db("rpc/push_pegar_aviso", "POST", {}); if (!a) break; await enviarAviso(cfg, a); avisos++; }
      const c: Candidato[] = await db("rpc/push_candidatos", "POST", {});
      const fila = c.map((x) => ({ x, r: escolher(x, new Date()) })).filter((y) => y.r);
      const auto = await emLotes(fila, ({ x, r }) => { const t = texto(r!, x.lang); return paraPessoa(cfg, x.user_id, { tipo: "auto", regra: r!.regra, dia: x.dia }, { ...t, destino: r!.destino, tag: "lembrete" }); });
      return json({ ok: true, avisos, auto });
    }

    const eu = await admin(req);
    if (!eu) return json({ erro: "acesso negado" }, 403, CORS);
    if (!UUID.test(String(b.id))) return json({ erro: "id" }, 400, CORS);
    const [a] = await db(`push_avisos?id=eq.${b.id}`);
    if (!a) return json({ erro: "aviso não encontrado" }, 404, CORS);
    if (b.acao === "teste") {
      const l: Lang = ["en", "es"].includes(b.lang) ? b.lang : "pt";
      return json({ ok: true, aparelhos: await paraPessoa(cfg, eu.id, { tipo: "teste", aviso_id: a.id }, msgAviso(a, l)) }, 200, CORS);
    }
    if (b.acao === "enviar") {
      const [p] = await db(`push_avisos?id=eq.${a.id}&status=in.(rascunho,agendado)`, "PATCH", { status: "enviando", iniciado_em: new Date().toISOString() });
      if (!p) return json({ erro: "este aviso já foi enviado" }, 409, CORS);
      return json({ ok: true, pessoas: await enviarAviso(cfg, p) }, 200, CORS);
    }
    return json({ erro: "ação" }, 400, CORS);
  } catch (e) { console.error(String(e)); return json({ erro: "servidor" }, 500, CORS); }
}

if (!env("CPJ_TESTE")) Deno.serve(tratar); // CPJ_TESTE: só nos testes locais
