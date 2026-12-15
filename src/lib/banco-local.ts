// Banco local no celular (expo-sqlite): as doses das próximas 48 h e a fila
// de confirmações feitas sem internet (RNF03, RNF04). Na web, o Metro usa
// banco-local.web.ts, que guarda só em memória.
//
// Datas ficam como milissegundos (inteiro). As funções aqui não falam com o
// Supabase: quem envia e busca é src/lib/sincronizacao.ts.

import * as SQLite from 'expo-sqlite';

import type { StatusDose } from '@/domain/doses';
import type { ConfirmacaoNaFila, DoseDoServidor, DoseGuardada, MudancaDoLembrete } from '@/lib/tipos-locais';

const VERSAO = 1;

let aberto: Promise<SQLite.SQLiteDatabase> | null = null;

function banco() {
  aberto ??= (async () => {
    const db = await SQLite.openDatabaseAsync('tomei.db');
    const linha = await db.getFirstAsync<{ user_version: number }>('pragma user_version');
    if ((linha?.user_version ?? 0) < VERSAO) {
      await db.execAsync(`
        pragma journal_mode = wal;
        create table if not exists doses (
          id text primary key not null,
          idoso_id text not null,
          remedio_id text not null,
          previsto_para integer not null,
          status text not null,
          etapa_atual integer not null default 0,
          adiamentos integer not null default 0,
          adiado_ate integer,
          nome text not null,
          dosagem text not null,
          foto_remedio_path text,
          alterada integer not null default 0
        );
        create index if not exists doses_por_idoso on doses (idoso_id, previsto_para);
        create table if not exists fila_confirmacoes (
          dose_id text primary key not null,
          idoso_id text not null,
          foto_uri text not null,
          confirmado_em integer not null,
          tentativas integer not null default 0,
          foto_enviada integer not null default 0
        );
        pragma user_version = ${VERSAO};
      `);
    }
    return db;
  })().catch((erro) => {
    aberto = null;
    throw erro;
  });
  return aberto;
}

type LinhaDose = {
  id: string;
  idoso_id: string;
  remedio_id: string;
  previsto_para: number;
  status: StatusDose;
  etapa_atual: number;
  adiamentos: number;
  adiado_ate: number | null;
  nome: string;
  dosagem: string;
  foto_remedio_path: string | null;
  alterada: number;
  confirmado_em_local: number | null;
};

function paraDose(l: LinhaDose): DoseGuardada {
  return {
    id: l.id,
    idosoId: l.idoso_id,
    remedioId: l.remedio_id,
    previstoPara: new Date(l.previsto_para),
    status: l.status,
    etapaAtual: l.etapa_atual,
    adiamentos: l.adiamentos,
    adiadoAte: l.adiado_ate === null ? null : new Date(l.adiado_ate),
    nome: l.nome,
    dosagem: l.dosagem,
    fotoRemedioPath: l.foto_remedio_path,
    alteradaNoAparelho: l.alterada === 1,
    confirmadoEmLocal: l.confirmado_em_local === null ? null : new Date(l.confirmado_em_local),
  };
}

const SELECT_DOSES = `
  select d.*, f.confirmado_em as confirmado_em_local
  from doses d
  left join fila_confirmacoes f on f.dose_id = d.id
`;

/** Doses guardadas do idoso, em ordem de horário, já com as confirmações da fila. */
export async function listarDoses(idosoId: string): Promise<DoseGuardada[]> {
  const db = await banco();
  const linhas = await db.getAllAsync<LinhaDose>(`${SELECT_DOSES} where d.idoso_id = ? order by d.previsto_para`, [
    idosoId,
  ]);
  return linhas.map(paraDose);
}

export async function obterDose(doseId: string): Promise<DoseGuardada | null> {
  const db = await banco();
  const linha = await db.getFirstAsync<LinhaDose>(`${SELECT_DOSES} where d.id = ?`, [doseId]);
  return linha ? paraDose(linha) : null;
}

/**
 * Troca as doses do idoso entre `de` e `ate` pelas que vieram do servidor.
 * Um "Daqui a pouco" ainda não enviado continua valendo enquanto a dose está
 * aberta no servidor. Doses com confirmação na fila nunca são apagadas.
 */
export async function salvarDosesDoServidor(idosoId: string, doses: DoseDoServidor[], de: Date, ate: Date) {
  const db = await banco();
  await db.withTransactionAsync(async () => {
    for (const d of doses) {
      await db.runAsync(
        `insert into doses (id, idoso_id, remedio_id, previsto_para, status, etapa_atual, adiamentos,
                            adiado_ate, nome, dosagem, foto_remedio_path, alterada)
         values ($id, $idoso, $remedio, $previsto, $status, $etapa, $adiamentos, $adiado, $nome, $dosagem, $foto, 0)
         on conflict (id) do update set
           idoso_id = excluded.idoso_id,
           remedio_id = excluded.remedio_id,
           previsto_para = excluded.previsto_para,
           nome = excluded.nome,
           dosagem = excluded.dosagem,
           foto_remedio_path = excluded.foto_remedio_path,
           status = iif(doses.alterada = 1 and excluded.status in ('pendente', 'atrasada'), doses.status, excluded.status),
           etapa_atual = iif(doses.alterada = 1 and excluded.status in ('pendente', 'atrasada'), doses.etapa_atual, excluded.etapa_atual),
           adiamentos = iif(doses.alterada = 1 and excluded.status in ('pendente', 'atrasada'), doses.adiamentos, excluded.adiamentos),
           adiado_ate = iif(doses.alterada = 1 and excluded.status in ('pendente', 'atrasada'), doses.adiado_ate, excluded.adiado_ate),
           alterada = iif(doses.alterada = 1 and excluded.status in ('pendente', 'atrasada'), 1, 0)`,
        {
          $id: d.id,
          $idoso: d.idosoId,
          $remedio: d.remedioId,
          $previsto: d.previstoPara.getTime(),
          $status: d.status,
          $etapa: d.etapaAtual,
          $adiamentos: d.adiamentos,
          $adiado: d.adiadoAte?.getTime() ?? null,
          $nome: d.nome,
          $dosagem: d.dosagem,
          $foto: d.fotoRemedioPath,
        },
      );
    }

    // Doses que sumiram do servidor (horário mudou ou foi desativado) e
    // doses antigas, que não aparecem mais na tela.
    const vindas = new Set(doses.map((d) => d.id));
    const guardadas = await db.getAllAsync<{ id: string; previsto_para: number }>(
      `select id, previsto_para from doses
       where idoso_id = ? and id not in (select dose_id from fila_confirmacoes)`,
      [idosoId],
    );
    for (const g of guardadas) {
      const naJanela = g.previsto_para >= de.getTime() && g.previsto_para < ate.getTime();
      if (g.previsto_para < de.getTime() || (naJanela && !vindas.has(g.id))) {
        await db.runAsync('delete from doses where id = ?', [g.id]);
      }
    }
  });
}

/** Grava no aparelho um "Daqui a pouco" ou uma mudança de etapa, para enviar depois. */
export async function gravarMudancaDoLembrete(doseId: string, mudanca: Partial<MudancaDoLembrete>) {
  const db = await banco();
  const atual = await obterDose(doseId);
  if (!atual) return;
  const nova = { ...atual, ...mudanca };
  await db.runAsync(
    `update doses set status = ?, etapa_atual = ?, adiamentos = ?, adiado_ate = ?, alterada = 1 where id = ?`,
    [nova.status, nova.etapaAtual, nova.adiamentos, nova.adiadoAte?.getTime() ?? null, doseId],
  );
}

export async function listarDosesAlteradas(idosoId: string): Promise<DoseGuardada[]> {
  const db = await banco();
  const linhas = await db.getAllAsync<LinhaDose>(`${SELECT_DOSES} where d.idoso_id = ? and d.alterada = 1`, [idosoId]);
  return linhas.map(paraDose);
}

/** A mudança chegou ao servidor. Só limpa se nada mudou de novo enquanto enviava. */
export async function marcarMudancaEnviada(dose: DoseGuardada) {
  const db = await banco();
  await db.runAsync(
    `update doses set alterada = 0
     where id = ? and status = ? and etapa_atual = ? and adiamentos = ? and adiado_ate is ?`,
    [dose.id, dose.status, dose.etapaAtual, dose.adiamentos, dose.adiadoAte?.getTime() ?? null],
  );
}

// ---------------------------------------------------------------------------
// Fila de confirmações (RNF04)
// ---------------------------------------------------------------------------

type LinhaFila = {
  dose_id: string;
  idoso_id: string;
  foto_uri: string;
  confirmado_em: number;
  tentativas: number;
  foto_enviada: number;
};

function paraItem(l: LinhaFila): ConfirmacaoNaFila {
  return {
    doseId: l.dose_id,
    idosoId: l.idoso_id,
    fotoUri: l.foto_uri,
    confirmadoEm: new Date(l.confirmado_em),
    tentativas: l.tentativas,
    fotoEnviada: l.foto_enviada === 1,
  };
}

/** Guarda a confirmação. Se a dose já tinha uma, a primeira vale (RN02: uma por dose). */
export async function enfileirarConfirmacao(
  item: Pick<ConfirmacaoNaFila, 'doseId' | 'idosoId' | 'fotoUri' | 'confirmadoEm'>,
) {
  const db = await banco();
  const resultado = await db.runAsync(
    `insert into fila_confirmacoes (dose_id, idoso_id, foto_uri, confirmado_em) values (?, ?, ?, ?)
     on conflict (dose_id) do nothing`,
    [item.doseId, item.idosoId, item.fotoUri, item.confirmadoEm.getTime()],
  );
  return resultado.changes > 0;
}

export async function listarFila(idosoId: string): Promise<ConfirmacaoNaFila[]> {
  const db = await banco();
  const linhas = await db.getAllAsync<LinhaFila>('select * from fila_confirmacoes where idoso_id = ?', [idosoId]);
  return linhas.map(paraItem);
}

export async function marcarFotoEnviada(doseId: string) {
  const db = await banco();
  await db.runAsync('update fila_confirmacoes set foto_enviada = 1 where dose_id = ?', [doseId]);
}

export async function registrarTentativa(doseId: string) {
  const db = await banco();
  await db.runAsync('update fila_confirmacoes set tentativas = tentativas + 1 where dose_id = ?', [doseId]);
}

/** A confirmação chegou ao servidor: a dose passa a valer o que o servidor disser. */
export async function concluirConfirmacao(doseId: string, statusNoServidor: StatusDose) {
  const db = await banco();
  await db.withTransactionAsync(async () => {
    await db.runAsync('delete from fila_confirmacoes where dose_id = ?', [doseId]);
    await db.runAsync('update doses set status = ?, alterada = 0 where id = ?', [statusNoServidor, doseId]);
  });
}

/** Ao sair da conta: apaga as doses guardadas. A fila só é apagada se `tambemFila`. */
export async function limparBancoLocal(tambemFila: boolean) {
  const db = await banco();
  await db.runAsync('delete from doses');
  if (tambemFila) await db.runAsync('delete from fila_confirmacoes');
}
