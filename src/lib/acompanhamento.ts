// Dados do acompanhamento pelo responsável (RF09, RF10, RF11, RF12).
// O acesso é decidido no banco (RLS, RN07): o responsável só vê as doses,
// confirmações e fotos de quem tem vínculo ativo com ele, e só os próprios alertas.

import { chaveDoDia, inicioDoDia, statusParaResponsavel } from '@/domain/acompanhamento';
import type { StatusDose } from '@/domain/doses';
import { supabase } from '@/lib/supabase';

type Resultado<T> = { ok: true; valor: T } | { ok: false; mensagem: string };

const SEM_INTERNET = 'Sem internet. Tente de novo daqui a pouco.';

/** Por quanto tempo o link de uma foto vale (o bucket "fotos" é privado). */
const SEGUNDOS_LINK_FOTO = 60 * 60;

/** RF10: histórico dos últimos 30 dias. */
export const DIAS_DE_HISTORICO = 30;

export type DoseAcompanhada = {
  id: string;
  idosoId: string;
  previstoPara: Date;
  /** Já ajustado para o responsável (ver statusParaResponsavel). */
  status: StatusDose;
  remedio: string;
  dosagem: string;
  confirmacao: {
    confirmadoEm: Date;
    recebidoEm: Date;
    fotoPath: string | null;
  } | null;
};

export type DiaDoHistorico = {
  /** "2026-12-14" */
  chave: string;
  data: Date;
  doses: DoseAcompanhada[];
};

export type Alerta = {
  id: string;
  doseId: string;
  idosoId: string;
  idosoNome: string;
  remedio: string;
  previstoPara: Date;
  enviadoEm: Date;
  lido: boolean;
};

const CAMPOS_DOSE =
  'id, idoso_id, previsto_para, status, adiado_ate, horarios(remedios(nome, dosagem)), confirmacoes(confirmado_em, recebido_em, foto_path)';

type LinhaDose = {
  id: string;
  idoso_id: string;
  previsto_para: string;
  status: StatusDose;
  adiado_ate: string | null;
  horarios: { remedios: { nome: string; dosagem: string } | null } | null;
  confirmacoes: { confirmado_em: string; recebido_em: string; foto_path: string | null } | null;
};

function paraDose(linha: LinhaDose, agora = new Date()): DoseAcompanhada {
  const previstoPara = new Date(linha.previsto_para);
  const c = linha.confirmacoes;
  return {
    id: linha.id,
    idosoId: linha.idoso_id,
    previstoPara,
    status: statusParaResponsavel(
      linha.status,
      previstoPara,
      linha.adiado_ate ? new Date(linha.adiado_ate) : null,
      agora,
    ),
    remedio: linha.horarios?.remedios?.nome ?? 'Remédio',
    dosagem: linha.horarios?.remedios?.dosagem ?? '',
    confirmacao: c
      ? { confirmadoEm: new Date(c.confirmado_em), recebidoEm: new Date(c.recebido_em), fotoPath: c.foto_path }
      : null,
  };
}

/** Nome do idoso (o responsável só vê o nome de quem está vinculado a ele). */
export async function buscarNomeDoIdoso(idosoId: string): Promise<Resultado<string>> {
  const { data, error } = await supabase.from('usuarios').select('nome').eq('id', idosoId).maybeSingle();
  if (error) return { ok: false, mensagem: SEM_INTERNET };
  if (!data) return { ok: false, mensagem: 'Você não acompanha mais esta pessoa.' };
  return { ok: true, valor: data.nome };
}

/** RF09: doses de hoje do idoso, em ordem de horário. */
export async function listarDosesDeHoje(idosoId: string): Promise<Resultado<DoseAcompanhada[]>> {
  // Garante que as doses de hoje existem mesmo se o pg_cron ainda não rodou.
  // Se falhar, segue com o que já existe.
  await supabase.rpc('gerar_doses', { p_idoso: idosoId });

  const inicio = inicioDoDia(new Date());
  const fim = new Date(inicio);
  fim.setDate(fim.getDate() + 1);

  const { data, error } = await supabase
    .from('doses')
    .select(CAMPOS_DOSE)
    .eq('idoso_id', idosoId)
    .gte('previsto_para', inicio.toISOString())
    .lt('previsto_para', fim.toISOString())
    .order('previsto_para');
  if (error) return { ok: false, mensagem: SEM_INTERNET };
  const agora = new Date();
  return { ok: true, valor: data.map((linha) => paraDose(linha, agora)) };
}

/**
 * RF10: histórico por dia, do mais recente ao mais antigo, até agora. Doses
 * futuras de hoje ficam de fora (estão em "Doses de hoje").
 */
export async function listarHistorico(idosoId: string): Promise<Resultado<DiaDoHistorico[]>> {
  const agora = new Date();
  const inicio = inicioDoDia(agora);
  inicio.setDate(inicio.getDate() - (DIAS_DE_HISTORICO - 1));

  const { data, error } = await supabase
    .from('doses')
    .select(CAMPOS_DOSE)
    .eq('idoso_id', idosoId)
    .gte('previsto_para', inicio.toISOString())
    .lte('previsto_para', agora.toISOString())
    .order('previsto_para', { ascending: false });
  if (error) return { ok: false, mensagem: SEM_INTERNET };

  const dias = new Map<string, DiaDoHistorico>();
  for (const linha of data) {
    const dose = paraDose(linha, agora);
    const chave = chaveDoDia(dose.previstoPara);
    let dia = dias.get(chave);
    if (!dia) {
      dia = { chave, data: inicioDoDia(dose.previstoPara), doses: [] };
      dias.set(chave, dia);
    }
    dia.doses.push(dose);
  }
  // Dentro de cada dia, do horário mais cedo ao mais tarde.
  for (const dia of dias.values()) dia.doses.reverse();
  return { ok: true, valor: [...dias.values()] };
}

/** Uma dose com a confirmação, para a tela de detalhe. */
export async function buscarDose(doseId: string): Promise<Resultado<DoseAcompanhada>> {
  const { data, error } = await supabase.from('doses').select(CAMPOS_DOSE).eq('id', doseId).maybeSingle();
  if (error) return { ok: false, mensagem: SEM_INTERNET };
  if (!data) return { ok: false, mensagem: 'Não encontramos este remédio. Volte e tente de novo.' };
  return { ok: true, valor: paraDose(data) };
}

/** Link temporário para mostrar uma foto do bucket privado "fotos". */
export async function linkDaFoto(caminho: string): Promise<Resultado<string>> {
  const { data, error } = await supabase.storage.from('fotos').createSignedUrl(caminho, SEGUNDOS_LINK_FOTO);
  if (error || !data) return { ok: false, mensagem: 'Não foi possível abrir a foto. Tente de novo daqui a pouco.' };
  return { ok: true, valor: data.signedUrl };
}

/**
 * RF11: alertas do responsável logado (o RLS só devolve os dele), os não lidos
 * primeiro. Alertas de quem ele deixou de acompanhar não aparecem.
 */
export async function listarAlertas(limite = 30): Promise<Resultado<Alerta[]>> {
  const { data, error } = await supabase
    .from('alertas')
    .select(
      'id, dose_id, enviado_em, lido_em, doses(previsto_para, idoso_id, usuarios!doses_idoso_id_fkey(nome), horarios(remedios(nome)))',
    )
    .order('lido_em', { ascending: false, nullsFirst: true })
    .order('enviado_em', { ascending: false })
    .limit(limite);
  if (error) return { ok: false, mensagem: SEM_INTERNET };

  const alertas: Alerta[] = [];
  for (const a of data) {
    const dose = a.doses;
    if (!dose?.usuarios) continue;
    alertas.push({
      id: a.id,
      doseId: a.dose_id,
      idosoId: dose.idoso_id,
      idosoNome: dose.usuarios.nome,
      remedio: dose.horarios?.remedios?.nome ?? 'Remédio',
      previstoPara: new Date(dose.previsto_para),
      enviadoEm: new Date(a.enviado_em),
      lido: a.lido_em !== null,
    });
  }
  return { ok: true, valor: alertas };
}

export async function marcarAlertaComoLido(alertaId: string): Promise<Resultado<null>> {
  const { error } = await supabase
    .from('alertas')
    .update({ lido_em: new Date().toISOString() })
    .eq('id', alertaId)
    .is('lido_em', null);
  if (error) return { ok: false, mensagem: SEM_INTERNET };
  return { ok: true, valor: null };
}

/** Ao abrir o detalhe de uma dose, os alertas dela deixam de ser novidade. */
export async function marcarAlertasDaDoseComoLidos(doseId: string): Promise<Resultado<null>> {
  const { error } = await supabase
    .from('alertas')
    .update({ lido_em: new Date().toISOString() })
    .eq('dose_id', doseId)
    .is('lido_em', null);
  if (error) return { ok: false, mensagem: SEM_INTERNET };
  return { ok: true, valor: null };
}
