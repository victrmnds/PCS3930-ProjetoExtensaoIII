import { useLocalSearchParams } from 'expo-router';

import { TelaRemedio } from '@/components/tela-remedio';
import { voltarOu } from '@/lib/navegacao';

/** Ver, mudar, pausar ou excluir um remédio do idoso escolhido (RF05, RF12). */
export default function RemedioDoIdoso() {
  const { idosoId, id } = useLocalSearchParams<{ idosoId: string; id: string }>();
  return (
    <TelaRemedio
      key={id}
      idosoId={idosoId}
      remedioId={id}
      aoTerminar={() => voltarOu({ pathname: '/idoso/[idosoId]/remedios', params: { idosoId } })}
    />
  );
}
