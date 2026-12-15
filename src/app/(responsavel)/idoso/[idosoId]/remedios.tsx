import { router, useLocalSearchParams } from 'expo-router';

import { TelaRemedios } from '@/components/tela-remedios';
import { voltarOu } from '@/lib/navegacao';

/** Remédios de um idoso que o responsável acompanha (RF03–RF05, RF12). */
export default function RemediosDoIdoso() {
  const { idosoId } = useLocalSearchParams<{ idosoId: string }>();
  return (
    <TelaRemedios
      idosoId={idosoId}
      abrirNovo={() => router.push({ pathname: '/idoso/[idosoId]/remedio/novo', params: { idosoId } })}
      abrirRemedio={(id) => router.push({ pathname: '/idoso/[idosoId]/remedio/[id]', params: { idosoId, id } })}
      voltar={() => voltarOu('/painel')}
    />
  );
}
