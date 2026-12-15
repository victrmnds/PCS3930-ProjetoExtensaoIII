// Regras do lembrete progressivo no aparelho (seção 7: RN01–RN06; RNF03, RNF04).
// Funções puras, sem React nem Supabase: os testes ficam em lembretes.test.mjs.
// Os imports usam a extensão .ts para o Node rodar os testes direto do fonte.

import { horariosDasEtapas, MAXIMO_ADIAMENTOS, MINUTOS_ADIAMENTO, TOTAL_ETAPAS, type StatusDose } from './doses.ts';

/** O que o lembrete precisa saber de uma dose. */
export type DoseLembrete = {
  id: string;
  previstoPara: Date;
  status: StatusDose;
  etapaAtual: number;
  adiamentos: number;
  adiadoAte: Date | null;
  /** Hora em que a pessoa confirmou neste aparelho, se a confirmação ainda não chegou ao servidor (RNF04). */
  confirmadoEmLocal: Date | null;
};

/**
 * O iOS guarda no máximo 64 notificações pendentes. Deixamos uma folga para
 * notificações imediatas (ex.: aviso de foto enviada).
 */
export const LIMITE_LEMBRETES_AGENDADOS = 60;

/** Janela de agendamento: a mesma das doses geradas pelo servidor. */
export const HORAS_DA_JANELA = 48;

const MINUTO = 60_000;

/** Início do ciclo atual: o horário da dose ou o fim do último adiamento (RN03). */
export function inicioDoCiclo(dose: Pick<DoseLembrete, 'previstoPara' | 'adiadoAte'>) {
  return dose.adiadoAte ?? dose.previstoPara;
}

/** Fim da etapa 3: a partir daqui o servidor marca a dose como perdida (RN04). */
export function fimDoCiclo(dose: Pick<DoseLembrete, 'previstoPara' | 'adiadoAte'>, minutosPorEtapa: number) {
  return new Date(inicioDoCiclo(dose).getTime() + TOTAL_ETAPAS * minutosPorEtapa * MINUTO);
}

/** Etapa em andamento agora: 0 antes do ciclo, 1 a 3 durante, 3 depois (RN01). */
export function etapaNoMomento(
  dose: Pick<DoseLembrete, 'previstoPara' | 'adiadoAte'>,
  minutosPorEtapa: number,
  agora: Date,
) {
  const decorrido = agora.getTime() - inicioDoCiclo(dose).getTime();
  if (decorrido < 0) return 0;
  return Math.min(TOTAL_ETAPAS, Math.floor(decorrido / (minutosPorEtapa * MINUTO)) + 1);
}

const ABERTA: readonly StatusDose[] = ['pendente', 'atrasada'];

/** Dose ainda sem resposta e sem confirmação guardada no aparelho. */
export function estaAberta(dose: Pick<DoseLembrete, 'status' | 'confirmadoEmLocal'>) {
  return ABERTA.includes(dose.status) && !dose.confirmadoEmLocal;
}

/**
 * Status que o idoso vê (RN06), juntando o que veio do servidor com o que já
 * aconteceu no aparelho: confirmação ainda não enviada e o relógio.
 */
export function statusNoAparelho(dose: DoseLembrete, minutosPorEtapa: number, agora: Date): StatusDose {
  if (dose.confirmadoEmLocal) {
    if (dose.status === 'tomada' || dose.status === 'tomada_com_atraso') return dose.status;
    if (dose.status === 'perdida') return 'tomada_com_atraso';
    // RN05: confirmada depois do fim da etapa 3, o servidor já a terá marcado como perdida.
    return dose.confirmadoEmLocal.getTime() >= fimDoCiclo(dose, minutosPorEtapa).getTime()
      ? 'tomada_com_atraso'
      : 'tomada';
  }
  if (!ABERTA.includes(dose.status)) return dose.status;
  if (agora.getTime() < dose.previstoPara.getTime()) return 'pendente';
  if (agora.getTime() < fimDoCiclo(dose, minutosPorEtapa).getTime()) return 'atrasada';
  return 'perdida';
}

/**
 * O que o app pode gravar no servidor sobre o andamento do lembrete: só
 * pendente ↔ atrasada e a etapa (RN06). Devolve null se não há o que mudar ou
 * se a dose já passou da etapa 3 (aí quem decide é o servidor).
 */
export function atualizacaoDeEtapa(dose: DoseLembrete, minutosPorEtapa: number, agora: Date) {
  if (!estaAberta(dose)) return null;
  if (agora.getTime() >= fimDoCiclo(dose, minutosPorEtapa).getTime()) return null;
  const status: StatusDose = agora.getTime() < dose.previstoPara.getTime() ? 'pendente' : 'atrasada';
  const etapaAtual = etapaNoMomento(dose, minutosPorEtapa, agora);
  if (status === dose.status && etapaAtual === dose.etapaAtual) return null;
  return { status, etapaAtual };
}

/**
 * Sem alarme de verdade (biblioteca nativa), a etapa 3 insiste com avisos
 * repetidos ao longo da etapa: este é o número de repetições além do primeiro.
 */
export const REPETICOES_DA_ETAPA_FINAL = 2;

export type LembreteAgendado = {
  chave: string;
  doseId: string;
  etapa: number;
  /** 0 para o aviso da etapa; 1 em diante para as repetições da etapa 3. */
  repeticao: number;
  em: Date;
};

/** Identificador da notificação (sem ":" nem "-", que o iOS evita em identificadores). */
export function chaveDoLembrete(doseId: string, etapa: number, repeticao = 0) {
  return `tomei_${doseId.replace(/-/g, '')}_${etapa}_${repeticao}`;
}

/** Todas as notificações que uma dose pode ter agendadas, para cancelar ao confirmar. */
export function chavesDaDose(doseId: string) {
  const chaves: string[] = [];
  for (let etapa = 1; etapa <= TOTAL_ETAPAS; etapa++) {
    const repeticoes = etapa === TOTAL_ETAPAS ? REPETICOES_DA_ETAPA_FINAL : 0;
    for (let r = 0; r <= repeticoes; r++) chaves.push(chaveDoLembrete(doseId, etapa, r));
  }
  return chaves;
}

/**
 * Notificações a agendar agora (RNF03): as etapas futuras de cada dose aberta
 * (e as repetições da etapa 3), dentro da janela de 48 h, das mais próximas para as mais distantes, até o
 * limite do iOS. As que ficarem de fora entram quando o app reagendar.
 */
export function lembretesParaAgendar(
  doses: DoseLembrete[],
  minutosPorEtapa: number,
  agora: Date,
  limite = LIMITE_LEMBRETES_AGENDADOS,
): LembreteAgendado[] {
  const fimDaJanela = agora.getTime() + HORAS_DA_JANELA * 60 * MINUTO;
  const lembretes: LembreteAgendado[] = [];
  for (const dose of doses) {
    if (!estaAberta(dose)) continue;
    for (const { etapa, em } of horariosDasEtapas(dose.previstoPara, minutosPorEtapa, dose.adiadoAte)) {
      const repeticoes = etapa === TOTAL_ETAPAS ? REPETICOES_DA_ETAPA_FINAL : 0;
      const passo = (minutosPorEtapa * MINUTO) / (repeticoes + 1);
      for (let repeticao = 0; repeticao <= repeticoes; repeticao++) {
        const quando = new Date(em.getTime() + repeticao * passo);
        if (quando.getTime() > agora.getTime() && quando.getTime() <= fimDaJanela) {
          lembretes.push({
            chave: chaveDoLembrete(dose.id, etapa, repeticao),
            doseId: dose.id,
            etapa,
            repeticao,
            em: quando,
          });
        }
      }
    }
  }
  lembretes.sort(
    (a, b) =>
      a.em.getTime() - b.em.getTime() ||
      a.etapa - b.etapa ||
      a.repeticao - b.repeticao ||
      a.doseId.localeCompare(b.doseId),
  );
  return lembretes.slice(0, limite);
}

/** RN03: "Daqui a pouco" só depois do horário, com a dose aberta e dentro do limite. */
export function podeAdiar(dose: DoseLembrete, agora: Date) {
  return estaAberta(dose) && dose.adiamentos < MAXIMO_ADIAMENTOS && agora.getTime() >= dose.previstoPara.getTime();
}

/** Quantos "Daqui a pouco" ainda restam para a dose. */
export function adiamentosRestantes(dose: Pick<DoseLembrete, 'adiamentos'>) {
  return Math.max(0, MAXIMO_ADIAMENTOS - dose.adiamentos);
}

/**
 * RN03: adia por MINUTOS_ADIAMENTO a partir de agora e reinicia o ciclo; a
 * próxima notificação é a etapa 1. Devolve as colunas a gravar, ou null se
 * não pode adiar.
 */
export function adiar(dose: DoseLembrete, agora: Date) {
  if (!podeAdiar(dose, agora)) return null;
  return {
    status: 'atrasada' as const,
    etapaAtual: 0,
    adiamentos: dose.adiamentos + 1,
    adiadoAte: new Date(agora.getTime() + MINUTOS_ADIAMENTO * MINUTO),
  };
}

/**
 * Próxima dose em destaque na tela "Hoje": primeiro a que está tocando agora
 * (a mais antiga), depois a próxima do horário. Doses não tomadas ficam na lista.
 */
export function escolherProximaDose<T extends DoseLembrete>(doses: T[], minutosPorEtapa: number, agora: Date) {
  const porHorario = [...doses].sort((a, b) => a.previstoPara.getTime() - b.previstoPara.getTime());
  return (
    porHorario.find((d) => statusNoAparelho(d, minutosPorEtapa, agora) === 'atrasada') ??
    porHorario.find((d) => statusNoAparelho(d, minutosPorEtapa, agora) === 'pendente') ??
    null
  );
}

/** As doses do dia de `dia` (no fuso do aparelho), em ordem de horário. */
export function dosesDoDia<T extends Pick<DoseLembrete, 'previstoPara'>>(doses: T[], dia: Date) {
  const inicio = new Date(dia);
  inicio.setHours(0, 0, 0, 0);
  const fim = new Date(inicio);
  fim.setDate(fim.getDate() + 1);
  return doses
    .filter((d) => d.previstoPara >= inicio && d.previstoPara < fim)
    .sort((a, b) => a.previstoPara.getTime() - b.previstoPara.getTime());
}

/** Texto de cada etapa: curto, sem termos técnicos e sem orientação médica (RNF08). */
export function textoDoLembrete(etapa: number, nome: string, dosagem: string) {
  const remedio = dosagem ? `${nome} (${dosagem})` : nome;
  if (etapa <= 1) return { titulo: 'Hora do remédio', corpo: remedio };
  if (etapa === 2) return { titulo: 'Você ainda não tomou', corpo: `${remedio}. Toque para tomar.` };
  return { titulo: 'Atenção: remédio não tomado', corpo: `${remedio}. Toque em "Tomei" quando tomar.` };
}

// ---------------------------------------------------------------------------
// Fila de confirmações feitas sem internet (RNF04)
// ---------------------------------------------------------------------------

export type ItemDaFila = {
  doseId: string;
  confirmadoEm: Date;
  tentativas: number;
};

/** Envia primeiro as confirmações mais antigas, para o histórico chegar em ordem. */
export function ordenarFila<T extends ItemDaFila>(itens: T[]) {
  return [...itens].sort(
    (a, b) => a.confirmadoEm.getTime() - b.confirmadoEm.getTime() || a.doseId.localeCompare(b.doseId),
  );
}

/**
 * Resultado de uma tentativa de inserir a confirmação:
 * - sem erro, ou 23505 (chave única em confirmacoes.dose_id): ela já tinha chegado antes;
 * - 23503: a dose não existe mais no servidor (o horário mudou antes do envio), então
 *   não há onde registrar;
 * - qualquer outro erro: tentar de novo depois (sem internet, sessão vencida...).
 */
export function resultadoDoEnvio(codigoDoErro: string | null | undefined): 'enviado' | 'descartar' | 'tentar_depois' {
  if (!codigoDoErro || codigoDoErro === '23505') return 'enviado';
  if (codigoDoErro === '23503') return 'descartar';
  return 'tentar_depois';
}
