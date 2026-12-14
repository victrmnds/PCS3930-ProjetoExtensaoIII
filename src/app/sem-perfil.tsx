import { Botao, Tela, Texto } from '@/components/ui';
import { useSessao } from '@/lib/sessao';

/** Há login, mas o perfil não carregou (sem internet no primeiro acesso, por exemplo). */
export default function SemPerfil() {
  const { recarregar, sair } = useSessao();

  return (
    <Tela centralizar>
      <Texto tipo="titulo">Não conseguimos abrir sua conta</Texto>
      <Texto>Confira se o celular está com internet e tente de novo.</Texto>
      <Botao titulo="Tentar de novo" onPress={recarregar} />
      <Botao titulo="Sair" variante="secundario" onPress={sair} />
    </Tela>
  );
}
