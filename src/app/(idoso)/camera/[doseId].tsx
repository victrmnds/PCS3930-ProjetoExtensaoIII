import { Image } from 'expo-image';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

import { CapturaFoto } from '@/components/captura-foto';
import { Botao, Tela, Texto } from '@/components/ui';
import { podeConfirmar } from '@/domain/doses';
import { statusNoAparelho } from '@/domain/lembretes';
import { useDoses } from '@/lib/doses-do-idoso';

/** Tempo mostrando "Pronto!" antes de voltar sozinho para a tela Hoje. */
const ESPERA_AO_TERMINAR_MS = 3000;

function voltarParaHoje() {
  router.dismissTo('/hoje');
}

/**
 * Câmera de confirmação (seção 8; RF07, RN02): tirar a foto, ver a prévia e
 * usar ou tirar de novo. A confirmação fica guardada no aparelho e é enviada
 * quando houver internet (RNF04). Uma só ação principal por vez (RNF01).
 */
export default function CameraDeConfirmacao() {
  const { doseId } = useLocalSearchParams<{ doseId: string }>();
  const { doses, agora, minutosPorEtapa, conectado, confirmar } = useDoses();
  const focada = useIsFocused();
  const [foto, setFoto] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [pronto, setPronto] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const dose = doses?.find((d) => d.id === doseId);

  useEffect(() => {
    if (!pronto) return;
    const t = setTimeout(voltarParaHoje, ESPERA_AO_TERMINAR_MS);
    return () => clearTimeout(t);
  }, [pronto]);

  if (pronto) {
    return (
      <Tela centralizar>
        <Texto tipo="titulo" cor="sucesso" role="alert">
          Pronto! Remédio tomado.
        </Texto>
        {conectado === false ? <Texto>A foto vai ser enviada quando a internet voltar.</Texto> : null}
        <Botao titulo="Voltar ao início" onPress={voltarParaHoje} />
      </Tela>
    );
  }

  if (doses === null) {
    return (
      <Tela centralizar>
        <Texto>Carregando…</Texto>
      </Tela>
    );
  }

  // Enquanto salva, a dose já aparece como tomada: continua mostrando a prévia.
  if (!dose || (!salvando && !podeConfirmar(statusNoAparelho(dose, minutosPorEtapa, agora)))) {
    return (
      <Tela centralizar>
        <Texto tipo="destaque">
          {dose ? 'Este remédio já está marcado como tomado.' : 'Não encontramos este remédio.'}
        </Texto>
        <Botao titulo="Voltar ao início" onPress={voltarParaHoje} />
      </Tela>
    );
  }

  async function usarFoto() {
    if (!foto) return;
    setSalvando(true);
    setErro(null);
    const ok = await confirmar(dose!.id, foto);
    setSalvando(false);
    if (ok) setPronto(true);
    else setErro('Não deu para guardar a foto. Tente de novo.');
  }

  return (
    <Tela>
      <Texto tipo="titulo">{dose.nome}</Texto>
      {dose.dosagem ? <Texto tipo="destaque">{dose.dosagem}</Texto> : null}

      {foto ? (
        <>
          <Texto>Esta foto mostra o remédio?</Texto>
          <Image
            source={{ uri: foto }}
            style={estilos.previa}
            contentFit="cover"
            accessible
            accessibilityLabel="Foto que você tirou do remédio"
          />
          {erro ? (
            <Texto cor="erro" role="alert">
              {erro}
            </Texto>
          ) : null}
          <Botao titulo="Usar esta foto" onPress={usarFoto} carregando={salvando} />
          <Botao titulo="Tirar de novo" variante="secundario" onPress={() => setFoto(null)} desabilitado={salvando} />
        </>
      ) : (
        <>
          <CapturaFoto ativa={focada} aoTirar={setFoto} />
          <Botao
            titulo="Voltar"
            variante="secundario"
            onPress={() => (router.canGoBack() ? router.back() : voltarParaHoje())}
          />
        </>
      )}
    </Tela>
  );
}

const estilos = StyleSheet.create({
  previa: {
    width: '100%',
    aspectRatio: 3 / 4,
    borderRadius: 16,
  },
});
