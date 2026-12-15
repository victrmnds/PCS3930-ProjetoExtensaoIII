// Troca de dados entre o banco local e o Supabase (RNF03, RNF04):
// 1. envia as confirmações da fila (foto + linha em confirmacoes);
// 2. envia os "Daqui a pouco" e as mudanças de etapa feitas no aparelho;
// 3. busca as doses de hoje até daqui a 48 h e guarda no aparelho.
// Sem internet, para no primeiro passo que falhar e tenta de novo na próxima vez.

import type { PostgrestError } from '@supabase/supabase-js';

import {
  atualizacaoDeEtapa,
  HORAS_DA_JANELA,
  ordenarFila,
  resultadoDoEnvio,
  statusNoAparelho,
} from '@/domain/lembretes';
import * as bancoLocal from '@/lib/banco-local';
import { apagarFotoDaDose, lerFotoDaDose } from '@/lib/foto-da-dose';
import { caminhoFoto, supabase } from '@/lib/supabase';
import type { ConfirmacaoNaFila, DoseDoServidor } from '@/lib/tipos-locais';

/** Erro sem código do banco: a requisição nem chegou (sem internet, servidor fora). */
function semConexao(erro: Pick<PostgrestError, 'code'> | null) {
  return !!erro && !erro.code;
}

function avisar(...partes: unknown[]) {
  // Ajuda o grupo a investigar: aparece no terminal do Expo e no console do navegador.
  if (__DEV__) console.warn('[sincronizacao]', ...partes);
}

/** Envia uma confirmação. Devolve false se ficou sem conexão (para tudo). */
async function enviarConfirmacao(item: ConfirmacaoNaFila, minutosPorEtapa: number): Promise<boolean> {
  const caminho = caminhoFoto.dose(item.idosoId, item.doseId);
  let fotoPath: string | null = caminho;

  if (!item.fotoEnviada) {
    let foto: ArrayBuffer | null = null;
    try {
      foto = await lerFotoDaDose(item.fotoUri);
    } catch (erro) {
      // A foto sumiu do aparelho: registra a tomada mesmo assim, sem foto.
      avisar('foto não encontrada', item.doseId, erro);
      fotoPath = null;
    }
    if (foto) {
      const { error } = await supabase.storage.from('fotos').upload(caminho, foto, { contentType: 'image/jpeg' });
      if (error) {
        // StorageApiError traz status/statusCode; sem eles, a requisição nem chegou.
        const detalhe = error as { status?: number; statusCode?: string; code?: string };
        // Já existe: foi enviada numa tentativa anterior que não chegou ao fim.
        const jaExiste =
          detalhe.statusCode === '409' ||
          detalhe.code === 'ResourceAlreadyExists' ||
          /already exists/i.test(error.message);
        if (!jaExiste) {
          avisar('envio da foto', item.doseId, detalhe.statusCode, error.message);
          await bancoLocal.registrarTentativa(item.doseId);
          return typeof detalhe.status === 'number';
        }
      }
      await bancoLocal.marcarFotoEnviada(item.doseId);
    }
  }

  let { error } = await supabase
    .from('confirmacoes')
    .insert({ dose_id: item.doseId, foto_path: fotoPath, confirmado_em: item.confirmadoEm.toISOString() });
  if (error?.code === '23514') {
    // Relógio do aparelho muito adiantado: o servidor recusa a hora; usa a do servidor.
    ({ error } = await supabase.from('confirmacoes').insert({ dose_id: item.doseId, foto_path: fotoPath }));
  }
  if (semConexao(error)) return false;

  const resultado = resultadoDoEnvio(error?.code);
  if (resultado === 'tentar_depois') {
    avisar('confirmação', item.doseId, error?.code, error?.message);
    await bancoLocal.registrarTentativa(item.doseId);
    return true;
  }
  if (resultado === 'descartar') avisar('dose não existe mais no servidor', item.doseId);

  const dose = await bancoLocal.obterDose(item.doseId);
  const status = dose ? statusNoAparelho(dose, minutosPorEtapa, new Date()) : 'tomada';
  await bancoLocal.concluirConfirmacao(item.doseId, status);
  apagarFotoDaDose(item.fotoUri);
  return true;
}

async function enviarFila(idosoId: string, minutosPorEtapa: number) {
  for (const item of ordenarFila(await bancoLocal.listarFila(idosoId))) {
    if (!(await enviarConfirmacao(item, minutosPorEtapa))) return false;
  }
  return true;
}

/** Envia "Daqui a pouco" e mudanças de etapa. Só mexe em doses ainda abertas no servidor. */
async function enviarMudancas(idosoId: string, minutosPorEtapa: number) {
  const agora = new Date();
  for (const dose of await bancoLocal.listarDoses(idosoId)) {
    const etapa = dose.alteradaNoAparelho ? null : atualizacaoDeEtapa(dose, minutosPorEtapa, agora);
    if (!dose.alteradaNoAparelho && !etapa) continue;

    const mudanca = dose.alteradaNoAparelho
      ? {
          status: dose.status,
          etapa_atual: dose.etapaAtual,
          adiamentos: dose.adiamentos,
          adiado_ate: dose.adiadoAte?.toISOString() ?? null,
        }
      : { status: etapa!.status, etapa_atual: etapa!.etapaAtual };

    const { error } = await supabase
      .from('doses')
      .update(mudanca)
      .eq('id', dose.id)
      .in('status', ['pendente', 'atrasada']);
    if (semConexao(error)) return false;
    // Outro erro (ex.: a dose mudou no servidor): não adianta insistir.
    if (error) avisar('mudança da dose', dose.id, error.code, error.message);
    if (dose.alteradaNoAparelho) await bancoLocal.marcarMudancaEnviada(dose);
  }
  return true;
}

async function buscarDoses(idosoId: string) {
  const de = new Date();
  de.setHours(0, 0, 0, 0);
  const ate = new Date(Date.now() + HORAS_DA_JANELA * 3_600_000);

  const gerar = await supabase.rpc('gerar_doses', { p_idoso: idosoId });
  if (semConexao(gerar.error)) return false;

  const { data, error } = await supabase
    .from('doses')
    .select(
      'id, idoso_id, previsto_para, status, etapa_atual, adiamentos, adiado_ate, horarios(remedio_id, remedios(nome, dosagem, foto_referencia_path))',
    )
    .eq('idoso_id', idosoId)
    .gte('previsto_para', de.toISOString())
    .lt('previsto_para', ate.toISOString())
    .order('previsto_para');
  if (error) {
    avisar('busca das doses', error.code, error.message);
    return false;
  }

  const doses: DoseDoServidor[] = data.map((d) => ({
    id: d.id,
    idosoId: d.idoso_id,
    remedioId: d.horarios?.remedio_id ?? '',
    previstoPara: new Date(d.previsto_para),
    status: d.status,
    etapaAtual: d.etapa_atual,
    adiamentos: d.adiamentos,
    adiadoAte: d.adiado_ate ? new Date(d.adiado_ate) : null,
    nome: d.horarios?.remedios?.nome ?? 'Remédio',
    dosagem: d.horarios?.remedios?.dosagem ?? '',
    fotoRemedioPath: d.horarios?.remedios?.foto_referencia_path ?? null,
  }));
  await bancoLocal.salvarDosesDoServidor(idosoId, doses, de, ate);
  return true;
}

let emAndamento: Promise<boolean> | null = null;

/**
 * Sincroniza tudo. Devolve true se conseguiu falar com o servidor até o fim.
 * Chamadas ao mesmo tempo esperam a que já está rodando.
 */
export function sincronizar(idosoId: string, minutosPorEtapa: number): Promise<boolean> {
  emAndamento ??= (async () => {
    try {
      return (
        (await enviarFila(idosoId, minutosPorEtapa)) &&
        (await enviarMudancas(idosoId, minutosPorEtapa)) &&
        (await buscarDoses(idosoId))
      );
    } catch (erro) {
      avisar('falhou', erro);
      return false;
    } finally {
      emAndamento = null;
    }
  })();
  return emAndamento;
}

/** Quantas confirmações ainda esperam internet. */
export async function confirmacoesNaoEnviadas(idosoId: string) {
  return (await bancoLocal.listarFila(idosoId)).length;
}
