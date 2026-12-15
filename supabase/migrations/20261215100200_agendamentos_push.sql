-- Tomei: dispara a Edge Function enviar-alertas a cada minuto (RN04, RF11)
-- pg_cron chama a função por HTTP com pg_net, só quando há alerta esperando.
-- Esta migração não roda nos testes com PGlite (não tem pg_cron, pg_net nem
-- Vault); a função public.reservar_alertas_para_push é testada diretamente.
--
-- ANTES de aplicar, crie dois segredos no Vault do projeto (SQL Editor do
-- Supabase; os valores não vão para o git):
--
--   select vault.create_secret('https://<ref-do-projeto>.supabase.co', 'tomei_url_projeto');
--   select vault.create_secret('<chave secreta sb_secret_...>', 'tomei_chave_secreta');
--
-- A chave secreta fica em Project Settings > API Keys > Secret keys. Sem os
-- dois segredos o agendamento roda, mas não chama nada.
-- Cuidado (documentação do Supabase): enquanto a requisição está na fila
-- (net.http_request_queue), quem consegue entrar no banco pode ler a chave.

create extension if not exists pg_net with schema extensions;

select cron.schedule(
  'tomei-enviar-alertas',
  '* * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'tomei_url_projeto')
      || '/functions/v1/enviar-alertas',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'tomei_chave_secreta')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 10000
  )
  where exists (
      select 1 from public.alertas
      where push_enviado_em is null
    )
    and exists (select 1 from vault.decrypted_secrets where name = 'tomei_url_projeto')
    and exists (select 1 from vault.decrypted_secrets where name = 'tomei_chave_secreta')
  $$
);
