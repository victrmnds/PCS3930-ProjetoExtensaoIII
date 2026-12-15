// Controles de escolha acessíveis usados no cadastro de remédios: opção
// marcável, ajuste com − e +, e cartão tocável. Seguem as mesmas regras de
// src/components/ui.tsx (alvo de toque de 64 dp, contraste, fonte do usuário).
// Candidatos a ir para ui.tsx depois que o grupo combinar.

import type { PropsWithChildren } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Texto } from '@/components/ui';
import { AlturaToque, Cores, Espaco } from '@/constants/tema';

type OpcaoProps = {
  titulo: string;
  /** Texto para o leitor de tela, quando o título é abreviado ("Seg" → "Segunda"). */
  rotulo?: string;
  selecionada: boolean;
  onPress: () => void;
  /** radio: uma entre várias. checkbox: pode marcar várias. */
  tipo?: 'radio' | 'checkbox';
};

/** Botão que fica marcado (fundo azul) quando escolhido. */
export function Opcao({ titulo, rotulo, selecionada, onPress, tipo = 'radio' }: OpcaoProps) {
  return (
    <Pressable
      role={tipo}
      accessibilityLabel={rotulo ?? titulo}
      accessibilityState={{ checked: selecionada }}
      onPress={onPress}
      style={({ pressed }) => [
        estilos.opcao,
        selecionada ? estilos.opcaoMarcada : estilos.opcaoDesmarcada,
        pressed && { opacity: 0.6 },
      ]}>
      <Texto negrito cor={selecionada ? 'sobrePrimaria' : 'primaria'}>
        {selecionada && tipo === 'checkbox' ? `✓ ${titulo}` : titulo}
      </Texto>
    </Pressable>
  );
}

/** Opções lado a lado, quebrando linha quando não cabem. */
export function GrupoOpcoes({ rotulo, children }: PropsWithChildren<{ rotulo: string }>) {
  return (
    <View role="radiogroup" accessibilityLabel={rotulo} style={estilos.grupo}>
      {children}
    </View>
  );
}

type AjusteProps = {
  /** O valor grande no meio: "08:00", "8 horas". */
  valor: string;
  /** Como o leitor de tela fala o valor. */
  valorFalado?: string;
  menos: { titulo: string; rotulo: string; onPress: () => void; desabilitado?: boolean };
  mais: { titulo: string; rotulo: string; onPress: () => void; desabilitado?: boolean };
};

/** Valor com botões − e + grandes dos dois lados (em vez de rodinhas pequenas). */
export function Ajuste({ valor, valorFalado, menos, mais }: AjusteProps) {
  return (
    <View style={estilos.ajuste}>
      <BotaoAjuste {...menos} />
      <View style={estilos.valorAjuste} accessible accessibilityLabel={valorFalado ?? valor} accessibilityLiveRegion="polite">
        <Texto tipo="titulo" style={{ textAlign: 'center' }}>
          {valor}
        </Texto>
      </View>
      <BotaoAjuste {...mais} />
    </View>
  );
}

function BotaoAjuste({ titulo, rotulo, onPress, desabilitado }: AjusteProps['menos']) {
  return (
    <Pressable
      role="button"
      accessibilityLabel={rotulo}
      accessibilityState={{ disabled: desabilitado }}
      disabled={desabilitado}
      onPress={onPress}
      style={({ pressed }) => [estilos.botaoAjuste, (pressed || desabilitado) && { opacity: 0.4 }]}>
      <Texto tipo="destaque" negrito cor="primaria" style={{ textAlign: 'center' }}>
        {titulo}
      </Texto>
    </Pressable>
  );
}

type CartaoTocavelProps = PropsWithChildren<{
  /** Resumo do cartão para o leitor de tela. */
  rotulo: string;
  /** O que acontece ao tocar, dito depois do rótulo. */
  dica?: string;
  onPress: () => void;
  apagado?: boolean;
}>;

/** Cartão informativo que abre outra tela ao ser tocado. */
export function CartaoTocavel({ rotulo, dica, onPress, apagado, children }: CartaoTocavelProps) {
  return (
    <Pressable
      role="button"
      accessibilityLabel={rotulo}
      accessibilityHint={dica}
      onPress={onPress}
      style={({ pressed }) => [
        estilos.cartao,
        apagado && { backgroundColor: Cores.fundoElemento, borderStyle: 'dashed' },
        pressed && { opacity: 0.6 },
      ]}>
      {children}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  opcao: {
    minHeight: AlturaToque,
    minWidth: AlturaToque,
    borderRadius: 16,
    borderWidth: 3,
    borderColor: Cores.primaria,
    paddingHorizontal: Espaco.tres,
    alignItems: 'center',
    justifyContent: 'center',
    flexGrow: 1,
  },
  opcaoMarcada: {
    backgroundColor: Cores.primaria,
  },
  opcaoDesmarcada: {
    backgroundColor: Cores.fundo,
  },
  grupo: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Espaco.dois,
  },
  ajuste: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Espaco.dois,
  },
  valorAjuste: {
    flex: 1,
    alignItems: 'center',
  },
  botaoAjuste: {
    minHeight: AlturaToque,
    minWidth: 96,
    borderRadius: 16,
    borderWidth: 3,
    borderColor: Cores.primaria,
    backgroundColor: Cores.fundo,
    paddingHorizontal: Espaco.dois,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartao: {
    borderWidth: 2,
    borderColor: Cores.borda,
    borderRadius: 16,
    padding: Espaco.tres,
    gap: Espaco.dois,
    backgroundColor: Cores.fundo,
  },
});
