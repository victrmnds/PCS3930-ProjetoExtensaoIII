-- Tomei: esquema inicial
-- Modelo conceitual da seção 9 da documentação: Usuário, Vínculo, Remédio, Horário,
-- Dose, Confirmação e Alerta. Foram acrescentadas duas tabelas de apoio: convites
-- (RF02, vínculo por código) e dispositivos (tokens de push para avisar o responsável).

-- ---------------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------------

create type public.perfil_usuario as enum ('idoso', 'responsavel');

-- RF04: diário, dias da semana ou intervalo em horas
create type public.tipo_recorrencia as enum ('diaria', 'dias_semana', 'intervalo_horas');

-- RN06: pendente (antes do horário), atrasada (em escalonamento), tomada,
-- tomada com atraso (RN05) e perdida (RN04)
create type public.status_dose as enum (
  'pendente',
  'atrasada',
  'tomada',
  'tomada_com_atraso',
  'perdida'
);

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------

-- Usuário: um registro por conta do Supabase Auth, criado pelo gatilho
-- public.criar_usuario_para_auth (ver final deste arquivo).
create table public.usuarios (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text not null check (char_length(nome) between 1 and 120),
  contato text,
  perfil public.perfil_usuario not null,
  -- Preferências de exibição (RNF01)
  tamanho_fonte text not null default 'grande'
    check (tamanho_fonte in ('normal', 'grande', 'muito_grande')),
  -- Fuso usado para transformar "08:00" em um instante na geração de doses
  fuso_horario text not null default 'America/Sao_Paulo',
  -- Duração de cada etapa do lembrete progressivo (RN01; valor final a definir).
  -- A dose vira "perdida" após 3 etapas sem resposta.
  minutos_por_etapa smallint not null default 10 check (minutos_por_etapa between 1 and 60),
  -- Consentimento explícito para dados de saúde e fotos (RNF05, LGPD)
  consentimento_em timestamptz,
  criado_em timestamptz not null default now()
);

comment on table public.usuarios is 'Perfil de cada conta: idoso ou responsável. O cuidador usa a conta do idoso.';

-- Código de convite para vincular idoso e responsável (RF02). Quem gera é
-- qualquer um dos dois; quem digita precisa ter o outro perfil.
create table public.convites (
  codigo text primary key check (codigo ~ '^[A-HJ-NP-Z2-9]{6}$'),
  criado_por uuid not null references public.usuarios (id) on delete cascade,
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null default now() + interval '24 hours',
  usado_em timestamptz,
  usado_por uuid references public.usuarios (id) on delete set null
);

-- Vínculo: liga 1 idoso a N responsáveis (e 1 responsável a N idosos, RF12)
create table public.vinculos (
  id uuid primary key default gen_random_uuid(),
  idoso_id uuid not null references public.usuarios (id) on delete cascade,
  responsavel_id uuid not null references public.usuarios (id) on delete cascade,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (idoso_id, responsavel_id),
  check (idoso_id <> responsavel_id)
);

-- Remédio: pertence a 1 idoso (RF03, RF05)
create table public.remedios (
  id uuid primary key default gen_random_uuid(),
  idoso_id uuid not null references public.usuarios (id) on delete cascade,
  nome text not null check (char_length(nome) between 1 and 120),
  dosagem text not null check (char_length(dosagem) between 1 and 120),
  -- Caminho no bucket "fotos": <idoso_id>/remedios/<remedio_id>.jpg
  foto_referencia_path text,
  observacoes text check (observacoes is null or char_length(observacoes) <= 1000),
  -- false = pausado (RF05)
  ativo boolean not null default true,
  -- "Excluir" no app arquiva: o histórico de doses continua disponível
  arquivado_em timestamptz,
  criado_por uuid default auth.uid() references public.usuarios (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- Horário: pertence a 1 remédio e gera N doses (RF04)
create table public.horarios (
  id uuid primary key default gen_random_uuid(),
  remedio_id uuid not null references public.remedios (id) on delete cascade,
  -- Hora local do idoso. Para intervalo_horas, é a hora da primeira dose.
  hora time not null,
  recorrencia public.tipo_recorrencia not null default 'diaria',
  -- 0 = domingo ... 6 = sábado (mesma convenção de extract(dow) e Date.getDay())
  dias_semana smallint[],
  intervalo_horas smallint check (intervalo_horas between 1 and 168),
  data_inicio date not null default current_date,
  data_fim date,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  check (data_fim is null or data_fim >= data_inicio),
  check (
    (recorrencia = 'diaria' and dias_semana is null and intervalo_horas is null)
    or (
      recorrencia = 'dias_semana'
      and intervalo_horas is null
      and dias_semana is not null
      and cardinality(dias_semana) > 0
      and dias_semana <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]
    )
    or (recorrencia = 'intervalo_horas' and dias_semana is null and intervalo_horas is not null)
  )
);

-- Dose: uma tomada prevista. Gerada pelo servidor numa janela de 48 h
-- (public.gerar_doses) e também pode ser criada pelo app quando offline.
create table public.doses (
  -- O app pode gerar o id para funcionar offline (RNF04)
  id uuid primary key default gen_random_uuid(),
  horario_id uuid not null references public.horarios (id),
  -- Cópia do dono do remédio, preenchida por gatilho: simplifica RLS e consultas
  idoso_id uuid not null references public.usuarios (id) on delete cascade,
  previsto_para timestamptz not null,
  status public.status_dose not null default 'pendente',
  -- 0 = nenhum lembrete disparado; 1, 2, 3 = etapa do lembrete progressivo
  etapa_atual smallint not null default 0 check (etapa_atual between 0 and 3),
  -- RN03: "Daqui a pouco" reinicia o ciclo na etapa 1 a partir de adiado_ate
  adiamentos smallint not null default 0 check (adiamentos >= 0),
  adiado_ate timestamptz,
  atualizado_em timestamptz not null default now(),
  unique (horario_id, previsto_para)
);

-- Confirmação: 0 ou 1 por dose (RF07, RN02)
create table public.confirmacoes (
  id uuid primary key default gen_random_uuid(),
  dose_id uuid not null unique references public.doses (id) on delete cascade,
  -- Caminho no bucket "fotos": <idoso_id>/doses/<dose_id>.jpg
  -- Aceita nulo para permitir a "confirmação sem foto" (questão em aberto, seção 11).
  -- Por padrão o app exige a foto (RN02).
  foto_path text,
  -- Hora em que a pessoa confirmou no aparelho (pode ter sido offline, RNF04)
  confirmado_em timestamptz not null default now(),
  confirmado_por uuid default auth.uid() references public.usuarios (id) on delete set null,
  -- Hora em que o servidor recebeu
  recebido_em timestamptz not null default now(),
  check (confirmado_em <= recebido_em + interval '5 minutes')
);

-- Alerta: um por dose perdida para cada responsável vinculado (RN04, RF11)
create table public.alertas (
  id uuid primary key default gen_random_uuid(),
  dose_id uuid not null references public.doses (id) on delete cascade,
  responsavel_id uuid not null references public.usuarios (id) on delete cascade,
  enviado_em timestamptz not null default now(),
  -- Preenchido pela função que envia o push (ainda não implementada)
  push_enviado_em timestamptz,
  lido_em timestamptz,
  unique (dose_id, responsavel_id)
);

-- Dispositivo: token de push de cada celular (apoio ao serviço de push)
create table public.dispositivos (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null default auth.uid() references public.usuarios (id) on delete cascade,
  expo_push_token text not null unique,
  plataforma text not null check (plataforma in ('android', 'ios', 'web')),
  atualizado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Índices
-- ---------------------------------------------------------------------------

create index on public.convites (criado_por);
create index on public.vinculos (responsavel_id) where ativo;
create index on public.remedios (idoso_id);
create index on public.horarios (remedio_id);
create index on public.doses (idoso_id, previsto_para);
create index on public.doses (previsto_para) where status in ('pendente', 'atrasada');
create index on public.alertas (responsavel_id, enviado_em desc);
create index on public.dispositivos (usuario_id);

-- ---------------------------------------------------------------------------
-- Gatilhos de integridade
-- ---------------------------------------------------------------------------

create function public.tocar_atualizado_em()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;

create trigger remedios_atualizado_em
  before update on public.remedios
  for each row execute function public.tocar_atualizado_em();

create trigger dispositivos_atualizado_em
  before update on public.dispositivos
  for each row execute function public.tocar_atualizado_em();

-- Cria o registro em public.usuarios a partir dos metadados do cadastro:
-- supabase.auth.signUp({ options: { data: { nome, perfil, consentimento } } })
create function public.criar_usuario_para_auth()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.usuarios (id, nome, perfil, contato, consentimento_em)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'nome'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Sem nome'
    ),
    coalesce((new.raw_user_meta_data ->> 'perfil')::public.perfil_usuario, 'idoso'),
    coalesce(new.email, new.phone),
    case when (new.raw_user_meta_data ->> 'consentimento')::boolean then now() end
  );
  return new;
end;
$$;

create trigger ao_criar_usuario_auth
  after insert on auth.users
  for each row execute function public.criar_usuario_para_auth();

-- O dono da dose é sempre o dono do remédio, nunca o que o app enviar.
create function public.preencher_idoso_da_dose()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select r.idoso_id into new.idoso_id
  from public.horarios h
  join public.remedios r on r.id = h.remedio_id
  where h.id = new.horario_id;

  if new.idoso_id is null then
    raise exception 'Horário % não existe', new.horario_id using errcode = '23503';
  end if;
  return new;
end;
$$;

create trigger doses_preencher_idoso
  before insert on public.doses
  for each row execute function public.preencher_idoso_da_dose();

-- O app só move uma dose entre "pendente" e "atrasada" (lembrete e adiamento).
-- "tomada" vem de uma confirmação e "perdida" vem de public.marcar_doses_perdidas.
create function public.validar_dose_pelo_app()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' and new.status not in ('pendente', 'atrasada') then
      raise exception 'Uma dose nova precisa começar como pendente ou atrasada'
        using errcode = '42501';
    end if;

    if tg_op = 'UPDATE' and new.status is distinct from old.status and not (
      (old.status = 'pendente' and new.status = 'atrasada')
      or (old.status = 'atrasada' and new.status = 'pendente')
    ) then
      raise exception 'O app não pode mudar a dose de % para %', old.status, new.status
        using errcode = '42501';
    end if;
  end if;

  new.atualizado_em := now();
  return new;
end;
$$;

create trigger doses_validar_pelo_app
  before insert or update on public.doses
  for each row execute function public.validar_dose_pelo_app();

-- RN02/RN05: a confirmação fecha o ciclo da dose. Uma dose já perdida
-- passa a "tomada com atraso".
create function public.aplicar_confirmacao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.doses
  set status = case when status = 'perdida' then 'tomada_com_atraso'::public.status_dose
                    else 'tomada'::public.status_dose end
  where id = new.dose_id;
  return new;
end;
$$;

create trigger confirmacoes_aplicar
  after insert on public.confirmacoes
  for each row execute function public.aplicar_confirmacao();

-- ---------------------------------------------------------------------------
-- Geração de doses a partir dos horários
-- ---------------------------------------------------------------------------

-- Cria as doses que faltam entre agora e p_ate. Idempotente: a chave
-- (horario_id, previsto_para) impede duplicatas. Sem p_idoso, gera para todos.
-- Uso interno (gatilhos e agendamento); o app chama public.gerar_doses.
create function public.gerar_doses_internas(
  p_idoso uuid default null,
  p_ate timestamptz default now() + interval '48 hours'
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inseridas integer;
begin
  with alvo as (
    select
      h.id as horario_id,
      h.hora,
      h.recorrencia,
      h.dias_semana,
      h.intervalo_horas,
      h.data_inicio,
      h.data_fim,
      u.fuso_horario as fuso
    from public.horarios h
    join public.remedios r on r.id = h.remedio_id
    join public.usuarios u on u.id = r.idoso_id
    where h.ativo
      and r.ativo
      and r.arquivado_em is null
      and (p_idoso is null or r.idoso_id = p_idoso)
  ),
  por_dia as (
    -- diaria e dias_semana: no máximo uma dose por dia local
    select a.horario_id, (dia::date + a.hora) at time zone a.fuso as previsto_para
    from alvo a
    cross join lateral generate_series(
      greatest(a.data_inicio, (now() at time zone a.fuso)::date)::timestamp,
      least(coalesce(a.data_fim, 'infinity'::date), (p_ate at time zone a.fuso)::date)::timestamp,
      interval '1 day'
    ) as dia
    where a.recorrencia = 'diaria'
       or (a.recorrencia = 'dias_semana'
           and extract(dow from dia)::smallint = any (a.dias_semana))
  ),
  por_intervalo as (
    -- intervalo_horas: a partir de data_inicio + hora, a cada N horas
    select a.horario_id, inicio + make_interval(hours => a.intervalo_horas * k) as previsto_para
    from alvo a
    cross join lateral (
      select (a.data_inicio + a.hora) at time zone a.fuso as inicio
    ) base
    cross join lateral generate_series(
      greatest(0, ceil(extract(epoch from (now() - base.inicio)) / (a.intervalo_horas * 3600))::int),
      greatest(0, floor(extract(epoch from (p_ate - base.inicio)) / (a.intervalo_horas * 3600))::int)
    ) as k
    where a.recorrencia = 'intervalo_horas'
      and (a.data_fim is null
           or inicio + make_interval(hours => a.intervalo_horas * k)
              < ((a.data_fim + 1)::timestamp at time zone a.fuso))
  ),
  candidatas as (
    select * from por_dia
    union all
    select * from por_intervalo
  )
  insert into public.doses (horario_id, previsto_para)
  select horario_id, previsto_para
  from candidatas
  where previsto_para >= now() and previsto_para <= p_ate
  on conflict (horario_id, previsto_para) do nothing;

  get diagnostics v_inseridas = row_count;
  return v_inseridas;
end;
$$;

-- Quando um horário ou remédio muda, as doses futuras ainda pendentes são
-- refeitas. Doses já em andamento, tomadas ou perdidas ficam como estão.
create function public.refazer_doses_futuras()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_idoso uuid;
begin
  if tg_table_name = 'horarios' then
    select r.idoso_id into v_idoso from public.remedios r where r.id = new.remedio_id;

    if tg_op = 'UPDATE' then
      delete from public.doses d
      where d.horario_id = new.id
        and d.status = 'pendente'
        and d.previsto_para > now()
        and not exists (select 1 from public.confirmacoes c where c.dose_id = d.id);
    end if;
  else
    v_idoso := new.idoso_id;
    delete from public.doses d
    using public.horarios h
    where h.id = d.horario_id
      and h.remedio_id = new.id
      and d.status = 'pendente'
      and d.previsto_para > now()
      and not exists (select 1 from public.confirmacoes c where c.dose_id = d.id);
  end if;

  perform public.gerar_doses_internas(v_idoso);
  return null;
end;
$$;

create trigger horarios_refazer_doses
  after insert or update on public.horarios
  for each row execute function public.refazer_doses_futuras();

create trigger remedios_refazer_doses
  after update of ativo, arquivado_em on public.remedios
  for each row
  when (old.ativo is distinct from new.ativo or old.arquivado_em is distinct from new.arquivado_em)
  execute function public.refazer_doses_futuras();

-- Excluir um horário apaga as doses ainda não respondidas. Se houver histórico
-- (dose tomada ou perdida), a chave estrangeira impede a exclusão: o app deve
-- desativar o horário (ativo = false) ou arquivar o remédio.
create function public.limpar_doses_do_horario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.doses d
  where d.horario_id = old.id
    and d.status in ('pendente', 'atrasada')
    and not exists (select 1 from public.confirmacoes c where c.dose_id = d.id);
  return old;
end;
$$;

create trigger horarios_limpar_doses
  before delete on public.horarios
  for each row execute function public.limpar_doses_do_horario();

-- ---------------------------------------------------------------------------
-- Regra da dose perdida (RN04)
-- ---------------------------------------------------------------------------

-- Marca como "perdida" toda dose sem confirmação após as 3 etapas do lembrete e
-- cria um alerta para cada responsável vinculado. Rodada a cada minuto pelo
-- pg_cron (ver migração de agendamentos). Retorna quantas doses foram marcadas.
create function public.marcar_doses_perdidas()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_marcadas integer;
begin
  with perdidas as (
    update public.doses d
    set status = 'perdida', etapa_atual = 3
    from public.usuarios u
    where u.id = d.idoso_id
      and d.status in ('pendente', 'atrasada')
      and coalesce(d.adiado_ate, d.previsto_para)
          + make_interval(mins => u.minutos_por_etapa * 3) <= now()
    returning d.id, d.idoso_id
  ),
  novos_alertas as (
    insert into public.alertas (dose_id, responsavel_id)
    select p.id, v.responsavel_id
    from perdidas p
    join public.vinculos v on v.idoso_id = p.idoso_id and v.ativo
    on conflict (dose_id, responsavel_id) do nothing
    returning 1
  )
  select count(*) into v_marcadas from perdidas;

  return v_marcadas;
end;
$$;
