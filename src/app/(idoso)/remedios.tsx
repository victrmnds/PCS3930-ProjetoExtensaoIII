import { router } from 'expo-router';

import { TelaRemedios } from '@/components/tela-remedios';
import { useSessao } from '@/lib/sessao';
import { voltarOu } from '@/lib/navegacao';

/** "Meus remédios" do idoso (RF03–RF05). */
export default function MeusRemedios() {
  const { usuario } = useSessao();
  if (!usuario) return null;
  return (
    <TelaRemedios
      idosoId={usuario.id}
      abrirNovo={() => router.push('/remedio/novo')}
      abrirRemedio={(id) => router.push({ pathname: '/remedio/[id]', params: { id } })}
      voltar={() => voltarOu('/hoje')}
    />
  );
}
