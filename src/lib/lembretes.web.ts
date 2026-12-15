// Versão web: o navegador não recebe as notificações locais do expo-notifications.
// Mesmas funções de lembretes.ts, sem efeito. As telas escondem o que depende delas.

import type { DoseGuardada } from '@/lib/tipos-locais';

export const LEMBRETES_DISPONIVEIS = false;
export const ACAO_TOMEI = 'tomei';
export const ACAO_ADIAR = 'adiar';

export type SituacaoDaPermissao = 'permitido' | 'perguntar' | 'negado';
export type RespostaAoLembrete = { doseId: string; acao: 'abrir' | 'tomei' | 'adiar' };

export async function configurarLembretes() {}

export async function situacaoDaPermissao(): Promise<SituacaoDaPermissao> {
  return 'negado';
}

export async function pedirPermissao(): Promise<SituacaoDaPermissao> {
  return 'negado';
}

export async function abrirAjustes() {}

export async function reagendarLembretes(_doses: DoseGuardada[], _minutosPorEtapa: number, _agora?: Date) {}

export async function cancelarLembretesDaDose(_doseId: string) {}

export async function cancelarTodosOsLembretes() {}

export function escutarRespostas(_aoResponder: (resposta: RespostaAoLembrete) => void) {
  return () => {};
}
