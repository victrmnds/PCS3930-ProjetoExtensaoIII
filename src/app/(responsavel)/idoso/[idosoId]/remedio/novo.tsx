import { useLocalSearchParams } from 'expo-router';

import { TelaRemedio } from '@/components/tela-remedio';
import { voltarOu } from '@/lib/navegacao';

/** Cadastro de remédio pelo responsável, para o idoso escolhido (RF03, RF04, RF12). */
export default function NovoRemedioDoIdoso() {
  const { idosoId } = useLocalSearchParams<{ idosoId: string }>();
  return (
    <TelaRemedio
      idosoId={idosoId}
      aoTerminar={() => voltarOu({ pathname: '/idoso/[idosoId]/remedios', params: { idosoId } })}
    />
  );
}
