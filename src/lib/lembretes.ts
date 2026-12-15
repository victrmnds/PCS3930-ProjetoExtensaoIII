// Lembretes progressivos com notificações locais (RF06, RNF03): as etapas de
// cada dose são agendadas de uma vez e disparam com o app fechado e sem
// internet. Na web, o Metro usa lembretes.web.ts (sem notificações).
//
// O que falta para um alarme de verdade (tela cheia, som contínuo) está em
// "Lembretes e offline" no CLAUDE.md.

import * as Notifications from 'expo-notifications';
import {
  AndroidAudioContentType,
  AndroidAudioUsage,
  AndroidImportance,
  AndroidNotificationVisibility,
  IosAuthorizationStatus,
} from 'expo-notifications';
import { Linking, Platform } from 'react-native';

import { Cores } from '@/constants/tema';
import { MAXIMO_ADIAMENTOS, TOTAL_ETAPAS } from '@/domain/doses';
import { chavesDaDose, lembretesParaAgendar, textoDoLembrete } from '@/domain/lembretes';
import type { DoseGuardada } from '@/lib/tipos-locais';

/** No celular há notificações; na web, não. */
export const LEMBRETES_DISPONIVEIS = true;

/** Botões da notificação. Identificadores sem ":" nem "-" (exigência da biblioteca). */
export const ACAO_TOMEI = 'tomei';
export const ACAO_ADIAR = 'adiar';

const CATEGORIA_COM_ADIAR = 'lembrete_dose';
const CATEGORIA_SEM_ADIAR = 'lembrete_dose_sem_adiar';

/**
 * Canais do Android com importância crescente. O Android não deixa mudar som,
 * vibração ou importância de um canal depois de criado: para mudar, crie um
 * canal com outro id.
 */
const CANAL_DA_ETAPA: Record<number, string> = {
  1: 'lembrete_etapa_1',
  2: 'lembrete_etapa_2',
  3: 'lembrete_etapa_3',
};

const PREFIXO = 'tomei_';

/** Dados que vão dentro de cada notificação, para saber qual dose abrir. */
export type DadosDoLembrete = {
  /** Distingue dos avisos de push do responsável (tipo 'alerta', src/lib/push.ts da frente C). */
  tipo: 'lembrete';
  doseId: string;
  etapa: number;
  /** Resume horário e texto: se mudar, a notificação é refeita. */
  assinatura: string;
};

async function criarCanais() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CANAL_DA_ETAPA[1], {
    name: 'Hora do remédio',
    description: 'Primeiro aviso, na hora de tomar.',
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 400, 250, 400],
    lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
  });
  await Notifications.setNotificationChannelAsync(CANAL_DA_ETAPA[2], {
    name: 'Remédio ainda não tomado',
    description: 'Segundo aviso, mais insistente.',
    importance: AndroidImportance.MAX,
    vibrationPattern: [0, 700, 300, 700, 300, 700],
    lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
  });
  await Notifications.setNotificationChannelAsync(CANAL_DA_ETAPA[3], {
    name: 'Alarme do remédio',
    description: 'Último aviso, com som de alarme, mesmo no modo silencioso.',
    importance: AndroidImportance.MAX,
    vibrationPattern: [0, 1000, 400, 1000, 400, 1000, 400, 1000],
    lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
    bypassDnd: true,
    audioAttributes: {
      usage: AndroidAudioUsage.ALARM,
      contentType: AndroidAudioContentType.SONIFICATION,
    },
  });
}

async function criarCategorias() {
  const tomei: Notifications.NotificationAction = {
    identifier: ACAO_TOMEI,
    buttonTitle: 'Tomei',
    options: { opensAppToForeground: true },
  };
  // Abre o app para gravar o adiamento: sem o app aberto, o iOS não roda o código.
  const adiar: Notifications.NotificationAction = {
    identifier: ACAO_ADIAR,
    buttonTitle: 'Daqui a pouco',
    options: { opensAppToForeground: true },
  };
  await Notifications.setNotificationCategoryAsync(CATEGORIA_COM_ADIAR, [tomei, adiar]);
  await Notifications.setNotificationCategoryAsync(CATEGORIA_SEM_ADIAR, [tomei]);
}

let configuracao: Promise<void> | null = null;

/**
 * Prepara canais, botões e a exibição com o app aberto. Precisa rodar antes
 * do pedido de permissão (no Android 13+, sem canal o pedido não aparece).
 */
export function configurarLembretes() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  configuracao ??= Promise.all([criarCanais(), criarCategorias()])
    .then(() => undefined)
    .catch((erro) => {
      configuracao = null;
      if (__DEV__) console.warn('[lembretes] configuração', erro);
    });
  return configuracao;
}

export type SituacaoDaPermissao = 'permitido' | 'perguntar' | 'negado';

export async function situacaoDaPermissao(): Promise<SituacaoDaPermissao> {
  const atual = await Notifications.getPermissionsAsync();
  if (atual.granted || atual.ios?.status === IosAuthorizationStatus.PROVISIONAL) return 'permitido';
  return atual.canAskAgain ? 'perguntar' : 'negado';
}

/** Mostra o pedido do sistema. Chame só depois de explicar para que serve. */
export async function pedirPermissao(): Promise<SituacaoDaPermissao> {
  await configurarLembretes();
  await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowSound: true, allowBadge: false },
  });
  return situacaoDaPermissao();
}

/** Abre os ajustes do app, para quem negou a permissão antes. */
export function abrirAjustes() {
  return Linking.openSettings();
}

function lerDados(notificacao: Notifications.Notification | Notifications.NotificationRequest): DadosDoLembrete | null {
  const pedido = 'request' in notificacao ? notificacao.request : notificacao;
  const dados = pedido.content.data as Partial<DadosDoLembrete> | null | undefined;
  return dados?.tipo === 'lembrete' && typeof dados.doseId === 'string' ? (dados as DadosDoLembrete) : null;
}

/**
 * Deixa agendado exatamente o que lembretesParaAgendar pede: cancela o que
 * sobrou ou mudou e agenda o que falta. Chamado ao abrir o app, ao voltar ao
 * primeiro plano, depois de sincronizar, confirmar ou adiar.
 */
export async function reagendarLembretes(doses: DoseGuardada[], minutosPorEtapa: number, agora = new Date()) {
  await configurarLembretes();
  if ((await situacaoDaPermissao()) !== 'permitido') return;

  const porId = new Map(doses.map((d) => [d.id, d]));
  const desejados = new Map(
    lembretesParaAgendar(doses, minutosPorEtapa, agora).map((l) => {
      const dose = porId.get(l.doseId)!;
      const texto = textoDoLembrete(l.etapa, dose.nome, dose.dosagem);
      const categoria = dose.adiamentos < MAXIMO_ADIAMENTOS ? CATEGORIA_COM_ADIAR : CATEGORIA_SEM_ADIAR;
      const assinatura = [l.em.getTime(), categoria, texto.titulo, texto.corpo].join('|');
      return [l.chave, { ...l, ...texto, categoria, assinatura }] as const;
    }),
  );

  for (const pedido of await Notifications.getAllScheduledNotificationsAsync()) {
    if (!pedido.identifier.startsWith(PREFIXO)) continue;
    const desejado = desejados.get(pedido.identifier);
    if (desejado && lerDados(pedido)?.assinatura === desejado.assinatura) {
      desejados.delete(pedido.identifier);
    } else {
      await Notifications.cancelScheduledNotificationAsync(pedido.identifier);
    }
  }

  for (const l of desejados.values()) {
    const dados: DadosDoLembrete = { tipo: 'lembrete', doseId: l.doseId, etapa: l.etapa, assinatura: l.assinatura };
    const final = l.etapa === TOTAL_ETAPAS;
    try {
      await Notifications.scheduleNotificationAsync({
        identifier: l.chave,
        content: {
          title: l.titulo,
          body: l.corpo,
          data: dados,
          sound: 'default',
          categoryIdentifier: l.categoria,
          color: Cores.primaria,
          priority:
            l.etapa === 1
              ? Notifications.AndroidNotificationPriority.HIGH
              : Notifications.AndroidNotificationPriority.MAX,
          // Etapa 3: não some ao deslizar; o app tira quando a dose é confirmada.
          sticky: final,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: l.em,
          channelId: CANAL_DA_ETAPA[l.etapa],
          // Horário exato mesmo com economia de bateria (Android 12+ precisa de permissão; sem ela, vira bestEffort).
          delivery: 'alarmClock',
        },
      });
    } catch (erro) {
      if (__DEV__) console.warn('[lembretes] agendar', l.chave, erro);
    }
  }

  await limparAvisosVencidos(doses);
}

/** Tira da barra de notificações os avisos de doses que já não estão abertas. */
async function limparAvisosVencidos(doses: DoseGuardada[]) {
  const abertas = new Set(
    doses.filter((d) => !d.confirmadoEmLocal && ['pendente', 'atrasada'].includes(d.status)).map((d) => d.id),
  );
  for (const aviso of await Notifications.getPresentedNotificationsAsync()) {
    const dados = lerDados(aviso);
    if (dados && !abertas.has(dados.doseId)) {
      await Notifications.dismissNotificationAsync(aviso.request.identifier);
    }
  }
}

/** Ao confirmar ou adiar: cancela o que falta disparar e tira da tela o que já apareceu. */
export async function cancelarLembretesDaDose(doseId: string) {
  const chaves = new Set(chavesDaDose(doseId));
  await Promise.all([...chaves].map((chave) => Notifications.cancelScheduledNotificationAsync(chave)));
  for (const aviso of await Notifications.getPresentedNotificationsAsync()) {
    if (chaves.has(aviso.request.identifier) || lerDados(aviso)?.doseId === doseId) {
      await Notifications.dismissNotificationAsync(aviso.request.identifier);
    }
  }
}

/** Ao sair da conta: nenhum lembrete deve continuar tocando. */
export async function cancelarTodosOsLembretes() {
  for (const pedido of await Notifications.getAllScheduledNotificationsAsync()) {
    if (pedido.identifier.startsWith(PREFIXO)) await Notifications.cancelScheduledNotificationAsync(pedido.identifier);
  }
  await Notifications.dismissAllNotificationsAsync();
}

export type RespostaAoLembrete = { doseId: string; acao: 'abrir' | 'tomei' | 'adiar' };

function paraResposta(resposta: Notifications.NotificationResponse | null | undefined): RespostaAoLembrete | null {
  if (!resposta) return null;
  const dados = lerDados(resposta.notification);
  if (!dados) return null;
  const acao =
    resposta.actionIdentifier === ACAO_TOMEI ? 'tomei' : resposta.actionIdentifier === ACAO_ADIAR ? 'adiar' : 'abrir';
  return { doseId: dados.doseId, acao };
}

/**
 * Escuta toques nas notificações, inclusive o que abriu o app fechado.
 * Cada resposta é entregue uma vez só. Devolve a função para parar de escutar.
 */
const respostasTratadas = new Set<string>();

export function escutarRespostas(aoResponder: (resposta: RespostaAoLembrete) => void) {
  let ativo = true;
  const tratar = (resposta: Notifications.NotificationResponse | null) => {
    const r = paraResposta(resposta);
    if (!ativo || !r || !resposta) return;
    // O toque pode chegar pelo ouvinte e também como "última resposta".
    const chave = `${resposta.notification.request.identifier}|${resposta.actionIdentifier}|${resposta.notification.date}`;
    if (respostasTratadas.has(chave)) return;
    respostasTratadas.add(chave);
    Notifications.clearLastNotificationResponseAsync().catch(() => {});
    aoResponder(r);
  };
  Notifications.getLastNotificationResponseAsync()
    .then(tratar)
    .catch(() => {});
  const inscricao = Notifications.addNotificationResponseReceivedListener(tratar);
  return () => {
    ativo = false;
    inscricao.remove();
  };
}
