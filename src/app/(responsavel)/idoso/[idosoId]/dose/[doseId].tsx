import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { estilosAcompanhamento, voltarAoPainel } from '@/components/acompanhamento';
import { Botao, Tela, Texto } from '@/components/ui';
import { Cores, Espaco } from '@/constants/tema';
import {
  chegouAtrasada,
  COR_STATUS,
  formatarDia,
  formatarHora,
  formatarQuando,
  minutosDeAtraso,
  ROTULO_STATUS_RESPONSAVEL,
} from '@/domain/acompanhamento';
import {
  buscarDose,
  buscarNomeDoIdoso,
  linkDaFoto,
  marcarAlertasDaDoseComoLidos,
  type DoseAcompanhada,
} from '@/lib/acompanhamento';

/**
 * Detalhe de uma dose (RF10): horário previsto, horário da confirmação e a foto.
 * A foto é só um indício: não prova que o remédio foi engolido (seção 11, riscos).
 */
export default function DetalheDaDose() {
  const { idosoId, doseId } = useLocalSearchParams<{ idosoId: string; doseId: string }>();
  const [nome, setNome] = useState<string | null>(null);
  const [dose, setDose] = useState<DoseAcompanhada | null>(null);
  const [foto, setFoto] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [erroFoto, setErroFoto] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let ativo = true;
      (async () => {
        const [pessoa, resultado] = await Promise.all([buscarNomeDoIdoso(idosoId), buscarDose(doseId)]);
        if (!ativo) return;
        if (pessoa.ok) setNome(pessoa.valor);
        if (!resultado.ok) {
          setErro(resultado.mensagem);
          return;
        }
        setErro(null);
        setDose(resultado.valor);
        // Quem abriu o detalhe já viu o aviso desta dose.
        marcarAlertasDaDoseComoLidos(doseId);

        const caminho = resultado.valor.confirmacao?.fotoPath;
        if (caminho) {
          const link = await linkDaFoto(caminho);
          if (!ativo) return;
          setFoto(link.ok ? link.valor : null);
          setErroFoto(link.ok ? null : link.mensagem);
        }
      })();
      return () => {
        ativo = false;
      };
    }, [idosoId, doseId]),
  );

  const confirmacao = dose?.confirmacao;
  const atraso = dose && confirmacao ? minutosDeAtraso(dose.previstoPara, confirmacao.confirmadoEm) : 0;

  return (
    <Tela>
      <Texto tipo="titulo">{dose ? dose.remedio : 'Remédio'}</Texto>
      {nome ? <Texto cor="textoSecundario">{nome}</Texto> : null}

      {erro ? (
        <Texto role="alert" cor="erro">
          {erro}
        </Texto>
      ) : null}
      {!dose && !erro ? <ActivityIndicator color={Cores.primaria} /> : null}

      {dose ? (
        <View style={estilosAcompanhamento.cartao}>
          {dose.dosagem ? <Linha rotulo="Dose" valor={dose.dosagem} /> : null}
          <Linha
            rotulo="Horário previsto"
            valor={`${formatarDia(dose.previstoPara)}, ${formatarHora(dose.previstoPara)}`}
          />
          <View accessible accessibilityLabel={`Situação: ${ROTULO_STATUS_RESPONSAVEL[dose.status]}`}>
            <Texto tipo="pequeno" cor="textoSecundario">
              Situação
            </Texto>
            <Texto negrito cor={COR_STATUS[dose.status]}>
              {ROTULO_STATUS_RESPONSAVEL[dose.status]}
            </Texto>
          </View>
          {confirmacao ? (
            <>
              <Linha
                rotulo="Confirmado"
                valor={`${formatarQuando(confirmacao.confirmadoEm)}${atraso >= 5 ? ` (${atraso} min depois do horário)` : ''}`}
              />
              {chegouAtrasada(confirmacao.confirmadoEm, confirmacao.recebidoEm) ? (
                <Texto cor="textoSecundario">
                  O celular estava sem internet. A confirmação chegou {formatarQuando(confirmacao.recebidoEm)}.
                </Texto>
              ) : null}
            </>
          ) : (
            <Texto>Ainda não houve confirmação.</Texto>
          )}
        </View>
      ) : null}

      {confirmacao ? (
        <View style={{ gap: Espaco.dois }}>
          <Texto tipo="destaque" negrito>
            Foto da confirmação
          </Texto>
          {confirmacao.fotoPath ? (
            foto ? (
              <Image
                source={{ uri: foto }}
                style={estilos.foto}
                contentFit="contain"
                accessibilityLabel={`Foto que ${nome ?? 'a pessoa'} tirou ao confirmar ${dose?.remedio ?? 'o remédio'}`}
              />
            ) : erroFoto ? (
              <Texto cor="erro">{erroFoto}</Texto>
            ) : (
              <ActivityIndicator color={Cores.primaria} />
            )
          ) : (
            <Texto>Confirmado sem foto.</Texto>
          )}
          <View style={estilos.aviso} accessible accessibilityRole="text">
            <Texto tipo="pequeno">
              A foto ajuda a acompanhar, mas não garante que o remédio foi tomado. Se tiver dúvida, converse com{' '}
              {nome ?? 'a pessoa'}.
            </Texto>
          </View>
        </View>
      ) : null}

      <Botao titulo="Voltar" variante="secundario" onPress={voltarAoPainel} />
    </Tela>
  );
}

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <View accessible accessibilityLabel={`${rotulo}: ${valor}`}>
      <Texto tipo="pequeno" cor="textoSecundario">
        {rotulo}
      </Texto>
      <Texto negrito>{valor}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  foto: {
    width: '100%',
    aspectRatio: 3 / 4,
    borderRadius: 16,
    backgroundColor: Cores.fundoElemento,
  },
  aviso: {
    borderLeftWidth: 4,
    borderLeftColor: Cores.alerta,
    paddingLeft: Espaco.tres,
    paddingVertical: Espaco.dois,
    backgroundColor: Cores.fundoElemento,
  },
});
