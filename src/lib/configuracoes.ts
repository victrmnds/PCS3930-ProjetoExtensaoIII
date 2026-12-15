// Preferências da própria conta: tamanho da letra (RNF01) e tempo de cada
// etapa do lembrete (RN01). A política "usuarios: alterar a si mesmo" só deixa
// cada pessoa mudar a própria linha.

import type { TamanhoFonte } from '@/constants/tema';
import { supabase } from '@/lib/supabase';

type Resultado<T> = { ok: true; valor: T } | { ok: false; mensagem: string };

export type Configuracoes = {
  tamanho_fonte?: TamanhoFonte;
  minutos_por_etapa?: number;
};

/** Opções de tempo entre os avisos, em minutos (o banco aceita de 1 a 60). */
export const OPCOES_MINUTOS_POR_ETAPA = [5, 10, 15, 20, 30] as const;

export async function salvarConfiguracoes(usuarioId: string, mudancas: Configuracoes): Promise<Resultado<null>> {
  const { error } = await supabase.from('usuarios').update(mudancas).eq('id', usuarioId);
  if (error) return { ok: false, mensagem: 'Sem internet. Tente de novo daqui a pouco.' };
  return { ok: true, valor: null };
}
