-- Tomei: tarefas periódicas no servidor (pg_cron)
-- Rodam mesmo com o celular do idoso desligado: é o que garante o aviso de dose
-- perdida ao responsável (RN04, RF11).
-- Esta migração não roda nos testes locais com PGlite (supabase/tests), que não
-- tem pg_cron; as funções chamadas aqui são testadas diretamente.

create extension if not exists pg_cron with schema pg_catalog;

grant usage on schema cron to postgres;

-- A cada minuto: doses sem resposta depois das 3 etapas viram "perdidas" e
-- geram alertas.
select cron.schedule(
  'tomei-marcar-doses-perdidas',
  '* * * * *',
  $$select public.marcar_doses_perdidas()$$
);

-- A cada hora: mantém 48 h de doses geradas para todos os idosos.
select cron.schedule(
  'tomei-gerar-doses',
  '5 * * * *',
  $$select public.gerar_doses_internas(null, now() + interval '48 hours')$$
);

-- Todo dia às 03:30 (UTC): apaga convites vencidos há mais de 7 dias.
select cron.schedule(
  'tomei-limpar-convites',
  '30 3 * * *',
  $$delete from public.convites where expira_em < now() - interval '7 days'$$
);
