// Foto da confirmação guardada no celular até chegar ao servidor (RNF04).
// A câmera entrega um arquivo temporário; copiamos para a pasta de documentos,
// que o sistema não apaga. Na web, o Metro usa foto-da-dose.web.ts.

import { Directory, File, Paths } from 'expo-file-system';

function pasta() {
  const dir = new Directory(Paths.document, 'confirmacoes');
  dir.create({ intermediates: true, idempotent: true });
  return dir;
}

/** Copia a foto tirada para um lugar permanente e devolve o novo endereço. */
export async function guardarFotoDaDose(doseId: string, uriTemporaria: string): Promise<string> {
  const destino = new File(pasta(), `${doseId}.jpg`);
  await new File(uriTemporaria).copy(destino, { overwrite: true });
  return destino.uri;
}

export async function lerFotoDaDose(uri: string): Promise<ArrayBuffer> {
  return new File(uri).arrayBuffer();
}

export function apagarFotoDaDose(uri: string) {
  try {
    const arquivo = new File(uri);
    if (arquivo.exists) arquivo.delete();
  } catch {
    // Já foi apagada: nada a fazer.
  }
}
