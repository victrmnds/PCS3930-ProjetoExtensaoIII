// Cartão de uma dose na tela "Hoje" (RF09). Quando recebe onPress, vira um
// alvo de toque grande que abre o Lembrete daquela dose.

import { Pressable, StyleSheet, View } from 'react-native';

import { Texto } from '@/components/ui';
import { AlturaToque, Cores, Espaco } from '@/constants/tema';
import { ROTULO_STATUS, type StatusDose } from '@/domain/doses';

export const COR_STATUS: Record<StatusDose, 'texto' | 'sucesso' | 'alerta' | 'erro'> = {
  pendente: 'texto',
  atrasada: 'alerta',
  tomada: 'sucesso',
  tomada_com_atraso: 'sucesso',
  perdida: 'erro',
};

export const formatarHora = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

type Props = {
  hora: Date;
  nome: string;
  dosagem: string;
  status: StatusDose;
  /** Se presente, o cartão abre o Lembrete da dose. */
  onPress?: () => void;
};

export function CartaoDose({ hora, nome, dosagem, status, onPress }: Props) {
  const resumo = `${formatarHora(hora)}, ${nome}${dosagem ? `, ${dosagem}` : ''}, ${ROTULO_STATUS[status]}`;
  const conteudo = (
    <>
      <View style={estilos.linha}>
        <Texto tipo="destaque" negrito>
          {formatarHora(hora)}
        </Texto>
        <Texto negrito cor={COR_STATUS[status]}>
          {ROTULO_STATUS[status]}
        </Texto>
      </View>
      <Texto tipo="destaque">{nome}</Texto>
      {dosagem ? <Texto cor="textoSecundario">{dosagem}</Texto> : null}
    </>
  );

  if (!onPress) {
    return (
      <View style={estilos.cartao} accessible accessibilityLabel={resumo}>
        {conteudo}
      </View>
    );
  }
  return (
    <Pressable
      role="button"
      accessibilityLabel={resumo}
      accessibilityHint="Abre o remédio para marcar como tomado"
      onPress={onPress}
      style={({ pressed }) => [estilos.cartao, estilos.tocavel, pressed && { opacity: 0.6 }]}>
      {conteudo}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  cartao: {
    borderWidth: 2,
    borderColor: Cores.borda,
    borderRadius: 16,
    padding: Espaco.tres,
    gap: Espaco.um,
    minHeight: AlturaToque,
  },
  tocavel: {
    borderColor: Cores.primaria,
    borderWidth: 3,
  },
  linha: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Espaco.dois,
  },
});
