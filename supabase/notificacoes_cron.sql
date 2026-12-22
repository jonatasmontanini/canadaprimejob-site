-- Liga o relógio das notificações: a cada 15 minutos chama a função "push".
-- Rode só DEPOIS de publicar a função "push". Para desligar tudo:  select cron.unschedule('cpj-push');
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('cpj-push', '*/15 * * * *', $job$
  select net.http_post(
    url := 'https://dkyucntsikagfnwehpmt.supabase.co/functions/v1/push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select cron_chave from public.push_config where id = 1)),
    body := '{"acao":"cron"}'::jsonb,
    timeout_milliseconds := 60000)
$job$);
