import { router, Stack } from 'expo-router';
import { useEffect } from 'react';

import { DosesProvider, useDoses } from '@/lib/doses-do-idoso';
import { escutarRespostas } from '@/lib/lembretes';

/**
 * Toque numa notificação de lembrete (RNF02: poucos toques, sem menus):
 * no corpo abre o Lembrete, em "Tomei" abre direto a câmera e em
 * "Daqui a pouco" adia e mostra o Lembrete com a nova hora.
 */
function RespostasDosLembretes() {
  const { adiarDose } = useDoses();

  useEffect(
    () =>
      escutarRespostas(async ({ doseId, acao }) => {
        if (acao === 'tomei') {
          router.push({ pathname: '/camera/[doseId]', params: { doseId } });
          return;
        }
        if (acao === 'adiar') {
          const novaHora = await adiarDose(doseId);
          router.push({
            pathname: '/lembrete/[doseId]',
            params: novaHora ? { doseId, adiadoAte: String(novaHora.getTime()) } : { doseId },
          });
          return;
        }
        router.push({ pathname: '/lembrete/[doseId]', params: { doseId } });
      }),
    [adiarDose],
  );

  return null;
}

/** Área do idoso (e do cuidador, que usa a mesma conta no próprio celular). */
export default function IdosoLayout() {
  return (
    <DosesProvider>
      <RespostasDosLembretes />
      <Stack screenOptions={{ headerShown: false }} />
    </DosesProvider>
  );
}
