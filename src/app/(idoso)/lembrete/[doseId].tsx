import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

import { formatarHora } from '@/components/cartao-dose';
import { Botao, Tela, Texto } from '@/components/ui';
import { ROTULO_STATUS, podeConfirmar } from '@/domain/doses';
import { adiamentosRestantes, podeAdiar, statusNoAparelho } from '@/domain/lembretes';
import { useDoses } from '@/lib/doses-do-idoso';
import { enderecoDaFotoDoRemedio } from '@/lib/foto-do-remedio';
import { LEMBRETES_DISPONIVEIS } from '@/lib/lembretes';

function voltar() {
  router.dismissTo('/hoje');
}

/**
 * Lembrete (seção 8; RF06, RF08): aberto pelo toque na notificação. Foto,
 * nome e dosagem grandes; "Tomei" abre a câmera e "Daqui a pouco" adia (RN03).
 */
export default function Lembrete() {
  const { doseId, adiadoAte } = useLocalSearchParams<{ doseId: string; adiadoAte?: string }>();
  const { doses, agora, minutosPorEtapa, adiarDose } = useDoses();
  const [fotoUri, setFotoUri] = useState<string | null>(null);
  const [novaHora, setNovaHora] = useState<Date | null>(adiadoAte ? new Date(Number(adiadoAte)) : null);
  const [adiando, setAdiando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const dose = doses?.find((d) => d.id === doseId);
  const fotoPath = dose?.fotoRemedioPath ?? null;

  useEffect(() => {
    let ativo = true;
    enderecoDaFotoDoRemedio(fotoPath)
      .then((uri) => ativo && setFotoUri(uri))
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [fotoPath]);

  if (doses === null) {
    return (
      <Tela centralizar>
        <Texto>Carregando…</Texto>
      </Tela>
    );
  }

  if (!dose) {
    return (
      <Tela centralizar>
        <Texto tipo="destaque">
          Não encontramos este remédio. Ele pode ter sido mudado por quem cuida dos seus remédios.
        </Texto>
        <Botao titulo="Voltar" onPress={voltar} />
      </Tela>
    );
  }

  const status = statusNoAparelho(dose, minutosPorEtapa, agora);
  const aberta = podeConfirmar(status);
  const mostrarAdiar = LEMBRETES_DISPONIVEIS && podeAdiar(dose, agora);

  async function adiar() {
    setAdiando(true);
    setErro(null);
    const hora = await adiarDose(dose!.id);
    setAdiando(false);
    if (hora) setNovaHora(hora);
    else setErro('Não dá para adiar mais. Tome o remédio ou toque em "Tomei".');
  }

  const descricao = `${dose.nome}${dose.dosagem ? `, ${dose.dosagem}` : ''}, remédio das ${formatarHora(dose.previstoPara)}`;

  return (
    <Tela>
      <Texto tipo="destaque" cor="textoSecundario">
        Remédio das {formatarHora(dose.previstoPara)}
      </Texto>

      {fotoUri ? (
        <Image
          source={{ uri: fotoUri }}
          style={estilos.foto}
          contentFit="contain"
          accessible
          accessibilityLabel={`Foto do remédio ${dose.nome}`}
        />
      ) : null}

      <Texto tipo="titulo" accessibilityLabel={descricao}>
        {dose.nome}
      </Texto>
      {dose.dosagem ? <Texto tipo="destaque">{dose.dosagem}</Texto> : null}

      {!aberta ? (
        <>
          <Texto tipo="destaque" negrito cor="sucesso">
            {ROTULO_STATUS[status]}
          </Texto>
          <Botao titulo="Voltar" onPress={voltar} />
        </>
      ) : (
        <>
          {status === 'perdida' ? (
            <Texto tipo="destaque" cor="erro">
              Este remédio ficou sem marcar. Se você já tomou, toque em “Tomei”.
            </Texto>
          ) : null}
          {novaHora ? (
            <Texto tipo="destaque" role="alert">
              Tudo bem. Vou lembrar de novo às {formatarHora(novaHora)}.
            </Texto>
          ) : null}
          {erro ? (
            <Texto cor="erro" role="alert">
              {erro}
            </Texto>
          ) : null}

          <Botao
            titulo="Tomei"
            onPress={() => router.push({ pathname: '/camera/[doseId]', params: { doseId: dose.id } })}
          />

          {mostrarAdiar ? (
            <>
              <Botao titulo="Daqui a pouco" variante="secundario" onPress={adiar} carregando={adiando} />
              <Texto tipo="pequeno" cor="textoSecundario">
                {adiamentosRestantes(dose) === 1
                  ? 'Dá para adiar mais 1 vez.'
                  : `Dá para adiar mais ${adiamentosRestantes(dose)} vezes.`}
              </Texto>
            </>
          ) : null}

          <Botao titulo="Voltar ao início" variante="secundario" onPress={voltar} />
        </>
      )}
    </Tela>
  );
}

const estilos = StyleSheet.create({
  foto: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: 16,
  },
});
