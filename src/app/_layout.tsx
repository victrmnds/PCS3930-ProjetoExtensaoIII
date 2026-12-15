import { router, SplashScreen, Stack, useRootNavigationState, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { SessaoProvider, useSessao } from '@/lib/sessao';

SplashScreen.preventAutoHideAsync();

function ControleSplash() {
  const { carregando } = useSessao();
  if (!carregando) {
    SplashScreen.hide();
  }
  return null;
}

type Area = '(entrada)' | 'sem-perfil' | '(idoso)' | '(responsavel)';

const INICIO_DA_AREA = {
  '(entrada)': '/entrar',
  'sem-perfil': '/sem-perfil',
  '(idoso)': '/hoje',
  '(responsavel)': '/painel',
} as const satisfies Record<Area, string>;

/**
 * Leva a pessoa para a área certa sempre que o login muda (entrar, sair,
 * perfil carregado) e na abertura do app. Só um <Redirect> no index não basta:
 * quando as rotas protegidas mudam junto com o login, o redirecionamento é
 * ignorado e a tela fica branca.
 */
function useLevarParaAArea(area: Area | null) {
  const segmentos = useSegments();
  const navegacaoPronta = !!useRootNavigationState()?.key;
  const areaAtual = segmentos[0];

  useEffect(() => {
    if (!area || !navegacaoPronta) return;
    // Telas comuns aos dois perfis (fora das áreas) não contam como área errada.
    const telaComum = areaAtual === 'configuracoes' && (area === '(idoso)' || area === '(responsavel)');
    if (areaAtual !== area && !telaComum) {
      router.replace(INICIO_DA_AREA[area]);
    }
  }, [area, areaAtual, navegacaoPronta]);
}

/**
 * Cada perfil tem a sua área; as rotas protegidas garantem que ninguém abre a
 * área do outro perfil, nem por link.
 */
function Navegacao() {
  const { carregando, sessao, usuario } = useSessao();
  const perfil = sessao ? usuario?.perfil : undefined;

  const area: Area | null = carregando
    ? null
    : !sessao
      ? '(entrada)'
      : perfil === 'idoso'
        ? '(idoso)'
        : perfil === 'responsavel'
          ? '(responsavel)'
          : 'sem-perfil';
  useLevarParaAArea(area);

  // Enquanto a sessão carrega, todas as áreas pareceriam proibidas, e quem
  // recarregasse uma tela interna (ou abrisse um link) cairia no início.
  // A tela de abertura continua visível até aqui.
  if (carregando) return null;

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Protected guard={!sessao}>
        <Stack.Screen name="(entrada)" />
      </Stack.Protected>
      <Stack.Protected guard={!!sessao && !perfil}>
        <Stack.Screen name="sem-perfil" />
      </Stack.Protected>
      <Stack.Protected guard={perfil === 'idoso'}>
        <Stack.Screen name="(idoso)" />
      </Stack.Protected>
      <Stack.Protected guard={perfil === 'responsavel'}>
        <Stack.Screen name="(responsavel)" />
      </Stack.Protected>
      <Stack.Protected guard={!!perfil}>
        <Stack.Screen name="configuracoes" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SessaoProvider>
      <StatusBar style="dark" />
      <ControleSplash />
      <Navegacao />
    </SessaoProvider>
  );
}
