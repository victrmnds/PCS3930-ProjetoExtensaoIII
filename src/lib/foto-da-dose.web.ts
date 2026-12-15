// Versão web: o expo-file-system não existe no navegador. A foto escolhida
// fica no endereço que o seletor devolveu (blob: ou data:) enquanto a aba está aberta.

export async function guardarFotoDaDose(_doseId: string, uriTemporaria: string): Promise<string> {
  return uriTemporaria;
}

export async function lerFotoDaDose(uri: string): Promise<ArrayBuffer> {
  const resposta = await fetch(uri);
  return resposta.arrayBuffer();
}

export function apagarFotoDaDose(uri: string) {
  if (uri.startsWith('blob:')) URL.revokeObjectURL(uri);
}
