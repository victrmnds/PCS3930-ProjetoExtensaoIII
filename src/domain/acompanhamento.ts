// Regras do acompanhamento pelo responsável (RF09, RF10, RF12, RN04).
// Funções puras: sem React e sem Supabase.

import type { StatusDose } from '@/domain/doses';

/**
 * Status como o responsável vê. Uma dose "pendente" cujo horário já passou
 * aparece como atrasada: o aparelho do idoso pode estar sem internet e ainda
 * não ter avisado o servidor. Quem marca "perdida" é sempre o servidor (RN04).
 */
export function statusParaResponsavel(
  status: StatusDose,
  previstoPara: Date,
  adiadoAte: Date | null,
  agora: Date = new Date(),
): StatusDose {
  if (status === 'pendente' && (adiadoAte ?? previstoPara).getTime() <= agora.getTime()) {
    return 'atrasada';
  }
  return status;
}

/** Textos para o responsável (RNF08). O idoso vê os de ROTULO_STATUS. */
export const ROTULO_STATUS_RESPONSAVEL: Record<StatusDose, string> = {
  pendente: 'A tomar',
  atrasada: 'Atrasado',
  tomada: 'Tomado',
  tomada_com_atraso: 'Tomado com atraso',
  perdida: 'Não tomado',
};

export const COR_STATUS: Record<StatusDose, 'texto' | 'sucesso' | 'alerta' | 'erro'> = {
  pendente: 'texto',
  atrasada: 'alerta',
  tomada: 'sucesso',
  tomada_com_atraso: 'sucesso',
  perdida: 'erro',
};

export type ResumoDoDia = {
  tomadas: number;
  atrasadas: number;
  perdidas: number;
  aTomar: number;
};

/** Conta as doses do dia por grupo de status (resumo do painel). */
export function resumir(statuses: StatusDose[]): ResumoDoDia {
  const resumo: ResumoDoDia = { tomadas: 0, atrasadas: 0, perdidas: 0, aTomar: 0 };
  for (const status of statuses) {
    if (status === 'tomada' || status === 'tomada_com_atraso') resumo.tomadas++;
    else if (status === 'atrasada') resumo.atrasadas++;
    else if (status === 'perdida') resumo.perdidas++;
    else resumo.aTomar++;
  }
  return resumo;
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** "2 tomados, 1 não tomado": só os grupos que têm alguma dose. */
export function descreverResumo(resumo: ResumoDoDia) {
  const partes = [
    resumo.tomadas ? plural(resumo.tomadas, 'tomado', 'tomados') : null,
    resumo.atrasadas ? plural(resumo.atrasadas, 'atrasado', 'atrasados') : null,
    resumo.perdidas ? plural(resumo.perdidas, 'não tomado', 'não tomados') : null,
    resumo.aTomar ? plural(resumo.aTomar, 'a tomar', 'a tomar') : null,
  ].filter(Boolean);
  return partes.length ? partes.join(', ') : 'Nenhum remédio';
}

/** Início do dia local (00:00) de uma data. */
export function inicioDoDia(data: Date) {
  const inicio = new Date(data);
  inicio.setHours(0, 0, 0, 0);
  return inicio;
}

/** "2026-12-14" no fuso do aparelho, para agrupar o histórico por dia. */
export function chaveDoDia(data: Date) {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

/** "08:00" */
export function formatarHora(data: Date) {
  return data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

/** "Hoje", "Ontem" ou "sexta-feira, 11 de dezembro". */
export function formatarDia(data: Date, agora: Date = new Date()) {
  const hoje = inicioDoDia(agora);
  const ontem = new Date(hoje);
  ontem.setDate(ontem.getDate() - 1);
  const chave = chaveDoDia(data);
  if (chave === chaveDoDia(hoje)) return 'Hoje';
  if (chave === chaveDoDia(ontem)) return 'Ontem';
  return data.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
}

/** "às 08:05" hoje, ou "em 11/12 às 08:05" em outro dia. */
export function formatarQuando(data: Date, agora: Date = new Date()) {
  if (chaveDoDia(data) === chaveDoDia(agora)) return `às ${formatarHora(data)}`;
  const dia = data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  return `em ${dia} às ${formatarHora(data)}`;
}

/** Minutos entre o horário previsto e a confirmação (0 se foi antes). */
export function minutosDeAtraso(previstoPara: Date, confirmadoEm: Date) {
  return Math.max(0, Math.round((confirmadoEm.getTime() - previstoPara.getTime()) / 60_000));
}

/**
 * A confirmação chegou ao servidor bem depois de feita: o celular do idoso
 * estava sem internet (RNF04). Vale avisar o responsável.
 */
export function chegouAtrasada(confirmadoEm: Date, recebidoEm: Date) {
  return recebidoEm.getTime() - confirmadoEm.getTime() > 5 * 60_000;
}
