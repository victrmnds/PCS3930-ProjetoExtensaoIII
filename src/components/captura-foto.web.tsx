// Versão web da captura: o navegador abre a câmera (no celular) ou o seletor de
// arquivos (no computador) pelo expo-image-picker.

import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';

import { Botao, Texto } from '@/components/ui';

type Props = {
  ativa: boolean;
  aoTirar: (uri: string) => void;
};

export function CapturaFoto({ aoTirar }: Props) {
  const [erro, setErro] = useState<string | null>(null);

  async function escolher() {
    setErro(null);
    try {
      // Precisa ser chamado direto do toque, senão o navegador bloqueia.
      const resultado = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.6 });
      if (!resultado.canceled && resultado.assets[0]) aoTirar(resultado.assets[0].uri);
    } catch (e) {
      if (__DEV__) console.warn('[câmera web]', e);
      setErro('Não deu para abrir a câmera. Tente de novo.');
    }
  }

  return (
    <>
      <Texto>Tire uma foto do remédio. No computador, escolha uma foto já tirada.</Texto>
      {erro ? (
        <Texto cor="erro" role="alert">
          {erro}
        </Texto>
      ) : null}
      <Botao titulo="Tirar foto" onPress={escolher} />
    </>
  );
}
