// Regras do lembrete progressivo (seção 7 da documentação).
// Valores marcados como "proposta" ainda dependem da validação com idosos.

import type { Enum } from '@/types/database';

export type StatusDose = Enum<'status_dose'>;

/** Etapas do lembrete: 1 notificação breve, 2 notificação insistente, 3 alarme. */
export const TOTAL_ETAPAS = 3;

/** RN03 (proposta): "Daqui a pouco" adia por este tempo e reinicia na etapa 1. */
export const MINUTOS_ADIAMENTO = 10;

/** RN03 (proposta): limite de adiamentos por dose. */
export const MAXIMO_ADIAMENTOS = 3;

/** Textos curtos para o idoso e o responsável (RNF08). */
export const ROTULO_STATUS: Record<StatusDose, string> = {
  pendente: 'Mais tarde',
  atrasada: 'Hora de tomar',
  tomada: 'Tomado',
  tomada_com_atraso: 'Tomado com atraso',
  perdida: 'Não tomado',
};

/** Uma dose ainda pode ser confirmada (RN05: inclusive depois de perdida). */
export function podeConfirmar(status: StatusDose) {
  return status === 'pendente' || status === 'atrasada' || status === 'perdida';
}

/**
 * Instante em que cada etapa dispara, para agendar as notificações locais de
 * uma vez (RNF03). A dose vira "perdida" no servidor após a última etapa.
 */
export function horariosDasEtapas(previstoPara: Date, minutosPorEtapa: number, adiadoAte?: Date | null) {
  const inicio = adiadoAte ?? previstoPara;
  return Array.from({ length: TOTAL_ETAPAS }, (_, i) => ({
    etapa: i + 1,
    em: new Date(inicio.getTime() + i * minutosPorEtapa * 60_000),
  }));
}
