import { useLocalSearchParams } from 'expo-router';

import { TelaRemedio } from '@/components/tela-remedio';
import { useSessao } from '@/lib/sessao';
import { voltarOu } from '@/lib/navegacao';

/** Ver, mudar, pausar ou excluir um remédio do idoso (RF05). */
export default function Remedio() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { usuario } = useSessao();
  if (!usuario) return null;
  return <TelaRemedio key={id} idosoId={usuario.id} remedioId={id} aoTerminar={() => voltarOu('/remedios')} />;
}
