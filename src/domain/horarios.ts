// Regras puras dos horários de um remédio (RF04): hora local, recorrência,
// início e fim. Sem React e sem Supabase, para poder testar e reaproveitar.

import type { Enum } from '@/types/atalhos';

export type Recorrencia = Enum<'tipo_recorrencia'>;

/** Horário como o app trabalha com ele. Datas em "AAAA-MM-DD" (dia local). */
export type DadosHorario = {
  /** Minutos desde a meia-noite (0 a 1439). */
  minutos: number;
  recorrencia: Recorrencia;
  /** 0 = domingo … 6 = sábado. Só para "dias_semana". */
  diasSemana: number[];
  /** De 1 a 168. Só para "intervalo_horas". */
  intervaloHoras: number;
  dataInicio: string;
  /** null = sem data para acabar. */
  dataFim: string | null;
};

export const MINUTOS_NO_DIA = 24 * 60;
export const INTERVALO_MINIMO = 1;
export const INTERVALO_MAXIMO = 168;

export const NOMES_DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'] as const;
export const NOMES_DIAS_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;

/** Atalhos de hora mais comuns, para não precisar ajustar minuto a minuto. */
export const HORAS_COMUNS = [8 * 60, 12 * 60, 18 * 60, 20 * 60];

/** Atalhos de intervalo mais comuns (em horas). */
export const INTERVALOS_COMUNS = [6, 8, 12];

/** Gira a hora dentro do dia: 23:50 + 15 min = 00:05. */
export function somarMinutos(minutos: number, delta: number) {
  return (((minutos + delta) % MINUTOS_NO_DIA) + MINUTOS_NO_DIA) % MINUTOS_NO_DIA;
}

/** 480 → "08:00". */
export function formatarHora(minutos: number) {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** "08:00" ou "08:00:00" (coluna time do banco) → 480. */
export function lerHora(texto: string) {
  const [h, m] = texto.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

/** Leitura em voz alta: 480 → "8 horas", 510 → "8 horas e 30 minutos". */
export function horaPorExtenso(minutos: number) {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  const horas = h === 1 ? '1 hora' : `${h} horas`;
  if (m === 0) return horas;
  return `${horas} e ${m === 1 ? '1 minuto' : `${m} minutos`}`;
}

// --- Datas locais ("AAAA-MM-DD") -------------------------------------------

/** Dia de hoje no aparelho. O banco usaria o dia em UTC, que à noite já é amanhã. */
export function hojeLocal(agora = new Date()) {
  return paraDataIso(agora);
}

export function paraDataIso(data: Date) {
  const a = data.getFullYear();
  const m = String(data.getMonth() + 1).padStart(2, '0');
  const d = String(data.getDate()).padStart(2, '0');
  return `${a}-${m}-${d}`;
}

/** Meio-dia local evita surpresas com horário de verão. */
function deDataIso(iso: string) {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a, m - 1, d, 12);
}

export function somarDias(iso: string, dias: number) {
  const data = deDataIso(iso);
  data.setDate(data.getDate() + dias);
  return paraDataIso(data);
}

export function diasEntre(inicio: string, fim: string) {
  return Math.round((deDataIso(fim).getTime() - deDataIso(inicio).getTime()) / 86_400_000);
}

/** "2026-12-14" → "segunda, 14/12". Com `hoje`, mostra "hoje" e "amanhã". */
export function formatarData(iso: string, hoje = hojeLocal()) {
  if (iso === hoje) return 'hoje';
  if (iso === somarDias(hoje, 1)) return 'amanhã';
  const data = deDataIso(iso);
  const dia = String(data.getDate()).padStart(2, '0');
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  return `${NOMES_DIAS[data.getDay()].toLowerCase()}, ${dia}/${mes}`;
}

/** Quantos dias de tratamento, contando o primeiro e o último. */
export function duracaoEmDias(horario: Pick<DadosHorario, 'dataInicio' | 'dataFim'>) {
  return horario.dataFim ? diasEntre(horario.dataInicio, horario.dataFim) + 1 : null;
}

/** Fim do tratamento a partir do número de dias (1 dia = só o dia de início). */
export function fimPorDuracao(dataInicio: string, dias: number) {
  return somarDias(dataInicio, Math.max(1, dias) - 1);
}

// --- Texto e validação ------------------------------------------------------

/** Lista em português: ["Seg", "Qua", "Sex"] → "Seg, Qua e Sex". */
function juntar(itens: readonly string[]) {
  if (itens.length <= 1) return itens.join('');
  return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}

function descreverDias(dias: number[], nomes: readonly string[]) {
  const ordenados = [...new Set(dias)].sort((a, b) => a - b);
  if (ordenados.length === 7) return 'Todo dia';
  if (ordenados.join() === '1,2,3,4,5') return 'De segunda a sexta';
  if (ordenados.join() === '0,6') return 'Sábado e domingo';
  return juntar(ordenados.map((d) => nomes[d]));
}

/** "Todo dia às 08:00", "Seg, Qua e Sex às 20:00", "A cada 8 horas, a partir de 06:00". */
export function descreverHorario(h: Pick<DadosHorario, 'minutos' | 'recorrencia' | 'diasSemana' | 'intervaloHoras'>) {
  const hora = formatarHora(h.minutos);
  switch (h.recorrencia) {
    case 'diaria':
      return `Todo dia às ${hora}`;
    case 'dias_semana':
      return `${descreverDias(h.diasSemana, NOMES_DIAS_CURTOS)} às ${hora}`;
    case 'intervalo_horas':
      return `A cada ${h.intervaloHoras === 1 ? '1 hora' : `${h.intervaloHoras} horas`}, a partir de ${hora}`;
  }
}

/** Mesma descrição, sem abreviações, para o leitor de tela. */
export function descreverHorarioPorExtenso(
  h: Pick<DadosHorario, 'minutos' | 'recorrencia' | 'diasSemana' | 'intervaloHoras'>,
) {
  const hora = horaPorExtenso(h.minutos);
  switch (h.recorrencia) {
    case 'diaria':
      return `Todo dia às ${hora}`;
    case 'dias_semana':
      return `${descreverDias(h.diasSemana, NOMES_DIAS)} às ${hora}`;
    case 'intervalo_horas':
      return `A cada ${h.intervaloHoras === 1 ? '1 hora' : `${h.intervaloHoras} horas`}, a partir das ${hora}`;
  }
}

/** "Começa hoje · por 7 dias" / "Começa amanhã". */
export function descreverPeriodo(h: Pick<DadosHorario, 'dataInicio' | 'dataFim'>, hoje = hojeLocal()) {
  const inicio = h.dataInicio <= hoje ? null : `Começa ${formatarData(h.dataInicio, hoje)}`;
  const dias = duracaoEmDias(h);
  const fim = h.dataFim
    ? h.dataFim < hoje
      ? 'Já terminou'
      : `Até ${formatarData(h.dataFim, hoje)}${dias ? ` (${dias === 1 ? '1 dia' : `${dias} dias`})` : ''}`
    : null;
  return [inicio, fim].filter(Boolean).join(' · ');
}

/** Mensagem curta do que falta, ou null se o horário pode ser salvo. */
export function validarHorario(h: DadosHorario): string | null {
  if (!Number.isInteger(h.minutos) || h.minutos < 0 || h.minutos >= MINUTOS_NO_DIA) {
    return 'Escolha a hora.';
  }
  if (h.recorrencia === 'dias_semana' && h.diasSemana.length === 0) {
    return 'Escolha pelo menos um dia da semana.';
  }
  if (
    h.recorrencia === 'intervalo_horas' &&
    (!Number.isInteger(h.intervaloHoras) || h.intervaloHoras < INTERVALO_MINIMO || h.intervaloHoras > INTERVALO_MAXIMO)
  ) {
    return `O intervalo vai de ${INTERVALO_MINIMO} a ${INTERVALO_MAXIMO} horas.`;
  }
  if (h.dataFim && h.dataFim < h.dataInicio) {
    return 'O fim não pode ser antes do começo.';
  }
  return null;
}

export function horarioNovo(hoje = hojeLocal()): DadosHorario {
  return {
    minutos: 8 * 60,
    recorrencia: 'diaria',
    diasSemana: [1, 2, 3, 4, 5],
    intervaloHoras: 8,
    dataInicio: hoje,
    dataFim: null,
  };
}

/** Ordena para exibir: primeiro pela hora do dia. */
export function compararHorarios(a: Pick<DadosHorario, 'minutos'>, b: Pick<DadosHorario, 'minutos'>) {
  return a.minutos - b.minutos;
}
