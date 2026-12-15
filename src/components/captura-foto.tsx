// Captura da foto da confirmação no celular (RF07, RN02) com expo-camera:
// a câmera de trás aberta direto e um botão grande. Na web, o Metro usa
// captura-foto.web.tsx (seletor de foto do navegador).

import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { Botao, Texto } from '@/components/ui';
import { Cores } from '@/constants/tema';

type Props = {
  /** false quando a tela perde o foco: só uma câmera pode ficar ativa (expo-camera). */
  ativa: boolean;
  aoTirar: (uri: string) => void;
};

export function CapturaFoto({ ativa, aoTirar }: Props) {
  const [permissao, pedirPermissao] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [pronta, setPronta] = useState(false);
  const [tirando, setTirando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  if (!permissao) return <Texto>Abrindo a câmera…</Texto>;

  if (!permissao.granted) {
    return (
      <>
        <Texto>Para marcar como tomado, o Tomei tira uma foto do remédio. Para isso, precisa usar a câmera.</Texto>
        {permissao.canAskAgain ? (
          <Botao titulo="Usar a câmera" onPress={pedirPermissao} />
        ) : (
          <>
            <Texto cor="erro">A câmera está bloqueada para o Tomei. Libere nos ajustes do celular.</Texto>
            <Botao titulo="Abrir ajustes" onPress={() => Linking.openSettings()} />
          </>
        )}
      </>
    );
  }

  async function tirar() {
    if (!camera.current) return;
    setTirando(true);
    setErro(null);
    try {
      // Qualidade 0,6: a foto fica nítida e bem abaixo do limite de 5 MB do bucket.
      const foto = await camera.current.takePictureAsync({ quality: 0.6 });
      aoTirar(foto.uri);
    } catch (e) {
      if (__DEV__) console.warn('[câmera] tirar foto', e);
      setErro('Não deu para tirar a foto. Tente de novo.');
    } finally {
      setTirando(false);
    }
  }

  return (
    <>
      <Texto>Mostre o remédio para a câmera e tire uma foto.</Texto>
      <View style={estilos.visor} accessible accessibilityLabel="Câmera. Aponte para o remédio.">
        {ativa ? (
          <CameraView
            ref={camera}
            style={StyleSheet.absoluteFill}
            facing="back"
            onCameraReady={() => setPronta(true)}
            onMountError={() => setErro('A câmera não abriu. Feche e abra o Tomei de novo.')}
          />
        ) : null}
      </View>
      {erro ? (
        <Texto cor="erro" role="alert">
          {erro}
        </Texto>
      ) : null}
      <Botao titulo="Tirar foto" onPress={tirar} carregando={tirando} desabilitado={!pronta || !ativa} />
    </>
  );
}

const estilos = StyleSheet.create({
  visor: {
    width: '100%',
    aspectRatio: 3 / 4,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: Cores.texto,
  },
});
