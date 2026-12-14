-- Tomei: regras de acesso (RLS)
-- RN07 / RNF05: só o idoso e os responsáveis vinculados a ele veem e alteram os
-- dados dele. O cuidador usa a conta do idoso, então não precisa de regra própria.
-- Nenhum acesso é dado ao papel "anon" (usuário sem login).

-- ---------------------------------------------------------------------------
-- Funções auxiliares usadas nas políticas
-- ---------------------------------------------------------------------------
-- security definer: consultam vinculos/remedios sem passar pelo RLS dessas
-- tabelas, o que evita recursão entre políticas.

create function public.eh_responsavel_de(p_idoso uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.vinculos v
    where v.idoso_id = p_idoso
      and v.responsavel_id = (select auth.uid())
      and v.ativo
  );
$$;

-- O próprio idoso ou um responsável vinculado e ativo.
create function public.pode_acessar_idoso(p_idoso uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_idoso is not null
     and (p_idoso = (select auth.uid()) or public.eh_responsavel_de(p_idoso));
$$;

-- Há vínculo ativo entre o usuário logado e p_outro, em qualquer direção.
create function public.esta_vinculado_a(p_outro uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.vinculos v
    where v.ativo
      and (
        (v.idoso_id = p_outro and v.responsavel_id = (select auth.uid()))
        or (v.responsavel_id = p_outro and v.idoso_id = (select auth.uid()))
      )
  );
$$;

create function public.idoso_do_remedio(p_remedio uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select r.idoso_id from public.remedios r where r.id = p_remedio;
$$;

create function public.idoso_da_dose(p_dose uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select d.idoso_id from public.doses d where d.id = p_dose;
$$;

-- ---------------------------------------------------------------------------
-- Funções chamadas pelo app (RPC)
-- ---------------------------------------------------------------------------

-- RF02: gera um código de 6 caracteres, válido por 24 h, sem letras ou números
-- que se confundem (0/O, 1/I).
create function public.gerar_convite()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_alfabeto constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_codigo text;
  v_tentativas integer := 0;
begin
  if (select auth.uid()) is null then
    raise exception 'É preciso entrar na conta' using errcode = '28000';
  end if;

  loop
    v_codigo := '';
    for i in 1..6 loop
      v_codigo := v_codigo || substr(c_alfabeto, 1 + floor(random() * length(c_alfabeto))::int, 1);
    end loop;

    begin
      insert into public.convites (codigo, criado_por) values (v_codigo, (select auth.uid()));
      return v_codigo;
    exception when unique_violation then
      v_tentativas := v_tentativas + 1;
      if v_tentativas >= 5 then
        raise;
      end if;
    end;
  end loop;
end;
$$;

-- RF02: quem digita o código fica vinculado a quem o gerou. Um dos dois precisa
-- ser idoso e o outro responsável. Reativa um vínculo desfeito antes.
-- Retorna o id do vínculo.
create function public.aceitar_convite(p_codigo text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_eu public.usuarios;
  v_outro public.usuarios;
  v_convite public.convites;
  v_vinculo uuid;
begin
  select * into v_eu from public.usuarios where id = (select auth.uid());
  if not found then
    raise exception 'É preciso entrar na conta' using errcode = '28000';
  end if;

  select * into v_convite
  from public.convites
  where codigo = upper(regexp_replace(p_codigo, '\s', '', 'g'))
  for update;

  if not found or v_convite.usado_em is not null or v_convite.expira_em < now() then
    raise exception 'Código inválido ou vencido' using errcode = 'P0002';
  end if;

  if v_convite.criado_por = v_eu.id then
    raise exception 'Digite este código no celular da outra pessoa' using errcode = '22023';
  end if;

  select * into v_outro from public.usuarios where id = v_convite.criado_por;
  if v_outro.perfil = v_eu.perfil then
    raise exception 'O código precisa ligar um idoso a um responsável' using errcode = '22023';
  end if;

  insert into public.vinculos (idoso_id, responsavel_id)
  values (
    case when v_eu.perfil = 'idoso' then v_eu.id else v_outro.id end,
    case when v_eu.perfil = 'responsavel' then v_eu.id else v_outro.id end
  )
  on conflict (idoso_id, responsavel_id) do update set ativo = true
  returning id into v_vinculo;

  update public.convites
  set usado_em = now(), usado_por = v_eu.id
  where codigo = v_convite.codigo;

  return v_vinculo;
end;
$$;

-- Gera as doses das próximas 48 h de um idoso. O app chama depois de sincronizar.
create function public.gerar_doses(p_idoso uuid)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.pode_acessar_idoso(p_idoso) then
    raise exception 'Sem permissão para este idoso' using errcode = '42501';
  end if;
  return public.gerar_doses_internas(p_idoso);
end;
$$;

-- ---------------------------------------------------------------------------
-- Privilégios
-- ---------------------------------------------------------------------------
-- O Supabase concede tudo a anon/authenticated por padrão e deixa o RLS
-- filtrar. Aqui fechamos o que não deve ser usado nem com RLS.

revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function
  public.eh_responsavel_de(uuid),
  public.pode_acessar_idoso(uuid),
  public.esta_vinculado_a(uuid),
  public.idoso_do_remedio(uuid),
  public.idoso_da_dose(uuid),
  public.gerar_convite(),
  public.aceitar_convite(text),
  public.gerar_doses(uuid)
to authenticated;

-- Colunas que o app pode alterar. O resto é fixo ou controlado pelo servidor.
revoke insert, update on public.usuarios from authenticated;
grant update (nome, contato, tamanho_fonte, fuso_horario, minutos_por_etapa, consentimento_em)
  on public.usuarios to authenticated;

revoke insert, update on public.convites from authenticated;

revoke insert, update on public.vinculos from authenticated;
grant update (ativo) on public.vinculos to authenticated;

revoke update on public.doses from authenticated;
grant update (status, etapa_atual, adiamentos, adiado_ate) on public.doses to authenticated;

revoke update, delete on public.confirmacoes from authenticated;

revoke insert, update, delete on public.alertas from authenticated;
grant update (lido_em) on public.alertas to authenticated;

-- ---------------------------------------------------------------------------
-- Políticas
-- ---------------------------------------------------------------------------

alter table public.usuarios enable row level security;
alter table public.convites enable row level security;
alter table public.vinculos enable row level security;
alter table public.remedios enable row level security;
alter table public.horarios enable row level security;
alter table public.doses enable row level security;
alter table public.confirmacoes enable row level security;
alter table public.alertas enable row level security;
alter table public.dispositivos enable row level security;

-- usuarios: cada um vê a si e às pessoas vinculadas; só altera a si mesmo.
-- A criação é feita pelo gatilho de auth.users.
create policy "usuarios: ver a si e aos vinculados"
  on public.usuarios for select to authenticated
  using (id = (select auth.uid()) or public.esta_vinculado_a(id));

create policy "usuarios: alterar a si mesmo"
  on public.usuarios for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- convites: cada um vê e cancela os que gerou. Criação e uso só por RPC.
create policy "convites: ver os próprios"
  on public.convites for select to authenticated
  using (criado_por = (select auth.uid()));

create policy "convites: cancelar os próprios"
  on public.convites for delete to authenticated
  using (criado_por = (select auth.uid()));

-- vinculos: as duas pontas veem o vínculo e qualquer uma pode desfazê-lo.
-- Reativar só com um novo código (aceitar_convite).
create policy "vinculos: ver os próprios"
  on public.vinculos for select to authenticated
  using (idoso_id = (select auth.uid()) or responsavel_id = (select auth.uid()));

create policy "vinculos: desfazer"
  on public.vinculos for update to authenticated
  using (idoso_id = (select auth.uid()) or responsavel_id = (select auth.uid()))
  with check (not ativo);

-- remedios: idoso e responsáveis vinculados cadastram, editam e excluem (RF03, RF05).
create policy "remedios: ver"
  on public.remedios for select to authenticated
  using (public.pode_acessar_idoso(idoso_id));

create policy "remedios: cadastrar"
  on public.remedios for insert to authenticated
  with check (public.pode_acessar_idoso(idoso_id));

create policy "remedios: editar"
  on public.remedios for update to authenticated
  using (public.pode_acessar_idoso(idoso_id))
  with check (public.pode_acessar_idoso(idoso_id));

create policy "remedios: excluir"
  on public.remedios for delete to authenticated
  using (public.pode_acessar_idoso(idoso_id));

-- horarios: mesmas regras do remédio a que pertencem (RF04, RF05).
create policy "horarios: ver"
  on public.horarios for select to authenticated
  using (public.pode_acessar_idoso(public.idoso_do_remedio(remedio_id)));

create policy "horarios: cadastrar"
  on public.horarios for insert to authenticated
  with check (public.pode_acessar_idoso(public.idoso_do_remedio(remedio_id)));

create policy "horarios: editar"
  on public.horarios for update to authenticated
  using (public.pode_acessar_idoso(public.idoso_do_remedio(remedio_id)))
  with check (public.pode_acessar_idoso(public.idoso_do_remedio(remedio_id)));

create policy "horarios: excluir"
  on public.horarios for delete to authenticated
  using (public.pode_acessar_idoso(public.idoso_do_remedio(remedio_id)));

-- doses: idoso e responsáveis veem (RF09). Só o aparelho do idoso cria doses
-- (modo offline) e atualiza a etapa do lembrete.
create policy "doses: ver"
  on public.doses for select to authenticated
  using (public.pode_acessar_idoso(idoso_id));

create policy "doses: idoso cria"
  on public.doses for insert to authenticated
  with check (idoso_id = (select auth.uid()));

create policy "doses: idoso atualiza lembrete"
  on public.doses for update to authenticated
  using (idoso_id = (select auth.uid()))
  with check (idoso_id = (select auth.uid()));

-- confirmacoes: idoso e responsáveis veem (RF10); só o idoso confirma (RF07).
create policy "confirmacoes: ver"
  on public.confirmacoes for select to authenticated
  using (public.pode_acessar_idoso(public.idoso_da_dose(dose_id)));

create policy "confirmacoes: idoso confirma"
  on public.confirmacoes for insert to authenticated
  with check (
    confirmado_por = (select auth.uid())
    and public.idoso_da_dose(dose_id) = (select auth.uid())
  );

-- alertas: cada responsável vê e marca como lidos os seus (RF11).
create policy "alertas: ver os próprios"
  on public.alertas for select to authenticated
  using (responsavel_id = (select auth.uid()));

create policy "alertas: marcar como lido"
  on public.alertas for update to authenticated
  using (responsavel_id = (select auth.uid()))
  with check (responsavel_id = (select auth.uid()));

-- dispositivos: cada um gerencia os próprios tokens de push.
create policy "dispositivos: gerenciar os próprios"
  on public.dispositivos for all to authenticated
  using (usuario_id = (select auth.uid()))
  with check (usuario_id = (select auth.uid()));
