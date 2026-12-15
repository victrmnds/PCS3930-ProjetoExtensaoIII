import { router, type Href } from 'expo-router';

/** Volta para a tela anterior; se a tela foi aberta direto (link, recarga na web), vai para `destino`. */
export function voltarOu(destino: Href) {
  if (router.canGoBack()) router.back();
  else router.replace(destino);
}
