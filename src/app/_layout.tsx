import { SplashScreen, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { SessaoProvider, useSessao } from '@/lib/sessao';

SplashScreen.preventAutoHideAsync();

function ControleSplash() {
  const { carregando } = useSessao();
  if (!carregando) {
    SplashScreen.hide();
  }
  return null;
}

/**
 * Cada perfil tem a sua área; as rotas protegidas garantem que ninguém abre a
 * área do outro perfil, nem por link. O index decide para onde mandar.
 */
function Navegacao() {
  const { carregando, sessao, usuario } = useSessao();
  const perfil = sessao ? usuario?.perfil : undefined;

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
