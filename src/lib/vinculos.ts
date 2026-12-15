// Vínculo entre idoso e responsável por código de convite (RF02).
// As regras ficam no banco: gerar_convite, aceitar_convite e a política
// "vinculos: desfazer" (supabase/migrations/*_regras_de_acesso.sql).

import { supabase } from '@/lib/supabase';
import type { Enum } from '@/types/atalhos';

export type PessoaVinculada = {
  vinculoId: string;
  usuarioId: string;
  nome: string;
};

type Resultado<T> = { ok: true; valor: T } | { ok: false; mensagem: string };

const SEM_INTERNET = 'Sem internet. Tente de novo daqui a pouco.';

/** Pessoas com vínculo ativo: os responsáveis do idoso, ou os idosos do responsável. */
export async function listarVinculados(
  usuarioId: string,
  perfil: Enum<'perfil_usuario'>,
): Promise<Resultado<PessoaVinculada[]>> {
  if (perfil === 'idoso') {
    const { data, error } = await supabase
      .from('vinculos')
      .select('id, pessoa:usuarios!vinculos_responsavel_id_fkey(id, nome)')
      .eq('idoso_id', usuarioId)
      .eq('ativo', true)
      .order('criado_em');
    if (error) return { ok: false, mensagem: SEM_INTERNET };
    return { ok: true, valor: data.map((v) => ({ vinculoId: v.id, usuarioId: v.pessoa.id, nome: v.pessoa.nome })) };
  }

  const { data, error } = await supabase
    .from('vinculos')
    .select('id, pessoa:usuarios!vinculos_idoso_id_fkey(id, nome)')
    .eq('responsavel_id', usuarioId)
    .eq('ativo', true)
    .order('criado_em');
  if (error) return { ok: false, mensagem: SEM_INTERNET };
  return { ok: true, valor: data.map((v) => ({ vinculoId: v.id, usuarioId: v.pessoa.id, nome: v.pessoa.nome })) };
}

/** Gera um código de 6 caracteres, válido por 24 horas. */
export async function gerarConvite(): Promise<Resultado<string>> {
  const { data, error } = await supabase.rpc('gerar_convite');
  if (error || !data) return { ok: false, mensagem: SEM_INTERNET };
  return { ok: true, valor: data };
}

/** Códigos de erro do banco cuja mensagem já foi escrita para o usuário. */
const ERROS_PARA_O_USUARIO = new Set(['P0002', '22023']);

export async function aceitarConvite(codigo: string): Promise<Resultado<string>> {
  const limpo = codigo.replace(/\s/g, '').toUpperCase();
  if (limpo.length !== 6) {
    return { ok: false, mensagem: 'O código tem 6 letras e números.' };
  }
  const { data, error } = await supabase.rpc('aceitar_convite', { p_codigo: limpo });
  if (error) {
    return {
      ok: false,
      mensagem: ERROS_PARA_O_USUARIO.has(error.code) ? `${error.message}.` : SEM_INTERNET,
    };
  }
  return { ok: true, valor: data };
}

export async function desfazerVinculo(vinculoId: string): Promise<Resultado<null>> {
  const { error } = await supabase.from('vinculos').update({ ativo: false }).eq('id', vinculoId);
  if (error) return { ok: false, mensagem: SEM_INTERNET };
  return { ok: true, valor: null };
}

/** "K7MP2Q" → "K7M P2Q": mais fácil de ler em voz alta e de digitar. */
export function formatarCodigo(codigo: string) {
  return `${codigo.slice(0, 3)} ${codigo.slice(3)}`;
}
