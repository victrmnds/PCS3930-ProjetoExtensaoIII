// Doses do idoso para as telas: lidas do banco local (funciona sem internet),
// sincronizadas com o servidor ao abrir, ao voltar ao primeiro plano e quando
// a internet volta, e com os lembretes sempre reagendados (RNF03, RNF04).

import * as Network from 'expo-network';
import { createContext, use, useCallback, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';

import { adiar as calcularAdiamento } from '@/domain/lembretes';
import * as bancoLocal from '@/lib/banco-local';
import { guardarFotoDaDose } from '@/lib/foto-da-dose';
import {
  cancelarLembretesDaDose,
  cancelarTodosOsLembretes,
  configurarLembretes,
  reagendarLembretes,
} from '@/lib/lembretes';
import { useSessao } from '@/lib/sessao';
import { sincronizar } from '@/lib/sincronizacao';
import type { DoseGuardada } from '@/lib/tipos-locais';

/** Padrão do banco (usuarios.minutos_por_etapa) enquanto o perfil não chega. */
const MINUTOS_POR_ETAPA_PADRAO = 10;

/** Com o app aberto, tenta enviar o que falta e atualizar a cada 5 minutos. */
const INTERVALO_SINCRONIZACAO = 5 * 60_000;

type Doses = {
  /** null até ler o banco local pela primeira vez. */
  doses: DoseGuardada[] | null;
  /** Hora usada para calcular os status; avança a cada 30 s. */
  agora: Date;
  minutosPorEtapa: number;
  /** false quando a última tentativa de falar com o servidor falhou. */
  conectado: boolean | null;
  /** Confirmações guardadas no aparelho esperando internet. */
  naoEnviadas: number;
  sincronizarAgora: () => Promise<void>;
  /** RF07/RN02: confirma com a foto. Funciona sem internet (RNF04). */
  confirmar: (doseId: string, fotoUri: string) => Promise<boolean>;
  /** RN03: "Daqui a pouco". Devolve a nova hora do lembrete, ou null se não pode adiar. */
  adiarDose: (doseId: string) => Promise<Date | null>;
  /**
   * Para sair da conta: envia o que der e desliga os lembretes deste aparelho.
   * Devolve quantas confirmações não puderam ser enviadas (se > 0, nada foi apagado).
   */
  prepararSaida: (forcar?: boolean) => Promise<number>;
};

const DosesContext = createContext<Doses | null>(null);

export function useDoses() {
  const valor = use(DosesContext);
  if (!valor) throw new Error('useDoses precisa estar dentro de <DosesProvider />');
  return valor;
}

export function DosesProvider({ children }: PropsWithChildren) {
  const { usuario } = useSessao();
  const idosoId = usuario?.id ?? null;
  const minutosPorEtapa = usuario?.minutos_por_etapa ?? MINUTOS_POR_ETAPA_PADRAO;

  const [doses, setDoses] = useState<DoseGuardada[] | null>(null);
  const [agora, setAgora] = useState(() => new Date());
  const [conectado, setConectado] = useState<boolean | null>(null);
  const [naoEnviadas, setNaoEnviadas] = useState(0);
  const encerrado = useRef(false);

  /** Lê o banco local, atualiza a tela e reagenda os lembretes. */
  const recarregar = useCallback(async () => {
    if (!idosoId || encerrado.current) return;
    const [lidas, fila] = await Promise.all([bancoLocal.listarDoses(idosoId), bancoLocal.listarFila(idosoId)]);
    if (encerrado.current) return;
    setDoses(lidas);
    setNaoEnviadas(fila.length);
    setAgora(new Date());
    await reagendarLembretes(lidas, minutosPorEtapa).catch((erro) => {
      if (__DEV__) console.warn('[lembretes] reagendar', erro);
    });
  }, [idosoId, minutosPorEtapa]);

  const sincronizarAgora = useCallback(async () => {
    if (!idosoId || encerrado.current) return;
    const ok = await sincronizar(idosoId, minutosPorEtapa);
    setConectado(ok);
    await recarregar();
  }, [idosoId, minutosPorEtapa, recarregar]);

  useEffect(() => {
    if (!idosoId) return;
    encerrado.current = false;
    configurarLembretes();
    recarregar().catch((erro) => {
      if (__DEV__) console.warn('[doses] banco local', erro);
      setDoses([]);
    });
    sincronizarAgora();

    const aoMudarEstado = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') sincronizarAgora();
    });
    const aoMudarRede = Network.addNetworkStateListener((rede) => {
      if (rede.isConnected && rede.isInternetReachable !== false) sincronizarAgora();
    });
    const relogio = setInterval(() => setAgora(new Date()), 30_000);
    const periodica = setInterval(() => sincronizarAgora(), INTERVALO_SINCRONIZACAO);

    return () => {
      aoMudarEstado.remove();
      aoMudarRede.remove();
      clearInterval(relogio);
      clearInterval(periodica);
    };
  }, [idosoId, recarregar, sincronizarAgora]);

  const confirmar = useCallback(
    async (doseId: string, fotoUri: string) => {
      if (!idosoId) return false;
      const confirmadoEm = new Date();
      try {
        const guardada = await guardarFotoDaDose(doseId, fotoUri);
        await bancoLocal.enfileirarConfirmacao({ doseId, idosoId, fotoUri: guardada, confirmadoEm });
      } catch (erro) {
        if (__DEV__) console.warn('[doses] guardar confirmação', erro);
        return false;
      }
      await cancelarLembretesDaDose(doseId).catch(() => {});
      await recarregar();
      // Envia em seguida, sem esperar: a tela já mostra "Tomado".
      sincronizarAgora();
      return true;
    },
    [idosoId, recarregar, sincronizarAgora],
  );

  const adiarDose = useCallback(
    async (doseId: string) => {
      const dose = await bancoLocal.obterDose(doseId);
      const mudanca = dose ? calcularAdiamento(dose, new Date()) : null;
      if (!mudanca) return null;
      await bancoLocal.gravarMudancaDoLembrete(doseId, mudanca);
      await cancelarLembretesDaDose(doseId).catch(() => {});
      await recarregar();
      sincronizarAgora();
      return mudanca.adiadoAte;
    },
    [recarregar, sincronizarAgora],
  );

  const prepararSaida = useCallback(
    async (forcar = false) => {
      if (!idosoId) return 0;
      await sincronizar(idosoId, minutosPorEtapa);
      const pendentes = (await bancoLocal.listarFila(idosoId)).length;
      if (pendentes > 0 && !forcar) return pendentes;
      encerrado.current = true;
      await cancelarTodosOsLembretes().catch(() => {});
      await bancoLocal.limparBancoLocal(forcar);
      return 0;
    },
    [idosoId, minutosPorEtapa],
  );

  const valor: Doses = {
    doses,
    agora,
    minutosPorEtapa,
    conectado,
    naoEnviadas,
    sincronizarAgora,
    confirmar,
    adiarDose,
    prepararSaida,
  };

  return <DosesContext value={valor}>{children}</DosesContext>;
}
