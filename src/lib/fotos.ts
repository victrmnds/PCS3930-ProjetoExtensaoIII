// Fotos no bucket privado "fotos" (supabase/migrations/*_fotos.sql): escolher
// pela câmera ou galeria, reduzir antes de enviar e mostrar com link assinado.
// Funciona no celular e na web.

import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { supabase } from '@/lib/supabase';

type Resultado<T> = { ok: true; valor: T } | { ok: false; mensagem: string };

export type FotoEscolhida = {
  uri: string;
  largura: number;
  altura: number;
};

/** Lado maior da foto enviada: nítida o bastante para ler a caixa, leve para enviar. */
const LADO_MAXIMO = 1280;
const QUALIDADE_JPEG = 0.7;
/** O link assinado vale 1 hora; a tela busca outro ao abrir de novo. */
const VALIDADE_LINK_S = 60 * 60;

/**
 * Abre a câmera ou a galeria. Devolve null se a pessoa desistir.
 * Na web, "camera" também abre o seletor de arquivos (o navegador decide).
 */
export async function escolherFoto(origem: 'camera' | 'galeria'): Promise<Resultado<FotoEscolhida | null>> {
  try {
    if (origem === 'camera') {
      const permissao = await ImagePicker.requestCameraPermissionsAsync();
      if (!permissao.granted) {
        return {
          ok: false,
          mensagem: 'O Tomei precisa da câmera para tirar a foto. Libere a câmera nos ajustes do celular.',
        };
      }
    }
    const opcoes: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
    const resultado =
      origem === 'camera'
        ? await ImagePicker.launchCameraAsync(opcoes)
        : await ImagePicker.launchImageLibraryAsync(opcoes);
    if (resultado.canceled || !resultado.assets[0]) return { ok: true, valor: null };
    const { uri, width, height } = resultado.assets[0];
    return { ok: true, valor: { uri, largura: width, altura: height } };
  } catch (erro) {
    if (__DEV__) console.warn('[fotos] escolher', erro);
    return { ok: false, mensagem: 'Não deu para abrir as fotos. Tente de novo.' };
  }
}

function base64ParaBytes(base64: string) {
  const binario = atob(base64);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return bytes;
}

/** JPEG com o lado maior em até 1280 px. */
async function reduzir(foto: FotoEscolhida) {
  const contexto = ImageManipulator.manipulate(foto.uri);
  const maior = Math.max(foto.largura, foto.altura);
  if (maior > LADO_MAXIMO) {
    contexto.resize(foto.largura >= foto.altura ? { width: LADO_MAXIMO } : { height: LADO_MAXIMO });
  }
  const imagem = await contexto.renderAsync();
  const salva = await imagem.saveAsync({ format: SaveFormat.JPEG, compress: QUALIDADE_JPEG, base64: true });
  if (!salva.base64) throw new Error('Foto sem conteúdo');
  return base64ParaBytes(salva.base64);
}

/** Reduz e envia a foto, substituindo a anterior no mesmo caminho. */
export async function enviarFoto(caminho: string, foto: FotoEscolhida): Promise<Resultado<null>> {
  let bytes: Uint8Array;
  try {
    bytes = await reduzir(foto);
  } catch (erro) {
    if (__DEV__) console.warn('[fotos] reduzir', erro);
    return { ok: false, mensagem: 'Não deu para usar esta foto. Tente tirar outra.' };
  }
  const { error } = await supabase.storage
    .from('fotos')
    .upload(caminho, bytes, { contentType: 'image/jpeg', upsert: true });
  if (error) {
    if (__DEV__) console.warn('[fotos] enviar', error);
    return { ok: false, mensagem: 'Não deu para enviar a foto. Confira a internet e tente de novo.' };
  }
  return { ok: true, valor: null };
}

/** Link temporário para mostrar uma foto do bucket privado. */
export async function linkDaFoto(caminho: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from('fotos').createSignedUrl(caminho, VALIDADE_LINK_S);
  if (error) return null;
  return data.signedUrl;
}

/** Vários links de uma vez (para listas). Caminho → link; os que falharem ficam de fora. */
export async function linksDasFotos(caminhos: string[]): Promise<Record<string, string>> {
  if (caminhos.length === 0) return {};
  const { data, error } = await supabase.storage.from('fotos').createSignedUrls(caminhos, VALIDADE_LINK_S);
  if (error) return {};
  const links: Record<string, string> = {};
  for (const item of data) {
    if (item.path && item.signedUrl && !item.error) links[item.path] = item.signedUrl;
  }
  return links;
}
