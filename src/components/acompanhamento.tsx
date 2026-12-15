// Peças das telas do responsável: resumo do dia e cartão de dose (RF09, RF10).

import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Botao, Texto } from '@/components/ui';
import { Cores, Espaco } from '@/constants/tema';
import {
  COR_STATUS,
  descreverResumo,
  formatarHora,
  formatarQuando,
  ROTULO_STATUS_RESPONSAVEL,
  type ResumoDoDia,
} from '@/domain/acompanhamento';
import type { DoseAcompanhada } from '@/lib/acompanhamento';

/** Quatro números do dia, com cor e texto (a cor nunca é a única pista). */
export function QuadroResumo({ resumo }: { resumo: ResumoDoDia }) {
  const itens = [
    { rotulo: 'Tomados', valor: resumo.tomadas, cor: 'sucesso' as const },
    { rotulo: 'Atrasados', valor: resumo.atrasadas, cor: 'alerta' as const },
    { rotulo: 'Não tomados', valor: resumo.perdidas, cor: 'erro' as const },
    { rotulo: 'A tomar', valor: resumo.aTomar, cor: 'texto' as const },
  ];
  return (
    <View style={estilos.quadro} accessible accessibilityLabel={`Hoje: ${descreverResumo(resumo)}`}>
      {itens.map((item) => (
        <View key={item.rotulo} style={estilos.itemQuadro}>
          <Texto tipo="titulo" cor={item.valor ? item.cor : 'textoSecundario'}>
            {item.valor}
          </Texto>
          <Texto tipo="pequeno" cor="textoSecundario">
            {item.rotulo}
          </Texto>
        </View>
      ))}
    </View>
  );
}

/** Uma dose: horário, remédio, situação e, se houve, quando foi confirmada. */
export function CartaoDose({ dose }: { dose: DoseAcompanhada }) {
  const hora = formatarHora(dose.previstoPara);
  const situacao = ROTULO_STATUS_RESPONSAVEL[dose.status];
  const confirmacao = dose.confirmacao ? `Confirmado ${formatarQuando(dose.confirmacao.confirmadoEm)}` : null;

  return (
    <View style={estilos.cartao}>
      <View accessible accessibilityLabel={[hora, dose.remedio, dose.dosagem, situacao, confirmacao].filter(Boolean).join(', ')}>
        <Texto tipo="destaque" negrito>
          {hora} · {dose.remedio}
        </Texto>
        {dose.dosagem ? <Texto cor="textoSecundario">{dose.dosagem}</Texto> : null}
        <Texto negrito cor={COR_STATUS[dose.status]}>
          {situacao}
        </Texto>
        {confirmacao ? <Texto>{confirmacao}</Texto> : null}
      </View>
      <Botao
        titulo={dose.confirmacao?.fotoPath ? 'Ver foto e horários' : 'Ver detalhes'}
        variante="secundario"
        onPress={() =>
          router.push({
            pathname: '/idoso/[idosoId]/dose/[doseId]',
            params: { idosoId: dose.idosoId, doseId: dose.id },
          })
        }
      />
    </View>
  );
}

/** Volta para a tela anterior, ou para o painel se a tela foi aberta por link. */
export function voltarAoPainel() {
  if (router.canGoBack()) router.back();
  else router.replace('/painel');
}

export const estilosAcompanhamento = StyleSheet.create({
  cartao: {
    borderWidth: 2,
    borderColor: Cores.borda,
    borderRadius: 16,
    padding: Espaco.tres,
    gap: Espaco.tres,
  },
});

const estilos = StyleSheet.create({
  cartao: estilosAcompanhamento.cartao,
  quadro: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Espaco.dois,
  },
  itemQuadro: {
    flexGrow: 1,
    flexBasis: 120,
    alignItems: 'center',
    paddingVertical: Espaco.dois,
    borderRadius: 12,
    backgroundColor: Cores.fundoElemento,
  },
});
