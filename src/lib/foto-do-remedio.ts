// Foto do remédio para a tela "Lembrete": baixada uma vez por sessão do app e
// guardada no celular, para aparecer também sem internet (RNF03).
// Na web, o Metro usa foto-do-remedio.web.ts (só o link assinado).

import { Directory, File, Paths } from 'expo-file-system';

import { supabase } from '@/lib/supabase';

const atualizadas = new Set<string>();

function arquivoLocal(caminho: string) {
  const dir = new Directory(Paths.cache, 'remedios');
  dir.create({ intermediates: true, idempotent: true });
  // O caminho no bucket vira um nome de arquivo único.
  return new File(dir, caminho.replace(/[^a-zA-Z0-9.]/g, '_'));
}

/** Endereço para mostrar a foto, ou null se não há foto nem cópia no aparelho. */
export async function enderecoDaFotoDoRemedio(caminho: string | null): Promise<string | null> {
  if (!caminho) return null;
  const local = arquivoLocal(caminho);
  if (local.exists && atualizadas.has(caminho)) return local.uri;

  const { data } = await supabase.storage.from('fotos').createSignedUrl(caminho, 60 * 60);
  if (data?.signedUrl) {
    try {
      await File.downloadFileAsync(data.signedUrl, local, { idempotent: true });
      atualizadas.add(caminho);
      return local.uri;
    } catch (erro) {
      if (__DEV__) console.warn('[foto do remédio] baixar', erro);
      return local.exists ? local.uri : data.signedUrl;
    }
  }
  // Sem internet: a cópia de antes, se houver.
  return local.exists ? local.uri : null;
}
