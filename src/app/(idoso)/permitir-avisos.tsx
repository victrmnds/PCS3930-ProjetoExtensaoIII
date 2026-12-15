import { Redirect, router } from 'expo-router';
import { useState } from 'react';

import { Botao, Tela, Texto } from '@/components/ui';
import { useDoses } from '@/lib/doses-do-idoso';
import { LEMBRETES_DISPONIVEIS, pedirPermissao } from '@/lib/lembretes';

/**
 * Explica, em palavras simples, por que o Tomei precisa mostrar avisos, antes
 * do pedido do sistema (que só pode ser feito uma vez). Aberta pela tela Hoje.
 */
export default function PermitirAvisos() {
  const { sincronizarAgora } = useDoses();
  const [pedindo, setPedindo] = useState(false);

  if (!LEMBRETES_DISPONIVEIS) return <Redirect href="/hoje" />;

  async function permitir() {
    setPedindo(true);
    await pedirPermissao().catch(() => {});
    setPedindo(false);
    // Com a permissão, os lembretes são agendados na hora.
    sincronizarAgora();
    router.dismissTo('/hoje');
  }

  return (
    <Tela centralizar>
      <Texto tipo="titulo">Avisos na hora do remédio</Texto>
      <Texto>
        O Tomei avisa você na hora de cada remédio, mesmo com o celular bloqueado e sem internet. Se você não responder,
        o aviso fica mais forte, até tocar como um alarme.
      </Texto>
      <Texto>Na próxima mensagem do celular, toque em “Permitir”.</Texto>
      <Botao titulo="Continuar" onPress={permitir} carregando={pedindo} />
      <Botao titulo="Agora não" variante="secundario" onPress={() => router.dismissTo('/hoje')} />
    </Tela>
  );
}
