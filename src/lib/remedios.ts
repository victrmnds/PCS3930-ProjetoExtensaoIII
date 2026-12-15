// Remédios e horários de um idoso (RF03, RF04, RF05, RF12).
// Quem pode ver e mudar é decidido pelo RLS (public.pode_acessar_idoso): o
// próprio idoso e os responsáveis com vínculo ativo. Depois de salvar um
// remédio ou horário, os gatilhos do banco refazem as doses futuras sozinhos.
// "Excluir" arquiva (arquivado_em) e "tirar um horário" desativa (ativo = false):
// o histórico de doses continua guardado.

import type { PostgrestError } from '@supabase/supabase-js';

import { compararHorarios, formatarHora, lerHora, type DadosHorario } from '@/domain/horarios';
import { enviarFoto, type FotoEscolhida } from '@/lib/fotos';
import { caminhoFoto, supabase } from '@/lib/supabase';
import type { NovaLinha, Tabela } from '@/types/atalhos';

type Resultado<T> = { ok: true; valor: T } | { ok: false; mensagem: string };

export type Horario = DadosHorario & { id: string };

export type DadosRemedio = {
  nome: string;
  /** Texto livre: "1 comprimido de 50 mg". O app não sugere doses. */
  dosagem: string;
  observacoes: string;
};

export type Remedio = DadosRemedio & {
  id: string;
  idosoId: string;
  fotoPath: string | null;
  /** false = pausado (RF05). */
  ativo: boolean;
  /** Só os horários ativos, em ordem de hora. */
  horarios: Horario[];
};

const SEM_INTERNET = 'Sem internet. Tente de novo daqui a pouco.';

function falha(error: PostgrestError, onde: string): { ok: false; mensagem: string } {
  if (__DEV__) console.warn(`[remedios] ${onde}`, error.code, error.message);
  if (error.code === '42501') {
    return { ok: false, mensagem: 'Você não pode mudar os remédios desta pessoa.' };
  }
  if (error.code === '23514' || error.code === '22P02' || error.code === '22007') {
    return { ok: false, mensagem: 'Confira o que foi preenchido e tente de novo.' };
  }
  return { ok: false, mensagem: SEM_INTERNET };
}

const COLUNAS_HORARIO = 'id, hora, recorrencia, dias_semana, intervalo_horas, data_inicio, data_fim, ativo';
const COLUNAS_REMEDIO = `id, idoso_id, nome, dosagem, observacoes, foto_referencia_path, ativo, horarios(${COLUNAS_HORARIO})`;

type LinhaHorario = Pick<
  Tabela<'horarios'>,
  'id' | 'hora' | 'recorrencia' | 'dias_semana' | 'intervalo_horas' | 'data_inicio' | 'data_fim' | 'ativo'
>;
type LinhaRemedio = Pick<
  Tabela<'remedios'>,
  'id' | 'idoso_id' | 'nome' | 'dosagem' | 'observacoes' | 'foto_referencia_path' | 'ativo'
> & { horarios: LinhaHorario[] };

function paraHorario(linha: LinhaHorario): Horario {
  return {
    id: linha.id,
    minutos: lerHora(linha.hora),
    recorrencia: linha.recorrencia,
    diasSemana: linha.dias_semana ?? [],
    intervaloHoras: linha.intervalo_horas ?? 8,
    dataInicio: linha.data_inicio,
    dataFim: linha.data_fim,
  };
}

function paraRemedio(linha: LinhaRemedio): Remedio {
  return {
    id: linha.id,
    idosoId: linha.idoso_id,
    nome: linha.nome,
    dosagem: linha.dosagem,
    observacoes: linha.observacoes ?? '',
    fotoPath: linha.foto_referencia_path,
    ativo: linha.ativo,
    horarios: linha.horarios.filter((h) => h.ativo).map(paraHorario).sort(compararHorarios),
  };
}

/** Linha do banco: só preenche os campos da recorrência escolhida (check do banco). */
function paraLinhaHorario(h: DadosHorario): Omit<NovaLinha<'horarios'>, 'remedio_id'> {
  return {
    hora: formatarHora(h.minutos),
    recorrencia: h.recorrencia,
    dias_semana: h.recorrencia === 'dias_semana' ? [...new Set(h.diasSemana)].sort((a, b) => a - b) : null,
    intervalo_horas: h.recorrencia === 'intervalo_horas' ? h.intervaloHoras : null,
    data_inicio: h.dataInicio,
    data_fim: h.dataFim,
  };
}

function paraLinhaRemedio(dados: DadosRemedio) {
  return {
    nome: dados.nome.trim(),
    dosagem: dados.dosagem.trim(),
    observacoes: dados.observacoes.trim() || null,
  };
}

/** Mensagem curta do que falta preencher, ou null se pode salvar. */
export function validarRemedio(dados: DadosRemedio): string | null {
  if (!dados.nome.trim()) return 'Escreva o nome do remédio.';
  if (dados.nome.trim().length > 120) return 'O nome está muito comprido.';
  if (!dados.dosagem.trim()) return 'Escreva quanto tomar. Por exemplo: 1 comprimido.';
  if (dados.dosagem.trim().length > 120) return 'A dosagem está muito comprida.';
  if (dados.observacoes.trim().length > 1000) return 'As observações estão muito compridas.';
  return null;
}

// --- Leitura ---------------------------------------------------------------

/** Remédios ativos e pausados de um idoso (os arquivados ficam de fora). */
export async function listarRemedios(idosoId: string): Promise<Resultado<Remedio[]>> {
  const { data, error } = await supabase
    .from('remedios')
    .select(COLUNAS_REMEDIO)
    .eq('idoso_id', idosoId)
    .is('arquivado_em', null)
    .order('nome');
  if (error) return falha(error, 'listar');
  const remedios = data.map(paraRemedio);
  // Pausados por último, para o que está valendo aparecer primeiro.
  remedios.sort((a, b) => Number(b.ativo) - Number(a.ativo));
  return { ok: true, valor: remedios };
}

/** Um remédio pelo id. null se não existe, foi arquivado ou a pessoa não tem acesso. */
export async function buscarRemedio(remedioId: string): Promise<Resultado<Remedio | null>> {
  const { data, error } = await supabase
    .from('remedios')
    .select(COLUNAS_REMEDIO)
    .eq('id', remedioId)
    .is('arquivado_em', null)
    .maybeSingle();
  if (error) return falha(error, 'buscar');
  return { ok: true, valor: data ? paraRemedio(data) : null };
}

/**
 * Nome do idoso, para o responsável saber de quem são os remédios (RF12).
 * null se a pessoa não existe ou não está ligada a quem pergunta.
 */
export async function nomeDoIdoso(idosoId: string): Promise<Resultado<string | null>> {
  const { data, error } = await supabase
    .from('usuarios')
    .select('nome, perfil')
    .eq('id', idosoId)
    .maybeSingle();
  if (error) return falha(error, 'nome do idoso');
  return { ok: true, valor: data?.perfil === 'idoso' ? data.nome : null };
}

// --- Remédio ---------------------------------------------------------------

/** Cadastra o remédio (RF03). Devolve o id. */
export async function criarRemedio(idosoId: string, dados: DadosRemedio): Promise<Resultado<string>> {
  const { data, error } = await supabase
    .from('remedios')
    .insert({ idoso_id: idosoId, ...paraLinhaRemedio(dados) })
    .select('id')
    .single();
  if (error) return falha(error, 'criar');
  return { ok: true, valor: data.id };
}

export async function editarRemedio(remedioId: string, dados: DadosRemedio): Promise<Resultado<null>> {
  const { error } = await supabase.from('remedios').update(paraLinhaRemedio(dados)).eq('id', remedioId);
  if (error) return falha(error, 'editar');
  return { ok: true, valor: null };
}

/** Pausa (sem lembretes) ou retoma o remédio (RF05). */
export async function definirPausa(remedioId: string, pausado: boolean): Promise<Resultado<null>> {
  const { error } = await supabase.from('remedios').update({ ativo: !pausado }).eq('id', remedioId);
  if (error) return falha(error, 'pausar');
  return { ok: true, valor: null };
}

/** "Excluir" (RF05): some da lista e dos lembretes, mas o histórico fica. */
export async function arquivarRemedio(remedioId: string): Promise<Resultado<null>> {
  const { error } = await supabase
    .from('remedios')
    .update({ arquivado_em: new Date().toISOString() })
    .eq('id', remedioId);
  if (error) return falha(error, 'arquivar');
  return { ok: true, valor: null };
}

/** Reduz e envia a foto da caixa e guarda o caminho no remédio. */
export async function trocarFotoRemedio(
  idosoId: string,
  remedioId: string,
  foto: FotoEscolhida,
): Promise<Resultado<string>> {
  const caminho = caminhoFoto.remedio(idosoId, remedioId);
  const envio = await enviarFoto(caminho, foto);
  if (!envio.ok) return envio;
  const { error } = await supabase
    .from('remedios')
    .update({ foto_referencia_path: caminho })
    .eq('id', remedioId);
  if (error) return falha(error, 'foto');
  return { ok: true, valor: caminho };
}

// --- Horários (RF04) -------------------------------------------------------

export async function criarHorario(remedioId: string, horario: DadosHorario): Promise<Resultado<string>> {
  const { data, error } = await supabase
    .from('horarios')
    .insert({ remedio_id: remedioId, ...paraLinhaHorario(horario) })
    .select('id')
    .single();
  if (error) return falha(error, 'criar horário');
  return { ok: true, valor: data.id };
}

export async function editarHorario(horarioId: string, horario: DadosHorario): Promise<Resultado<null>> {
  const { error } = await supabase.from('horarios').update(paraLinhaHorario(horario)).eq('id', horarioId);
  if (error) return falha(error, 'editar horário');
  return { ok: true, valor: null };
}

/** Tira o horário sem apagar: as doses já registradas continuam no histórico. */
export async function desativarHorario(horarioId: string): Promise<Resultado<null>> {
  const { error } = await supabase.from('horarios').update({ ativo: false }).eq('id', horarioId);
  if (error) return falha(error, 'desativar horário');
  return { ok: true, valor: null };
}
