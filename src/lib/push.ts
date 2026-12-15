// Avisos no celular do responsável quando o idoso não confirma um remédio
// (RN04, RF11). O servidor marca a dose como perdida e cria o alerta; a Edge
// Function supabase/functions/enviar-alertas manda o push para os aparelhos
// guardados em "dispositivos". Aqui o app só pede a permissão e guarda o token.
//
// Limitações (documentação do Expo SDK 58):
// - Push remoto não funciona no navegador nem no Expo Go do Android: precisa
//   de um development build (eas build).
// - getExpoPushTokenAsync precisa do projectId do EAS (app.json >
//   extra.eas.projectId, criado por `eas init`). Sem ele, os avisos ficam
//   indisponíveis e o painel não oferece ligá-los.

import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

type Resultado<T> = { ok: true; valor: T } | { ok: false; mensagem: string };

/** Canal do Android usado pelo push de alerta (o mesmo nome vai na Edge Function). */
export const CANAL_ALERTAS = 'alertas';

const CHAVE_TOKEN = 'tomei:token-push';
const CHAVE_DISPENSADO = 'tomei:avisos-dispensado';

/**
 * indisponivel: navegador, simulador, Expo Go no Android ou sem projeto EAS.
 * perguntar: ainda não pedimos a permissão. ligados: permissão dada.
 * negados: a pessoa recusou (ou tocou em "Agora não").
 */
export type SituacaoAvisos = 'indisponivel' | 'perguntar' | 'ligados' | 'negados';

/** Conteúdo de "data" no push enviado pela Edge Function. */
export type DadosDoAviso = { tipo: 'alerta'; alertaId: string; doseId: string; idosoId: string };

function idDoProjetoEas(): string | null {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? null;
}

function motivoIndisponivel(): string | null {
  if (Platform.OS === 'web') return 'navegador';
  if (!Device.isDevice) return 'simulador ou emulador';
  if (Platform.OS === 'android' && Constants.executionEnvironment === ExecutionEnvironment.StoreClient) {
    return 'Expo Go no Android (precisa de development build)';
  }
  if (!idDoProjetoEas()) return 'falta extra.eas.projectId no app.json (rode eas init)';
  return null;
}

export async function situacaoDosAvisos(): Promise<SituacaoAvisos> {
  const motivo = motivoIndisponivel();
  if (motivo) {
    if (__DEV__ && Platform.OS !== 'web') console.info('[push] avisos indisponíveis:', motivo);
    return 'indisponivel';
  }
  try {
    const { status, canAskAgain } = await Notifications.getPermissionsAsync();
    if (status === 'granted') return 'ligados';
    if (!canAskAgain) return 'negados';
    return (await AsyncStorage.getItem(CHAVE_DISPENSADO)) ? 'negados' : 'perguntar';
  } catch {
    return 'indisponivel';
  }
}

/** "Agora não": o painel para de perguntar neste aparelho. */
export async function dispensarPergunta() {
  await AsyncStorage.setItem(CHAVE_DISPENSADO, '1');
}

/** Pede a permissão e registra o aparelho. Devolve true se os avisos ficaram ligados. */
export async function ligarAvisos(): Promise<Resultado<boolean>> {
  if (motivoIndisponivel()) return { ok: true, valor: false };
  try {
    // Android 13+: o canal precisa existir antes do pedido de permissão.
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CANAL_ALERTAS, {
        name: 'Remédio não tomado',
        description: 'Avisa quando a pessoa que você acompanha não confirma um remédio.',
        importance: AndroidImportance.HIGH,
        sound: 'default',
      });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') {
      ({ status } = await Notifications.requestPermissionsAsync());
    }
    if (status !== 'granted') {
      await dispensarPergunta();
      return { ok: true, valor: false };
    }
  } catch {
    return { ok: false, mensagem: 'Não foi possível ligar os avisos agora. Tente de novo mais tarde.' };
  }
  const registro = await registrarAparelho();
  return registro.ok ? { ok: true, valor: true } : registro;
}

/**
 * Guarda o token deste aparelho em "dispositivos" (RLS: cada um gerencia os
 * seus). Chamar sempre que o responsável abrir o app com os avisos ligados: o
 * token pode mudar.
 */
export async function registrarAparelho(): Promise<Resultado<null>> {
  const projectId = idDoProjetoEas();
  if (motivoIndisponivel() || !projectId) return { ok: true, valor: null };

  let token: string;
  try {
    token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  } catch (erro) {
    if (__DEV__) console.warn('[push] getExpoPushTokenAsync falhou', erro);
    return { ok: false, mensagem: 'Sem internet. Os avisos serão ligados quando a internet voltar.' };
  }

  const { data: sessao } = await supabase.auth.getSession();
  const usuarioId = sessao.session?.user.id;
  if (!usuarioId) return { ok: true, valor: null };

  const { error } = await supabase
    .from('dispositivos')
    .upsert(
      { usuario_id: usuarioId, expo_push_token: token, plataforma: Platform.OS === 'ios' ? 'ios' : 'android' },
      { onConflict: 'expo_push_token' },
    );
  if (error) {
    if (__DEV__) console.warn('[push] não salvou o token', error.code, error.message);
    return { ok: false, mensagem: 'Sem internet. Os avisos serão ligados quando a internet voltar.' };
  }
  await AsyncStorage.setItem(CHAVE_TOKEN, token);
  return { ok: true, valor: null };
}

/** Ao sair da conta: este aparelho para de receber os avisos dela. */
export async function esquecerAparelho() {
  const token = await AsyncStorage.getItem(CHAVE_TOKEN);
  if (!token) return;
  await supabase.from('dispositivos').delete().eq('expo_push_token', token);
  await AsyncStorage.removeItem(CHAVE_TOKEN);
}

function lerDados(resposta: Notifications.NotificationResponse | null): DadosDoAviso | null {
  const dados = resposta?.notification.request.content.data as Partial<DadosDoAviso> | undefined;
  if (dados?.tipo !== 'alerta' || !dados.doseId || !dados.idosoId || !dados.alertaId) return null;
  return dados as DadosDoAviso;
}

/**
 * Chama aoTocar quando o responsável toca num aviso de remédio não tomado,
 * inclusive quando o toque abriu o app. Avisos de outro tipo (os lembretes do
 * idoso) são ignorados.
 */
export function useAvisoTocado(aoTocar: (dados: DadosDoAviso) => void) {
  const callback = useRef(aoTocar);
  useEffect(() => {
    callback.current = aoTocar;
  });

  useEffect(() => {
    if (Platform.OS === 'web') return;

    const inicial = lerDados(Notifications.getLastNotificationResponse());
    if (inicial) {
      Notifications.clearLastNotificationResponse();
      callback.current(inicial);
    }

    const assinatura = Notifications.addNotificationResponseReceivedListener((resposta) => {
      const dados = lerDados(resposta);
      if (!dados) return;
      Notifications.clearLastNotificationResponse();
      callback.current(dados);
    });
    return () => assinatura.remove();
  }, []);
}
