import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';

import { CartaoDose, COR_STATUS, formatarHora } from '@/components/cartao-dose';
import { Botao, Tela, Texto } from '@/components/ui';
import { Cores, Espaco } from '@/constants/tema';
import { podeConfirmar } from '@/domain/doses';
import { dosesDoDia, escolherProximaDose, statusNoAparelho } from '@/domain/lembretes';
import { useDoses } from '@/lib/doses-do-idoso';
import { abrirAjustes, LEMBRETES_DISPONIVEIS, situacaoDaPermissao, type SituacaoDaPermissao } from '@/lib/lembretes';
import { useSessao } from '@/lib/sessao';

/** A explicação dos avisos abre sozinha uma vez por uso do app. */
let jaExplicouAvisos = false;

const fotos = (n: number) => (n === 1 ? '1 foto' : `${n} fotos`);

function mesmoDia(a: Date, b: Date) {
  return a.toDateString() === b.toDateString();
}

function abrirLembrete(doseId: string) {
  router.push({ pathname: '/lembrete/[doseId]', params: { doseId } });
}

/**
 * Tela "Hoje" (seção 8; RF09): a próxima dose em destaque com "Tomei" como
 * única ação principal e a lista do dia com o status de cada dose. Lê do
 * aparelho, então funciona sem internet (RNF03, RNF04).
 */
export default function Hoje() {
  const { usuario, sair } = useSessao();
  const { doses, agora, minutosPorEtapa, conectado, naoEnviadas, sincronizarAgora, prepararSaida } = useDoses();
  const [permissao, setPermissao] = useState<SituacaoDaPermissao | null>(null);
  const [fotosParaPerder, setFotosParaPerder] = useState(0);
  const [saindo, setSaindo] = useState(false);

  useFocusEffect(
    useCallback(() => {
      sincronizarAgora();
      if (!LEMBRETES_DISPONIVEIS) return;
      let ativo = true;
      situacaoDaPermissao()
        .then((situacao) => {
          if (!ativo) return;
          setPermissao(situacao);
          if (situacao === 'perguntar' && !jaExplicouAvisos) {
            jaExplicouAvisos = true;
            router.push('/permitir-avisos');
          }
        })
        .catch(() => {});
      return () => {
        ativo = false;
      };
    }, [sincronizarAgora]),
  );

  async function sairDaConta() {
    setSaindo(true);
    // Segundo toque depois do aviso: sai mesmo com fotos não enviadas.
    const restantes = await prepararSaida(fotosParaPerder > 0);
    if (restantes > 0) {
      setFotosParaPerder(restantes);
      setSaindo(false);
      return;
    }
    await sair();
  }

  const doDia = doses ? dosesDoDia(doses, agora) : [];
  const proxima = doses ? escolherProximaDose(doses, minutosPorEtapa, agora) : null;
  const statusProxima = proxima ? statusNoAparelho(proxima, minutosPorEtapa, agora) : null;

  return (
    <Tela>
      <Texto tipo="titulo">Olá, {usuario?.nome}</Texto>

      {conectado === false ? (
        <Texto cor="alerta" role="alert">
          Sem internet agora. O que você marcar fica guardado no celular.
        </Texto>
      ) : null}
      {naoEnviadas > 0 ? (
        <Texto cor="textoSecundario">
          {fotos(naoEnviadas)} ainda {naoEnviadas === 1 ? 'vai ser enviada' : 'vão ser enviadas'} quando a internet
          voltar.
        </Texto>
      ) : null}

      {LEMBRETES_DISPONIVEIS && (permissao === 'negado' || permissao === 'perguntar') ? (
        <View style={estilos.aviso} accessible={false}>
          <Texto negrito>Os avisos estão desligados.</Texto>
          <Texto>Sem eles, o celular não avisa na hora do remédio.</Texto>
          <Botao
            titulo="Ligar os avisos"
            variante="secundario"
            onPress={() => (permissao === 'negado' ? abrirAjustes() : router.push('/permitir-avisos'))}
          />
        </View>
      ) : null}

      {doses === null ? <Texto>Carregando…</Texto> : null}

      {proxima && statusProxima ? (
        <>
          <View
            style={[estilos.destaque, statusProxima === 'atrasada' && estilos.destaqueAgora]}
            accessible
            accessibilityLabel={`${statusProxima === 'atrasada' ? 'Hora de tomar' : 'Próximo remédio'}: ${
              proxima.nome
            }${proxima.dosagem ? `, ${proxima.dosagem}` : ''}, às ${formatarHora(proxima.previstoPara)}${
              mesmoDia(proxima.previstoPara, agora) ? '' : ', amanhã'
            }`}>
            <Texto tipo="destaque" negrito cor={COR_STATUS[statusProxima]}>
              {statusProxima === 'atrasada' ? 'Hora de tomar' : 'Próximo remédio'}
            </Texto>
            <Texto tipo="titulo">
              {mesmoDia(proxima.previstoPara, agora) ? '' : 'Amanhã, '}
              {formatarHora(proxima.previstoPara)}
            </Texto>
            <Texto tipo="titulo">{proxima.nome}</Texto>
            {proxima.dosagem ? <Texto tipo="destaque">{proxima.dosagem}</Texto> : null}
          </View>
          <Botao
            titulo="Tomei"
            onPress={() => router.push({ pathname: '/camera/[doseId]', params: { doseId: proxima.id } })}
          />
        </>
      ) : doses !== null ? (
        <Texto tipo="destaque">Nenhum remédio para tomar agora.</Texto>
      ) : null}

      {doDia.length > 0 ? <Texto tipo="destaque">Remédios de hoje</Texto> : null}
      {doDia.map((dose) => {
        const status = statusNoAparelho(dose, minutosPorEtapa, agora);
        const tocavel = podeConfirmar(status) && dose.id !== proxima?.id;
        return (
          <CartaoDose
            key={dose.id}
            hora={dose.previstoPara}
            nome={dose.nome}
            dosagem={dose.dosagem}
            status={status}
            onPress={tocavel ? () => abrirLembrete(dose.id) : undefined}
          />
        );
      })}

      {!LEMBRETES_DISPONIVEIS ? (
        <Texto tipo="pequeno" cor="textoSecundario">
          Os avisos na hora do remédio aparecem só no app do celular.
        </Texto>
      ) : null}

      {fotosParaPerder > 0 ? (
        <Texto cor="erro" role="alert">
          Ainda há {fotos(fotosParaPerder)} sem enviar. Conecte à internet antes de sair. Para sair mesmo assim e perder
          as fotos, toque em “Sair” de novo.
        </Texto>
      ) : null}

      <Botao titulo="Meus remédios" variante="secundario" onPress={() => router.push('/remedios')} />
      <Botao titulo="Quem me acompanha" variante="secundario" onPress={() => router.push('/acompanhantes')} />
      <Botao titulo="Configurações" variante="secundario" onPress={() => router.push('/configuracoes')} />
      <Botao titulo="Sair" variante="secundario" onPress={sairDaConta} carregando={saindo} />
    </Tela>
  );
}

const estilos = StyleSheet.create({
  destaque: {
    borderWidth: 3,
    borderColor: Cores.primaria,
    borderRadius: 16,
    padding: Espaco.quatro,
    gap: Espaco.dois,
    backgroundColor: Cores.fundoElemento,
  },
  destaqueAgora: {
    borderColor: Cores.alerta,
    borderWidth: 4,
  },
  aviso: {
    borderWidth: 2,
    borderColor: Cores.alerta,
    borderRadius: 16,
    padding: Espaco.tres,
    gap: Espaco.dois,
  },
});
