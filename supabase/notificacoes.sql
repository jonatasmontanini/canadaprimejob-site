-- =====================================================================
-- Canada Prime Job — notificações do app (web push)
-- Rode depois do schema.sql. Pode rodar de novo sem quebrar nada. Só acrescenta; não altera tabelas existentes.
-- Lembretes automáticos (por pessoa) + avisos escritos no /admin. Quem envia é a função "push".
-- =====================================================================

-- ---------- Chaves (só a função "push", com a chave de serviço, lê esta tabela)
-- vapid_* são geradas pela própria função na primeira chamada. Nunca copiar vapid_privada para o site.
create table if not exists public.push_config (
  id            int primary key default 1 check (id = 1),
  vapid_publica text,
  vapid_privada text,
  cron_chave    text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
);
insert into public.push_config (id) values (1) on conflict do nothing;
alter table public.push_config enable row level security;
revoke all on public.push_config from public, anon, authenticated;
grant select, update on public.push_config to service_role;

-- ---------- Aparelhos inscritos (uma pessoa pode ter vários)
create table if not exists public.push_inscricoes (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references auth.users(id) on delete cascade,
  endpoint  text not null unique,
  p256dh    text not null,
  auth      text not null,
  aparelho  text,
  criado_em timestamptz not null default now(),
  visto_em  timestamptz not null default now()
);
create index if not exists push_inscricoes_user_idx on public.push_inscricoes (user_id);

-- ---------- O que cada pessoa quer receber, em que hora e idioma
create table if not exists public.push_prefs (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  dinheiro   boolean not null default true,
  estudo     boolean not null default true,
  leitura    boolean not null default true,
  novidades  boolean not null default true,
  hora       int  not null default 19 check (hora between 6 and 22),
  tz         text not null default 'America/Sao_Paulo',
  lang       text not null default 'pt' check (lang in ('pt','en','es')),
  criado_em  timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- ---------- Avisos escritos no painel
create table if not exists public.push_avisos (
  id            uuid primary key default gen_random_uuid(),
  categoria     text not null default 'novidades' check (categoria in ('novidades','dinheiro','estudo','leitura')),
  titulo_pt     text not null check (length(titulo_pt) between 1 and 80),
  corpo_pt      text not null check (length(corpo_pt) between 1 and 240),
  titulo_en     text check (length(titulo_en) <= 80),
  corpo_en      text check (length(corpo_en) <= 240),
  titulo_es     text check (length(titulo_es) <= 80),
  corpo_es      text check (length(corpo_es) <= 240),
  destino       text not null default '#inicio' check (destino ~ '^#[a-z0-9/-]{1,60}$'),  -- tela do app
  idioma        text check (idioma in ('pt','en','es')),      -- vazio = todos
  status        text not null default 'rascunho' check (status in ('rascunho','agendado','enviando','enviado','cancelado')),
  agendado_para timestamptz,
  criado_por    uuid default auth.uid(),
  criado_em     timestamptz not null default now(),
  iniciado_em   timestamptz,
  enviado_em    timestamptz
);

-- ---------- Registro de cada envio (evita repetir e mostra quem abriu)
create table if not exists public.push_envios (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  tipo       text not null check (tipo in ('auto','aviso','teste')),
  regra      text,
  aviso_id   uuid references public.push_avisos(id) on delete cascade,
  dia        date not null default (now() at time zone 'utc')::date,   -- dia local da pessoa nos automáticos
  entregues  int not null default 0,       -- aparelhos em que o serviço de push aceitou
  criado_em  timestamptz not null default now(),
  aberto_em  timestamptz
);
create unique index if not exists push_envios_auto_dia on public.push_envios (user_id, dia) where tipo = 'auto';
create unique index if not exists push_envios_aviso_uma on public.push_envios (aviso_id, user_id) where tipo = 'aviso';
create index if not exists push_envios_user_idx on public.push_envios (user_id, criado_em desc);

-- ---------- Segurança
alter table public.push_inscricoes enable row level security;
alter table public.push_prefs      enable row level security;
alter table public.push_avisos     enable row level security;
alter table public.push_envios     enable row level security;
revoke all on public.push_inscricoes, public.push_prefs, public.push_avisos, public.push_envios from public, anon, authenticated;
grant select, insert, update, delete on public.push_inscricoes, public.push_prefs, public.push_avisos, public.push_envios to service_role;
grant select on public.push_prefs to authenticated;
grant select, insert, update, delete on public.push_avisos to authenticated;

drop policy if exists push_prefs_self on public.push_prefs;
create policy push_prefs_self on public.push_prefs for select using (user_id = auth.uid());
drop policy if exists push_avisos_admin on public.push_avisos;
create policy push_avisos_admin on public.push_avisos for all using (public.is_admin()) with check (public.is_admin());

-- ---------- Chamadas do app
-- Liga este aparelho à conta logada. Só aceita os serviços de push dos navegadores.
create or replace function public.push_inscrever(p_endpoint text, p_p256dh text, p_auth text, p_aparelho text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sem login' using errcode = '42501'; end if;
  if length(p_endpoint) > 1000 or p_endpoint !~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)/' then
    raise exception 'endpoint invalido' using errcode = '22023'; end if;
  if length(p_p256dh) not between 80 and 100 or length(p_auth) not between 16 and 40 then
    raise exception 'chave invalida' using errcode = '22023'; end if;
  insert into public.push_inscricoes as i (user_id, endpoint, p256dh, auth, aparelho)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_aparelho, 40))
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
     aparelho = excluded.aparelho, visto_em = now();
  -- no máximo 10 aparelhos por pessoa (os mais antigos saem)
  delete from public.push_inscricoes where id in (
    select id from public.push_inscricoes where user_id = auth.uid() order by visto_em desc offset 10);
end $$;

create or replace function public.push_sair(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from public.push_inscricoes where endpoint = p_endpoint and user_id = auth.uid();
$$;

create or replace function public.push_salvar_prefs(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare v_tz text := coalesce(p->>'tz', 'America/Sao_Paulo');
begin
  if auth.uid() is null then raise exception 'sem login' using errcode = '42501'; end if;
  if not exists (select 1 from pg_timezone_names where name = v_tz) then v_tz := 'America/Sao_Paulo'; end if;
  insert into public.push_prefs as k (user_id, dinheiro, estudo, leitura, novidades, hora, tz, lang)
  values (auth.uid(), coalesce((p->>'dinheiro')::boolean, true), coalesce((p->>'estudo')::boolean, true),
          coalesce((p->>'leitura')::boolean, true), coalesce((p->>'novidades')::boolean, true),
          least(22, greatest(6, coalesce((p->>'hora')::int, 19))), v_tz,
          case when p->>'lang' in ('pt','en','es') then p->>'lang' else 'pt' end)
  on conflict (user_id) do update set dinheiro = excluded.dinheiro, estudo = excluded.estudo, leitura = excluded.leitura,
     novidades = excluded.novidades, hora = excluded.hora, tz = excluded.tz, lang = excluded.lang, atualizado_em = now();
end $$;

-- A pessoa tocou na notificação (o id é aleatório e só chega dentro dela)
create or replace function public.push_abriu(p_id uuid) returns void
language sql security definer set search_path = public as $$
  update public.push_envios set aberto_em = now() where id = p_id and aberto_em is null;
$$;

revoke all on function public.push_inscrever(text,text,text,text), public.push_sair(text), public.push_salvar_prefs(jsonb), public.push_abriu(uuid) from public, anon;
grant execute on function public.push_inscrever(text,text,text,text), public.push_sair(text), public.push_salvar_prefs(jsonb) to authenticated;
grant execute on function public.push_abriu(uuid) to anon, authenticated;

-- ---------- Chamadas só da função "push" (chave de serviço)
-- Quem está na hora escolhida agora (hora local) e não recebeu lembrete automático nos últimos 2 dias
create or replace function public.push_candidatos() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', p.user_id, 'lang', p.lang, 'dia', (now() at time zone p.tz)::date,
    'desde', p.criado_em,
    'prefs', jsonb_build_object('dinheiro', p.dinheiro, 'estudo', p.estudo, 'leitura', p.leitura),
    'estado', coalesce((select jsonb_object_agg(s.chave, jsonb_build_object('v', s.valor, 't', s.atualizado_em))
                from public.user_state s where s.user_id = p.user_id
                 and s.chave in ('cpj-quiz','cpj-rd2','cpj-calc','cpj-buy','cpj-fit')), '{}'::jsonb),
    'regras', coalesce((select jsonb_object_agg(r.regra, jsonb_build_object('n', r.n, 't', r.t))
                from (select regra, count(*) n, max(criado_em) t from public.push_envios e
                       where e.user_id = p.user_id and e.tipo = 'auto' group by regra) r), '{}'::jsonb))), '[]'::jsonb)
  from public.push_prefs p
  where extract(hour from now() at time zone p.tz) = p.hora
    and (p.dinheiro or p.estudo or p.leitura)
    and p.criado_em < now() - interval '20 hours'
    and exists (select 1 from public.push_inscricoes i where i.user_id = p.user_id)
    and not exists (select 1 from public.push_envios e where e.user_id = p.user_id and e.tipo = 'auto' and e.criado_em > now() - interval '47 hours');
$$;

-- Pega um aviso pronto para sair (ou um que parou no meio há mais de 10 minutos). Só um processo consegue pegar.
create or replace function public.push_pegar_aviso() returns setof public.push_avisos
language sql security definer set search_path = public as $$
  update public.push_avisos set status = 'enviando', iniciado_em = now()
  where id = (select id from public.push_avisos
     where (status = 'agendado' and coalesce(agendado_para, now()) <= now())
        or (status = 'enviando' and iniciado_em < now() - interval '10 minutes')
     order by agendado_para nulls first limit 1 for update skip locked)
  returning *;
$$;

-- Pessoas que ainda vão receber um aviso (respeita preferência, idioma e quem já recebeu)
create or replace function public.push_publico(p_categoria text, p_idioma text, p_aviso uuid default null)
returns table (user_id uuid, lang text) language sql stable security definer set search_path = public as $$
  select p.user_id, p.lang from public.push_prefs p
  where (p_idioma is null or p.lang = p_idioma)
    and case p_categoria when 'novidades' then p.novidades when 'dinheiro' then p.dinheiro when 'estudo' then p.estudo when 'leitura' then p.leitura else false end
    and exists (select 1 from public.push_inscricoes i where i.user_id = p.user_id)
    and not exists (select 1 from public.push_envios e where e.aviso_id = p_aviso and e.user_id = p.user_id and e.tipo = 'aviso');
$$;
revoke all on function public.push_candidatos(), public.push_pegar_aviso(), public.push_publico(text,text,uuid) from public, anon, authenticated;
grant execute on function public.push_candidatos(), public.push_pegar_aviso(), public.push_publico(text,text,uuid) to service_role;

-- ---------- Painel: números da aba Notificações
create or replace function public.admin_push() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'acesso negado' using errcode = '42501'; end if;
  return jsonb_build_object(
    'pessoas',   (select count(distinct user_id) from public.push_inscricoes),
    'aparelhos', (select count(*) from public.push_inscricoes),
    'publico', (select coalesce(jsonb_object_agg(k, n), '{}'::jsonb) from (
        select c || ':' || l as k, (select count(*) from public.push_publico(c, nullif(l, 'todos'))) n
          from unnest(array['novidades','dinheiro','estudo','leitura']) c, unnest(array['todos','pt','en','es']) l) t),
    'meus', (select count(*) from public.push_inscricoes where user_id = auth.uid()),
    'auto', coalesce((select jsonb_agg(jsonb_build_object('regra', regra, 'n', n, 'abertos', ab) order by n desc) from (
        select regra, count(*) filter (where entregues > 0) n, count(aberto_em) ab from public.push_envios
         where tipo = 'auto' and criado_em > now() - interval '30 days' group by regra) t), '[]'::jsonb),
    'avisos', coalesce((select jsonb_agg(x order by x->>'criado_em' desc) from (
        select to_jsonb(a) || jsonb_build_object(
            'n', (select count(*) from public.push_envios e where e.aviso_id = a.id and e.tipo = 'aviso' and e.entregues > 0),
            'abertos', (select count(e.aberto_em) from public.push_envios e where e.aviso_id = a.id and e.tipo = 'aviso')) x
          from public.push_avisos a order by a.criado_em desc limit 50) t), '[]'::jsonb));
end $$;
revoke all on function public.admin_push() from public, anon;
grant execute on function public.admin_push() to authenticated;
