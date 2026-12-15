-- Tomei: envio dos alertas por push ao responsável (RN04, RF11)
-- A Edge Function supabase/functions/enviar-alertas chama esta função para
-- pegar os alertas a enviar. O agendamento fica em *_agendamentos_push.sql.

-- Reserva até p_limite alertas ainda não enviados: marca push_enviado_em e
-- devolve o que é preciso para montar a mensagem. "for update skip locked"
-- impede que duas execuções simultâneas enviem o mesmo alerta.
--
-- Alertas que não devem virar push também são marcados (e não voltam), para
-- não serem lidos de novo a cada minuto:
--   - já lidos no app;
--   - criados há mais de 12 horas (o aviso perdeu o sentido);
--   - de quem o responsável não acompanha mais (vínculo desfeito);
--   - de responsável sem nenhum aparelho cadastrado em dispositivos.
-- Se o envio falhar por completo, a Edge Function limpa push_enviado_em para
-- tentar de novo na próxima execução.
create function public.reservar_alertas_para_push(p_limite integer default 100)
returns table (
  alerta_id uuid,
  dose_id uuid,
  idoso_id uuid,
  responsavel_id uuid,
  idoso_nome text,
  remedio_nome text,
  -- "08:00" no fuso do idoso
  hora_prevista text,
  tokens text[]
)
language sql
volatile
security definer
set search_path = ''
as $$
  with alvo as (
    select a.id
    from public.alertas a
    where a.push_enviado_em is null
    order by a.enviado_em
    limit greatest(p_limite, 0)
    for update skip locked
  ),
  marcados as (
    update public.alertas a
    set push_enviado_em = now()
    from alvo
    where a.id = alvo.id
    returning a.id, a.dose_id, a.responsavel_id, a.enviado_em, a.lido_em
  )
  select
    m.id,
    m.dose_id,
    d.idoso_id,
    m.responsavel_id,
    u.nome,
    r.nome,
    to_char(d.previsto_para at time zone u.fuso_horario, 'HH24:MI'),
    t.tokens
  from marcados m
  join public.doses d on d.id = m.dose_id
  join public.usuarios u on u.id = d.idoso_id
  join public.horarios h on h.id = d.horario_id
  join public.remedios r on r.id = h.remedio_id
  join public.vinculos v
    on v.idoso_id = d.idoso_id and v.responsavel_id = m.responsavel_id and v.ativo
  cross join lateral (
    select array_agg(di.expo_push_token order by di.atualizado_em desc) as tokens
    from public.dispositivos di
    where di.usuario_id = m.responsavel_id
  ) t
  where m.lido_em is null
    and m.enviado_em > now() - interval '12 hours'
    and t.tokens is not null
  order by m.enviado_em;
$$;

comment on function public.reservar_alertas_para_push(integer) is
  'Uso exclusivo da Edge Function enviar-alertas (service_role). Marca push_enviado_em.';

-- Só o servidor (service_role, usado pela Edge Function) chama esta função.
revoke execute on function public.reservar_alertas_para_push(integer) from public, anon, authenticated;
grant execute on function public.reservar_alertas_para_push(integer) to service_role;

-- Acelera a busca dos alertas ainda não enviados.
create index alertas_push_pendente on public.alertas (enviado_em) where push_enviado_em is null;

comment on column public.alertas.push_enviado_em is
  'Quando o push foi enviado (ou descartado) pela Edge Function enviar-alertas. Nulo = ainda não processado.';
