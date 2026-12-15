import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { CartaoDose, estilosAcompanhamento, voltarAoPainel } from '@/components/acompanhamento';
import { Botao, Tela, Texto } from '@/components/ui';
import { descreverResumo, formatarDia, resumir } from '@/domain/acompanhamento';
import {
  buscarNomeDoIdoso,
  DIAS_DE_HISTORICO,
  listarHistorico,
  type DiaDoHistorico,
} from '@/lib/acompanhamento';

/**
 * RF10: histórico dos últimos 30 dias, um cartão por dia com o resumo. Tocar
 * em "Ver o dia" abre as doses daquele dia, cada uma com horário e foto.
 */
export default function Historico() {
  const { idosoId } = useLocalSearchParams<{ idosoId: string }>();
  const [nome, setNome] = useState<string | null>(null);
  const [dias, setDias] = useState<DiaDoHistorico[] | null>(null);
  const [aberto, setAberto] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let ativo = true;
      Promise.all([buscarNomeDoIdoso(idosoId), listarHistorico(idosoId)]).then(([pessoa, historico]) => {
        if (!ativo) return;
        if (pessoa.ok) setNome(pessoa.valor);
        if (!pessoa.ok) setErro(pessoa.mensagem);
        else if (!historico.ok) setErro(historico.mensagem);
        else setErro(null);
        if (historico.ok) {
          setDias(historico.valor);
          // O dia mais recente já vem aberto.
          setAberto((atual) => atual ?? historico.valor[0]?.chave ?? null);
        }
      });
      return () => {
        ativo = false;
      };
    }, [idosoId]),
  );

  return (
    <Tela>
      <Texto tipo="titulo">{nome ? `Histórico · ${nome}` : 'Histórico'}</Texto>
      <Texto cor="textoSecundario">Últimos {DIAS_DE_HISTORICO} dias, até agora.</Texto>

      {erro ? (
        <Texto role="alert" cor="erro">
          {erro}
        </Texto>
      ) : null}
      {dias?.length === 0 ? <Texto>Nenhum remédio registrado nestes dias.</Texto> : null}

      {dias?.map((dia) => {
        const titulo = formatarDia(dia.data);
        const resumo = descreverResumo(resumir(dia.doses.map((d) => d.status)));
        const estaAberto = aberto === dia.chave;
        return (
          <View key={dia.chave} style={estilosAcompanhamento.cartao}>
            <View accessible accessibilityLabel={`${titulo}: ${resumo}`}>
              <Texto tipo="destaque" negrito>
                {titulo.charAt(0).toUpperCase() + titulo.slice(1)}
              </Texto>
              <Texto>{resumo}</Texto>
            </View>
            <Botao
              titulo={estaAberto ? 'Fechar o dia' : 'Ver o dia'}
              variante="secundario"
              onPress={() => setAberto(estaAberto ? '' : dia.chave)}
            />
            {estaAberto ? dia.doses.map((dose) => <CartaoDose key={dose.id} dose={dose} />) : null}
          </View>
        );
      })}

      <Botao titulo="Voltar" variante="secundario" onPress={voltarAoPainel} />
    </Tela>
  );
}
