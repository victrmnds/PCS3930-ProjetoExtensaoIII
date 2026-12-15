// Versão web: sem cópia local, só o link assinado (o bucket não é público).

import { supabase } from '@/lib/supabase';

export async function enderecoDaFotoDoRemedio(caminho: string | null): Promise<string | null> {
  if (!caminho) return null;
  const { data } = await supabase.storage.from('fotos').createSignedUrl(caminho, 60 * 60);
  return data?.signedUrl ?? null;
}
