import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';

import { CartaoDose, QuadroResumo, voltarAoPainel } from '@/components/acompanhamento';
import { Botao, Tela, Texto } from '@/components/ui';
import { resumir } from '@/domain/acompanhamento';
import { buscarNomeDoIdoso, listarDosesDeHoje, type DoseAcompanhada } from '@/lib/acompanhamento';

/** Com a tela aberta, as doses se atualizam sozinhas neste intervalo. */
const INTERVALO_ATUALIZACAO_MS = 60_000;

/** RF09: doses de hoje de uma pessoa acompanhada, com status e confirmação. */
export default function DosesDeHoje() {
  const { idosoId } = useLocalSearchParams<{ idosoId: string }>();
  const [nome, setNome] = useState<string | null>(null);
  const [doses, setDoses] = useState<DoseAcompanhada[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const [pessoa, lista] = await Promise.all([buscarNomeDoIdoso(idosoId), listarDosesDeHoje(idosoId)]);
    if (pessoa.ok) setNome(pessoa.valor);
    if (!pessoa.ok) setErro(pessoa.mensagem);
    else if (!lista.ok) setErro(lista.mensagem);
    else setErro(null);
    if (lista.ok) setDoses(lista.valor);
  }, [idosoId]);

  useFocusEffect(
    useCallback(() => {
      carregar();
      const timer = setInterval(carregar, INTERVALO_ATUALIZACAO_MS);
      return () => clearInterval(timer);
    }, [carregar]),
  );

  return (
    <Tela>
      <Texto tipo="titulo">{nome ? `Hoje · ${nome}` : 'Hoje'}</Texto>

      {erro ? (
        <Texto role="alert" cor="erro">
          {erro}
        </Texto>
      ) : null}

      {doses ? <QuadroResumo resumo={resumir(doses.map((d) => d.status))} /> : null}
      {doses?.length === 0 ? <Texto>Nenhum remédio para hoje.</Texto> : null}
      {doses?.map((dose) => <CartaoDose key={dose.id} dose={dose} />)}

      <Botao
        titulo="Ver histórico"
        variante="secundario"
        onPress={() => router.push({ pathname: '/idoso/[idosoId]/historico', params: { idosoId } })}
      />
      <Botao titulo="Voltar" variante="secundario" onPress={voltarAoPainel} />
    </Tela>
  );
}
