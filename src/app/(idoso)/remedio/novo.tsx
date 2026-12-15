import { TelaRemedio } from '@/components/tela-remedio';
import { useSessao } from '@/lib/sessao';
import { voltarOu } from '@/lib/navegacao';

/** Cadastro de remédio pelo idoso (RF03, RF04). */
export default function NovoRemedio() {
  const { usuario } = useSessao();
  if (!usuario) return null;
  return <TelaRemedio idosoId={usuario.id} aoTerminar={() => voltarOu('/remedios')} />;
}
