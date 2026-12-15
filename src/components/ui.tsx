// Componentes básicos acessíveis. Use estes em vez de Text/Pressable/TextInput
// soltos, para manter fontes grandes, contraste e alvos de toque (RNF01).

import type { PropsWithChildren, ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type TextProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  AlturaToque,
  Cores,
  EscalaFonte,
  Espaco,
  FamiliaFonte,
  Fonte,
  LarguraMaxima,
  type TamanhoFonte,
} from '@/constants/tema';
import { useSessao } from '@/lib/sessao';

function useEscala() {
  const { usuario } = useSessao();
  // A coluna é text com check no banco; o tipo gerado é string.
  const tamanho = usuario?.tamanho_fonte;
  return tamanho && tamanho in EscalaFonte ? EscalaFonte[tamanho as TamanhoFonte] : EscalaFonte.grande;
}

type TextoProps = TextProps & {
  tipo?: keyof typeof Fonte;
  cor?: keyof typeof Cores;
  negrito?: boolean;
};

export function Texto({ tipo = 'corpo', cor = 'texto', negrito, style, ...rest }: TextoProps) {
  const escala = useEscala();
  const tamanho = Fonte[tipo] * escala;
  return (
    <Text
      role={tipo === 'titulo' ? 'heading' : undefined}
      style={[
        {
          color: Cores[cor],
          fontSize: tamanho,
          lineHeight: Math.round(tamanho * 1.35),
          fontWeight: negrito || tipo === 'titulo' ? '700' : '400',
          fontFamily: FamiliaFonte,
        },
        style,
      ]}
      {...rest}
    />
  );
}

type BotaoProps = {
  titulo: string;
  onPress: () => void;
  variante?: 'primario' | 'secundario';
  carregando?: boolean;
  desabilitado?: boolean;
  icone?: ReactNode;
};

/** No máximo um botão primário por tela para o idoso (RNF01). */
export function Botao({ titulo, onPress, variante = 'primario', carregando, desabilitado, icone }: BotaoProps) {
  const primario = variante === 'primario';
  const inativo = desabilitado || carregando;
  return (
    <Pressable
      role="button"
      accessibilityLabel={titulo}
      accessibilityState={{ disabled: inativo, busy: carregando }}
      disabled={inativo}
      onPress={onPress}
      style={({ pressed }) => [
        estilos.botao,
        primario ? estilos.botaoPrimario : estilos.botaoSecundario,
        (pressed || inativo) && { opacity: 0.6 },
      ]}>
      {carregando ? (
        <ActivityIndicator color={primario ? Cores.sobrePrimaria : Cores.primaria} />
      ) : (
        <View style={estilos.conteudoBotao}>
          {icone}
          <Texto tipo="destaque" negrito cor={primario ? 'sobrePrimaria' : 'primaria'}>
            {titulo}
          </Texto>
        </View>
      )}
    </Pressable>
  );
}

type CampoProps = TextInputProps & { rotulo: string; erro?: string | null };

export function Campo({ rotulo, erro, style, ...rest }: CampoProps) {
  const escala = useEscala();
  return (
    <View style={{ gap: Espaco.dois }}>
      <Texto negrito>{rotulo}</Texto>
      <TextInput
        accessibilityLabel={rotulo}
        placeholderTextColor={Cores.textoSecundario}
        style={[
          estilos.campo,
          { fontSize: Fonte.corpo * escala, fontFamily: FamiliaFonte },
          erro ? { borderColor: Cores.erro } : null,
          style,
        ]}
        {...rest}
      />
      {erro ? (
        <Texto tipo="pequeno" cor="erro" role="alert">
          {erro}
        </Texto>
      ) : null}
    </View>
  );
}

/** Moldura de tela: área segura, rolagem e largura máxima (para a versão web). */
export function Tela({ children, centralizar }: PropsWithChildren<{ centralizar?: boolean }>) {
  return (
    <SafeAreaView style={estilos.tela}>
      <ScrollView
        contentContainerStyle={[estilos.conteudo, centralizar && { flexGrow: 1, justifyContent: 'center' }]}
        keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  tela: {
    flex: 1,
    backgroundColor: Cores.fundo,
  },
  conteudo: {
    width: '100%',
    maxWidth: LarguraMaxima,
    alignSelf: 'center',
    padding: Espaco.quatro,
    gap: Espaco.quatro,
  },
  botao: {
    minHeight: AlturaToque,
    borderRadius: 16,
    paddingHorizontal: Espaco.quatro,
    paddingVertical: Espaco.tres,
    alignItems: 'center',
    justifyContent: 'center',
  },
  botaoPrimario: {
    backgroundColor: Cores.primaria,
  },
  botaoSecundario: {
    backgroundColor: Cores.fundo,
    borderWidth: 3,
    borderColor: Cores.primaria,
  },
  conteudoBotao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Espaco.dois,
  },
  campo: {
    minHeight: AlturaToque,
    borderWidth: 2,
    borderColor: Cores.borda,
    borderRadius: 12,
    paddingHorizontal: Espaco.tres,
    color: Cores.texto,
    backgroundColor: Cores.fundo,
  },
});
