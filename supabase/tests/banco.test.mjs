// Testes do esquema e das regras de acesso, sem Docker.
// Roda as migrações num Postgres em memória (PGlite) com uma imitação mínima
// dos esquemas auth e storage do Supabase. A migração do pg_cron é pulada.
//
//   npm run test:db

import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';

const PASTA_MIGRACOES = join(import.meta.dirname, '..', 'migrations');

const IMITACAO_SUPABASE = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;

  create schema auth;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text,
    phone text,
    raw_user_meta_data jsonb not null default '{}'
  );
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;

  create schema storage;
  create table storage.buckets (
    id text primary key, name text not null, public boolean default false,
    file_size_limit bigint, allowed_mime_types text[]
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets (id),
    name text not null
  );
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as $$
    select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1]
  $$;
  grant usage on schema storage to anon, authenticated;
  grant all on storage.objects to anon, authenticated;
  grant execute on function storage.foldername(text) to anon, authenticated;

  -- Igual ao Supabase: tudo liberado por padrão, o RLS filtra
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`;

const IDOSO = '11111111-1111-4111-8111-111111111111';
const RESPONSAVEL = '22222222-2222-4222-8222-222222222222';
const ESTRANHO = '33333333-3333-4333-8333-333333333333';
const OUTRO_IDOSO = '44444444-4444-4444-8444-444444444444';

let db;

async function como(usuario) {
  await db.exec('reset role');
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [usuario ?? '']);
  await db.exec(usuario ? 'set role authenticated' : 'set role anon');
}

async function comoServidor() {
  await db.exec('reset role');
  await db.query(`select set_config('request.jwt.claim.sub', '', false)`);
}

async function linhas(sql, params) {
  return (await db.query(sql, params)).rows;
}

async function deveFalhar(promessa, padrao) {
  await assert.rejects(promessa, padrao);
}

async function novoRemedio(idoso, nome = 'Losartana') {
  const [r] = await linhas(
    `insert into public.remedios (idoso_id, nome, dosagem) values ($1, $2, '50 mg') returning id`,
    [idoso, nome],
  );
  return r.id;
}

before(async () => {
  db = new PGlite();
  await db.exec(IMITACAO_SUPABASE);

  const migracoes = readdirSync(PASTA_MIGRACOES)
    .filter((f) => f.endsWith('.sql') && !f.includes('agendamentos'))
    .sort();
  for (const arquivo of migracoes) {
    await db.exec(readFileSync(join(PASTA_MIGRACOES, arquivo), 'utf8'));
  }

  await db.query(
    `insert into auth.users (id, email, raw_user_meta_data) values
      ($1, 'idoso@tomei.test', '{"nome":"Dona Maria","perfil":"idoso","consentimento":true}'),
      ($2, 'resp@tomei.test', '{"nome":"Carlos","perfil":"responsavel"}'),
      ($3, 'estranho@tomei.test', '{"nome":"Estranho","perfil":"responsavel"}'),
      ($4, 'outro@tomei.test', '{"perfil":"idoso"}')`,
    [IDOSO, RESPONSAVEL, ESTRANHO, OUTRO_IDOSO],
  );
});

after(async () => {
  await db?.close();
});

describe('cadastro', () => {
  test('cria o usuário a partir dos metadados do Auth', async () => {
    await comoServidor();
    const rows = await linhas(
      `select id, nome, perfil, consentimento_em is not null as consentiu from public.usuarios order by nome`,
    );
    assert.deepEqual(
      rows.map((r) => [r.nome, r.perfil, r.consentiu]),
      [
        ['Carlos', 'responsavel', false],
        ['Dona Maria', 'idoso', true],
        ['Estranho', 'responsavel', false],
        ['outro', 'idoso', false],
      ],
    );
  });

  test('usuário não troca o próprio perfil', async () => {
    await como(IDOSO);
    await deveFalhar(
      db.query(`update public.usuarios set perfil = 'responsavel' where id = $1`, [IDOSO]),
      /permission denied/,
    );
    await db.query(`update public.usuarios set tamanho_fonte = 'muito_grande' where id = $1`, [IDOSO]);
  });
});

describe('vínculo por código (RF02)', () => {
  test('responsável digita o código gerado pelo idoso', async () => {
    await como(IDOSO);
    const [{ codigo }] = await linhas(`select public.gerar_convite() as codigo`);
    assert.match(codigo, /^[A-HJ-NP-Z2-9]{6}$/);

    await como(IDOSO);
    await deveFalhar(db.query(`select public.aceitar_convite($1)`, [codigo]), /outra pessoa/);

    await como(RESPONSAVEL);
    await db.query(`select public.aceitar_convite($1)`, [codigo.toLowerCase()]);

    await como(ESTRANHO);
    await deveFalhar(db.query(`select public.aceitar_convite($1)`, [codigo]), /inválido ou vencido/);
  });

  test('dois idosos não se vinculam', async () => {
    await como(OUTRO_IDOSO);
    const [{ codigo }] = await linhas(`select public.gerar_convite() as codigo`);
    await como(IDOSO);
    await deveFalhar(db.query(`select public.aceitar_convite($1)`, [codigo]), /idoso a um responsável/);
  });

  test('cada um vê só os próprios vínculos e os nomes de quem está vinculado', async () => {
    await como(RESPONSAVEL);
    assert.equal((await linhas(`select * from public.vinculos`)).length, 1);
    const nomes = (await linhas(`select nome from public.usuarios order by nome`)).map((r) => r.nome);
    assert.deepEqual(nomes, ['Carlos', 'Dona Maria']);

    await como(ESTRANHO);
    assert.equal((await linhas(`select * from public.vinculos`)).length, 0);
    assert.deepEqual((await linhas(`select nome from public.usuarios`)).map((r) => r.nome), ['Estranho']);
  });

  test('vínculo só nasce de um código; desfeito, não é reativado direto', async () => {
    await como(ESTRANHO);
    await deveFalhar(
      db.query(`insert into public.vinculos (idoso_id, responsavel_id) values ($1, $2)`, [IDOSO, ESTRANHO]),
      /permission denied/,
    );

    await como(OUTRO_IDOSO);
    const [{ codigo }] = await linhas(`select public.gerar_convite() as codigo`);
    await como(ESTRANHO);
    await db.query(`select public.aceitar_convite($1)`, [codigo]);
    await db.query(`update public.vinculos set ativo = false where idoso_id = $1`, [OUTRO_IDOSO]);
    await deveFalhar(
      db.query(`update public.vinculos set ativo = true where idoso_id = $1`, [OUTRO_IDOSO]),
      /row-level security/,
    );
    assert.equal((await linhas(`select * from public.remedios`)).length, 0);
  });
});

describe('remédios e horários (RF03–RF05, RN07)', () => {
  let remedio;

  test('responsável vinculado cadastra remédio do idoso; estranho não', async () => {
    await como(RESPONSAVEL);
    remedio = await novoRemedio(IDOSO);

    await como(ESTRANHO);
    await deveFalhar(novoRemedio(IDOSO), /row-level security/);
    assert.equal((await linhas(`select * from public.remedios`)).length, 0);

    await como(IDOSO);
    assert.equal((await linhas(`select * from public.remedios`)).length, 1);
  });

  test('horário diário gera as doses das próximas 48 h no horário local', async () => {
    await como(RESPONSAVEL);
    const [h] = await linhas(
      `insert into public.horarios (remedio_id, hora) values ($1, '08:00') returning id`,
      [remedio],
    );
    const doses = await linhas(
      `select to_char(previsto_para at time zone 'America/Sao_Paulo', 'HH24:MI') as hora
       from public.doses where horario_id = $1`,
      [h.id],
    );
    assert.ok(doses.length >= 2 && doses.length <= 3, `esperava 2 ou 3 doses, veio ${doses.length}`);
    assert.ok(doses.every((d) => d.hora === '08:00'));
  });

  test('horário por dias da semana só gera nos dias escolhidos', async () => {
    await como(IDOSO);
    const [h] = await linhas(
      `insert into public.horarios (remedio_id, hora, recorrencia, dias_semana)
       values ($1, '09:00', 'dias_semana', '{1,3,5}') returning id`,
      [remedio],
    );
    const dias = await linhas(
      `select extract(dow from previsto_para at time zone 'America/Sao_Paulo')::int as dia
       from public.doses where horario_id = $1`,
      [h.id],
    );
    assert.ok(dias.every((d) => [1, 3, 5].includes(d.dia)));
  });

  test('horário por intervalo gera doses a cada N horas', async () => {
    await como(IDOSO);
    const [h] = await linhas(
      `insert into public.horarios (remedio_id, hora, recorrencia, intervalo_horas, data_inicio)
       values ($1, '06:00', 'intervalo_horas', 8, current_date - 3) returning id`,
      [remedio],
    );
    const doses = await linhas(
      `select previsto_para from public.doses where horario_id = $1 order by previsto_para`,
      [h.id],
    );
    assert.ok(doses.length >= 5, `esperava ao menos 5 doses em 48 h, veio ${doses.length}`);
    for (let i = 1; i < doses.length; i++) {
      assert.equal(doses[i].previsto_para - doses[i - 1].previsto_para, 8 * 3600 * 1000);
    }
  });

  test('recorrência inconsistente é recusada', async () => {
    await como(IDOSO);
    await deveFalhar(
      db.query(
        `insert into public.horarios (remedio_id, hora, recorrencia) values ($1, '10:00', 'dias_semana')`,
        [remedio],
      ),
      /check constraint/,
    );
  });

  test('pausar o remédio apaga as doses futuras pendentes; reativar recria', async () => {
    await como(RESPONSAVEL);
    await db.query(`update public.remedios set ativo = false where id = $1`, [remedio]);
    const [{ n: pausado }] = await linhas(
      `select count(*)::int as n from public.doses d join public.horarios h on h.id = d.horario_id
       where h.remedio_id = $1`,
      [remedio],
    );
    assert.equal(pausado, 0);

    await db.query(`update public.remedios set ativo = true where id = $1`, [remedio]);
    const [{ n: ativo }] = await linhas(
      `select count(*)::int as n from public.doses d join public.horarios h on h.id = d.horario_id
       where h.remedio_id = $1`,
      [remedio],
    );
    assert.ok(ativo > 0);
  });

  // O que a tela de remédio faz (src/lib/remedios.ts): editar, mudar e tirar
  // horário (ativo = false) e arquivar, sempre por update.
  test('responsável edita, tira horário e arquiva; estranho não muda nada', async () => {
    await como(RESPONSAVEL);
    const outro = await novoRemedio(IDOSO, 'Sinvastatina');
    const [h] = await linhas(
      `insert into public.horarios (remedio_id, hora, data_inicio) values ($1, '21:00', current_date) returning id`,
      [outro],
    );
    const dosesDoHorario = async () =>
      (await linhas(`select count(*)::int as n from public.doses where horario_id = $1`, [h.id]))[0].n;
    assert.ok((await dosesDoHorario()) > 0);

    await como(ESTRANHO);
    const tentativas = [
      db.query(`update public.remedios set nome = 'Trocado' where id = $1`, [outro]),
      db.query(`update public.horarios set ativo = false where id = $1`, [h.id]),
      db.query(`update public.remedios set arquivado_em = now() where id = $1`, [outro]),
    ];
    for (const r of await Promise.all(tentativas)) assert.equal(r.affectedRows, 0);

    await como(RESPONSAVEL);
    await db.query(
      `update public.remedios set nome = 'Sinvastatina 20', foto_referencia_path = $2 where id = $1`,
      [outro, `${IDOSO}/remedios/${outro}.jpg`],
    );
    await db.query(`update public.horarios set hora = '22:00' where id = $1`, [h.id]);
    const horas = await linhas(
      `select distinct to_char(previsto_para at time zone 'America/Sao_Paulo', 'HH24:MI') as hora
       from public.doses where horario_id = $1`,
      [h.id],
    );
    assert.deepEqual(horas, [{ hora: '22:00' }]);

    await db.query(`update public.horarios set ativo = false where id = $1`, [h.id]);
    assert.equal(await dosesDoHorario(), 0);

    await db.query(`update public.remedios set arquivado_em = now() where id = $1`, [outro]);
    await como(IDOSO);
    const [arquivado] = await linhas(`select nome, arquivado_em from public.remedios where id = $1`, [outro]);
    assert.equal(arquivado.nome, 'Sinvastatina 20');
    assert.ok(arquivado.arquivado_em);
  });
});

describe('ciclo da dose (RN02–RN06)', () => {
  let dose;
  let remedio;

  before(async () => {
    await como(IDOSO);
    remedio = await novoRemedio(IDOSO, 'Metformina');
    await db.query(`insert into public.horarios (remedio_id, hora) values ($1, '13:00')`, [remedio]);
    [dose] = await linhas(
      `select d.id from public.doses d join public.horarios h on h.id = d.horario_id
       where h.remedio_id = $1 order by previsto_para limit 1`,
      [remedio],
    );
  });

  test('o app só alterna entre pendente e atrasada', async () => {
    await como(IDOSO);
    await db.query(`update public.doses set status = 'atrasada', etapa_atual = 2 where id = $1`, [dose.id]);
    await deveFalhar(
      db.query(`update public.doses set status = 'tomada' where id = $1`, [dose.id]),
      /não pode mudar a dose/,
    );
  });

  test('responsável não confirma nem altera a dose', async () => {
    await como(RESPONSAVEL);
    await deveFalhar(
      db.query(`insert into public.confirmacoes (dose_id, foto_path) values ($1, 'x')`, [dose.id]),
      /row-level security/,
    );
    const r = await db.query(`update public.doses set etapa_atual = 3 where id = $1`, [dose.id]);
    assert.equal(r.affectedRows, 0);
  });

  test('a foto do idoso confirma a dose', async () => {
    await como(IDOSO);
    await db.query(`insert into public.confirmacoes (dose_id, foto_path) values ($1, $2)`, [
      dose.id,
      `${IDOSO}/doses/${dose.id}.jpg`,
    ]);
    const [{ status }] = await linhas(`select status from public.doses where id = $1`, [dose.id]);
    assert.equal(status, 'tomada');
  });

  test('o responsável vê a confirmação; o estranho não', async () => {
    await como(RESPONSAVEL);
    assert.equal((await linhas(`select * from public.confirmacoes where dose_id = $1`, [dose.id])).length, 1);
    await como(ESTRANHO);
    assert.equal((await linhas(`select * from public.confirmacoes`)).length, 0);
    assert.equal((await linhas(`select * from public.doses`)).length, 0);
  });

  test('sem resposta após 3 etapas a dose vira perdida e o responsável recebe alerta', async () => {
    // Duas doses no passado: uma além das 3 etapas de 10 min, outra ainda na etapa 1
    await comoServidor();
    const [atrasada, recente] = await linhas(
      `insert into public.doses (horario_id, previsto_para)
       select h.id, now() - x.atraso
       from public.horarios h,
            (values (interval '31 minutes', 1), (interval '5 minutes', 2)) as x (atraso, ordem)
       where h.remedio_id = $1
       order by x.ordem
       returning id`,
      [remedio],
    );

    const [{ marcadas }] = await linhas(`select public.marcar_doses_perdidas() as marcadas`);
    assert.equal(marcadas, 1);

    const status = await linhas(`select id, status from public.doses where id in ($1, $2)`, [
      atrasada.id,
      recente.id,
    ]);
    assert.deepEqual(
      Object.fromEntries(status.map((s) => [s.id, s.status])),
      { [atrasada.id]: 'perdida', [recente.id]: 'pendente' },
    );

    await como(RESPONSAVEL);
    const alertas = await linhas(`select * from public.alertas`);
    assert.equal(alertas.length, 1);
    await db.query(`update public.alertas set lido_em = now() where id = $1`, [alertas[0].id]);

    await como(IDOSO);
    assert.equal((await linhas(`select * from public.alertas`)).length, 0);

    // RN05: confirmar depois marca "tomada com atraso"
    await db.query(`insert into public.confirmacoes (dose_id) values ($1)`, [atrasada.id]);
    const [{ status: depois }] = await linhas(`select status from public.doses where id = $1`, [atrasada.id]);
    assert.equal(depois, 'tomada_com_atraso');
  });

  test('o app não chama a rotina da dose perdida', async () => {
    await como(IDOSO);
    await deveFalhar(db.query(`select public.marcar_doses_perdidas()`), /permission denied/);
  });

  test('horário com histórico não é excluído; arquivar o remédio funciona', async () => {
    await como(IDOSO);
    await deveFalhar(
      db.query(`delete from public.horarios where remedio_id = $1`, [remedio]),
      /foreign key/,
    );
    await db.query(`update public.remedios set arquivado_em = now() where id = $1`, [remedio]);
  });
});

describe('fotos (RN07)', () => {
  test('quem acompanha envia e vê foto de remédio; estranho não', async () => {
    await como(RESPONSAVEL);
    await db.query(`insert into storage.objects (bucket_id, name) values ('fotos', $1)`, [
      `${IDOSO}/remedios/r1.jpg`,
    ]);
    await como(ESTRANHO);
    await deveFalhar(
      db.query(`insert into storage.objects (bucket_id, name) values ('fotos', $1)`, [`${IDOSO}/remedios/r2.jpg`]),
      /row-level security/,
    );
    assert.equal((await linhas(`select * from storage.objects`)).length, 0);
  });

  test('só o idoso envia foto de dose', async () => {
    await como(RESPONSAVEL);
    await deveFalhar(
      db.query(`insert into storage.objects (bucket_id, name) values ('fotos', $1)`, [`${IDOSO}/doses/d1.jpg`]),
      /row-level security/,
    );
    await como(IDOSO);
    await db.query(`insert into storage.objects (bucket_id, name) values ('fotos', $1)`, [`${IDOSO}/doses/d1.jpg`]);
    await como(RESPONSAVEL);
    assert.equal((await linhas(`select * from storage.objects`)).length, 2);
  });

  test('caminho fora do padrão é recusado', async () => {
    await como(IDOSO);
    await deveFalhar(
      db.query(`insert into storage.objects (bucket_id, name) values ('fotos', 'qualquer/coisa.jpg')`),
      /row-level security/,
    );
  });
});

describe('push dos alertas (RF11)', () => {
  let remedio;
  let dosePerdida;

  before(async () => {
    await como(IDOSO);
    remedio = await novoRemedio(IDOSO, 'Sinvastatina');
    await db.query(`insert into public.horarios (remedio_id, hora) values ($1, '20:00')`, [remedio]);

    await comoServidor();
    [dosePerdida] = await linhas(
      `insert into public.doses (horario_id, previsto_para)
       select h.id, now() - interval '40 minutes' from public.horarios h where h.remedio_id = $1
       returning id`,
      [remedio],
    );
    await db.query(`select public.marcar_doses_perdidas()`);
  });

  test('cada um cadastra e vê só os próprios aparelhos', async () => {
    await como(RESPONSAVEL);
    await db.query(
      `insert into public.dispositivos (expo_push_token, plataforma) values ('ExponentPushToken[resp]', 'android')`,
    );

    await como(ESTRANHO);
    assert.equal((await linhas(`select * from public.dispositivos`)).length, 0);
    await deveFalhar(
      db.query(
        `insert into public.dispositivos (usuario_id, expo_push_token, plataforma)
         values ($1, 'ExponentPushToken[falso]', 'ios')`,
        [RESPONSAVEL],
      ),
      /row-level security/,
    );
    const r = await db.query(`delete from public.dispositivos where expo_push_token = 'ExponentPushToken[resp]'`);
    assert.equal(r.affectedRows, 0);
  });

  test('o app não chama a reserva de alertas', async () => {
    await como(RESPONSAVEL);
    await deveFalhar(db.query(`select * from public.reservar_alertas_para_push()`), /permission denied/);
  });

  test('o alerta sai uma vez só, com o nome, a hora local e os aparelhos do responsável', async () => {
    await comoServidor();
    const reservados = await linhas(`select * from public.reservar_alertas_para_push()`);
    assert.equal(reservados.length, 1, 'só o alerta novo e não lido vira push');

    const [{ hora }] = await linhas(
      `select to_char(previsto_para at time zone 'America/Sao_Paulo', 'HH24:MI') as hora
       from public.doses where id = $1`,
      [dosePerdida.id],
    );
    const [alerta] = reservados;
    assert.equal(alerta.dose_id, dosePerdida.id);
    assert.equal(alerta.idoso_id, IDOSO);
    assert.equal(alerta.responsavel_id, RESPONSAVEL);
    assert.equal(alerta.idoso_nome, 'Dona Maria');
    assert.equal(alerta.remedio_nome, 'Sinvastatina');
    assert.equal(alerta.hora_prevista, hora);
    assert.deepEqual(alerta.tokens, ['ExponentPushToken[resp]']);

    assert.equal((await linhas(`select * from public.reservar_alertas_para_push()`)).length, 0);
    const [{ n }] = await linhas(`select count(*)::int as n from public.alertas where push_enviado_em is null`);
    assert.equal(n, 0, 'o alerta já lido também foi marcado, para não ser relido');
  });

  test('alerta antigo ou de vínculo desfeito não vira push', async () => {
    await comoServidor();
    const [antiga, semVinculo] = await linhas(
      `insert into public.doses (horario_id, previsto_para)
       select h.id, now() - x.atraso
       from public.horarios h,
            (values (interval '14 hours', 1), (interval '50 minutes', 2)) as x (atraso, ordem)
       where h.remedio_id = $1
       order by x.ordem
       returning id`,
      [remedio],
    );
    await db.query(
      `insert into public.alertas (dose_id, responsavel_id, enviado_em) values
         ($1, $3, now() - interval '13 hours'),
         ($2, $4, now())`,
      [antiga.id, semVinculo.id, RESPONSAVEL, ESTRANHO],
    );
    assert.equal((await linhas(`select * from public.reservar_alertas_para_push()`)).length, 0);
    const [{ n }] = await linhas(`select count(*)::int as n from public.alertas where push_enviado_em is null`);
    assert.equal(n, 0);
  });
});

describe('sem login (anon)', () => {
  test('não lê nada nem chama as funções', async () => {
    await como(null);
    await deveFalhar(db.query(`select * from public.remedios`), /permission denied/);
    await deveFalhar(db.query(`select public.gerar_convite()`), /permission denied/);
  });
});
