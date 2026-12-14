// Tema acessível (RNF01): fontes grandes, alto contraste e alvos de toque amplos.
// Só tema claro por enquanto: é o que tem melhor leitura para o público-alvo.

import { Platform } from 'react-native';

export const Cores = {
  texto: '#111418',
  textoSecundario: '#3D4550',
  fundo: '#FFFFFF',
  fundoElemento: '#F1F3F5',
  borda: '#5C6670',
  // Azul primário com contraste 7:1 sobre branco (WCAG AAA)
  primaria: '#0B4F9C',
  sobrePrimaria: '#FFFFFF',
  sucesso: '#0F6B2E',
  alerta: '#8A4B00',
  erro: '#A3121A',
} as const;

/** Escala de fonte por preferência do usuário (usuarios.tamanho_fonte). */
export const EscalaFonte = {
  normal: 1,
  grande: 1.2,
  muito_grande: 1.45,
} as const;

export type TamanhoFonte = keyof typeof EscalaFonte;

/** Tamanhos-base em pontos, já pensados para leitura sem óculos. */
export const Fonte = {
  corpo: 20,
  destaque: 24,
  titulo: 32,
  pequeno: 17,
} as const;

export const Espaco = {
  um: 4,
  dois: 8,
  tres: 16,
  quatro: 24,
  cinco: 32,
  seis: 48,
} as const;

/** Altura mínima de qualquer botão ou campo (acima dos 48 dp do Android). */
export const AlturaToque = 64;

export const LarguraMaxima = 640;

export const FamiliaFonte = Platform.select({
  web: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
  default: undefined,
});
