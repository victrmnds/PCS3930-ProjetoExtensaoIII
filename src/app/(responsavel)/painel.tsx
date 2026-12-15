import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { QuadroResumo, estilosAcompanhamento } from '@/components/acompanhamento';
import { Botao, Tela, Texto } from '@/components/ui';
import { Cores, Espaco } from '@/constants/tema';
import { chaveDoDia, formatarHora, formatarQuando, resumir, type ResumoDoDia } from '@/domain/acompanhamento';
import {
  listarAlertas,
  listarDosesDeHoje,
  marcarAlertaComoLido,
  type Alerta,
} from '@/lib/acompanhamento';
import {
  dispensarPergunta,
  esquecerAparelho,
  ligarAvisos,
  registrarAparelho,
  situacaoDosAvisos,
  useAvisoTocado,
  type SituacaoAvisos,
} from '@/lib/push';
import { useSessao } from '@/lib/sessao';
import { listarVinculados, type PessoaVinculada } from '@/lib/vinculos';

/** Com o painel aberto, os números se atualizam sozinhos neste intervalo. */
const INTERVALO_ATUALIZACAO_MS = 60_000;

/** Quantos avisos não lidos aparecem no topo; o resto fica no "Ver todos". */
const AVISOS_NO_TOPO = 3;

type CartaoPessoa = PessoaVinculada & { resumo: ResumoDoDia | null };

const ehHoje = (data: Date) => chaveDoDia(data) === chaveDoDia(new Date());

const abrirDose =(idosoId: string, doseId: string) =>
  router.push({ pathname: '/idoso/[idosoId]/dose/[doseId]', params: { idosoId, doseId } });

/**
 * Painel do responsável (seção 8, RF09, RF11, RF12): avisos de remédio não
 * tomado no topo e um cartão por pessoa acompanhada com o resumo do dia.
 */
export default function Painel() {
  const { usuario, sair } = useSessao();
  const [pessoas, setPessoas] = useState<CartaoPessoa[] | null>(null);
  const [alertas, setAlertas] = useState<Alerta[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [avisos, setAvisos] = useState<SituacaoAvisos>('indisponivel');
  const [ligandoAvisos, setLigandoAvisos] = useState(false);
  const [mensagemAvisos, setMensagemAvisos] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    if (!usuario) return;
    const [vinculados, listaAlertas] = await Promise.all([
      listarVinculados(usuario.id, usuario.perfil),
      listarAlertas(),
    ]);
    if (!vinculados.ok) {
      setErro(vinculados.mensagem);
      setPessoas((atual) => atual ?? []);
      return;
    }
    const cartoes = await Promise.all(
      vinculados.valor.map(async (pessoa) => {
        const doses = await listarDosesDeHoje(pessoa.usuarioId);
        return { ...pessoa, resumo: doses.ok ? resumir(doses.valor.map((d) => d.status)) : null };
      }),
    );
    setErro(listaAlertas.ok ? null : listaAlertas.mensagem);
    setPessoas(cartoes);
    if (listaAlertas.ok) setAlertas(listaAlertas.valor);
  }, [usuario]);

  useFocusEffect(
    useCallback(() => {
      carregar();
      const timer = setInterval(carregar, INTERVALO_ATUALIZACAO_MS);
      return () => clearInterval(timer);
    }, [carregar]),
  );

  // Push (RF11): com a permissão já dada, renova o token em silêncio.
  useEffect(() => {
    let ativo = true;
    situacaoDosAvisos().then((situacao) => {
      if (!ativo) return;
      setAvisos(situacao);
      if (situacao === 'ligados') registrarAparelho();
    });
    return () => {
      ativo = false;
    };
  }, []);

  useAvisoTocado((dados) => abrirDose(dados.idosoId, dados.doseId));

  async function aceitarAvisos() {
    setLigandoAvisos(true);
    const resultado = await ligarAvisos();
    setLigandoAvisos(false);
    if (!resultado.ok) {
      setMensagemAvisos(resultado.mensagem);
      return;
    }
    setAvisos(resultado.valor ? 'ligados' : 'negados');
    setMensagemAvisos(
      resultado.valor
        ? 'Pronto! Você vai receber um aviso quando um remédio não for tomado.'
        : 'Tudo bem. Você pode ligar os avisos depois nos ajustes do celular.',
    );
  }

  async function recusarAvisos() {
    await dispensarPergunta();
    setAvisos('negados');
  }

  async function entendi(alerta: Alerta) {
    setAlertas((lista) => lista.map((a) => (a.id === alerta.id ? { ...a, lido: true } : a)));
    const resultado = await marcarAlertaComoLido(alerta.id);
    if (!resultado.ok) setErro(resultado.mensagem);
  }

  async function sairDaConta() {
    await esquecerAparelho();
    await sair();
  }

  const naoLidos = alertas.filter((a) => !a.lido);
  const nomeDaPessoa = pessoas?.length === 1 ? pessoas[0].nome : 'a pessoa que você acompanha';

  return (
    <Tela>
      <Texto tipo="titulo">Olá, {usuario?.nome}</Texto>

      {erro ? (
        <Texto role="alert" cor="erro">
          {erro}
        </Texto>
      ) : null}

      {naoLidos.length > 0 ? (
        <View style={estilos.avisos}>
          <Texto tipo="destaque" negrito cor="erro">
            {naoLidos.length === 1 ? 'Um remédio não foi tomado' : `${naoLidos.length} remédios não foram tomados`}
          </Texto>
          {naoLidos.slice(0, AVISOS_NO_TOPO).map((alerta) => (
            <View key={alerta.id} style={estilos.aviso}>
              <Texto>
                {alerta.idosoNome} não confirmou {alerta.remedio} das {formatarHora(alerta.previstoPara)}
                {ehHoje(alerta.previstoPara) ? '' : ` (${formatarQuando(alerta.previstoPara)})`}.
              </Texto>
              <Botao
                titulo="Ver"
                onPress={() => {
                  entendi(alerta);
                  abrirDose(alerta.idosoId, alerta.doseId);
                }}
              />
              <Botao titulo="Entendi" variante="secundario" onPress={() => entendi(alerta)} />
            </View>
          ))}
          {naoLidos.length > AVISOS_NO_TOPO ? (
            <Texto cor="textoSecundario">
              E mais {naoLidos.length - AVISOS_NO_TOPO}. Veja no histórico de cada pessoa.
            </Texto>
          ) : null}
        </View>
      ) : null}

      {avisos === 'perguntar' && pessoas?.length ? (
        <View style={estilosAcompanhamento.cartao}>
          <Texto tipo="destaque" negrito>
            Avisos no celular
          </Texto>
          <Texto>
            Quer receber um aviso no celular quando {nomeDaPessoa} não tomar um remédio? O celular vai pedir sua
            permissão.
          </Texto>
          <Botao titulo="Quero receber avisos" onPress={aceitarAvisos} carregando={ligandoAvisos} />
          <Botao titulo="Agora não" variante="secundario" onPress={recusarAvisos} />
        </View>
      ) : null}
      {mensagemAvisos ? <Texto role="alert">{mensagemAvisos}</Texto> : null}

      <Texto tipo="destaque">Quem você acompanha</Texto>

      {pessoas?.length === 0 && !erro ? (
        <Texto>Ninguém ainda. Peça o código no celular da pessoa que você vai acompanhar.</Texto>
      ) : null}

      {pessoas?.map((pessoa) => (
        <View key={pessoa.vinculoId} style={estilosAcompanhamento.cartao}>
          <Texto tipo="destaque" negrito>
            {pessoa.nome}
          </Texto>
          {pessoa.resumo ? (
            <QuadroResumo resumo={pessoa.resumo} />
          ) : (
            <Texto cor="textoSecundario">Não foi possível ver os remédios de hoje agora.</Texto>
          )}
          <Botao
            titulo="Doses de hoje"
            variante="secundario"
            onPress={() =>
              router.push({ pathname: '/idoso/[idosoId]/hoje', params: { idosoId: pessoa.usuarioId } })
            }
          />
          <Botao
            titulo="Histórico"
            variante="secundario"
            onPress={() =>
              router.push({ pathname: '/idoso/[idosoId]/historico', params: { idosoId: pessoa.usuarioId } })
            }
          />
          <Botao
            titulo="Remédios"
            variante="secundario"
            // Rota criada pela frente A (remédios); pode ainda não existir neste branch.
            onPress={() => router.push(`/idoso/${pessoa.usuarioId}/remedios` as Href)}
          />
        </View>
      ))}

      <Botao
        titulo={pessoas?.length ? 'Gerenciar pessoas' : 'Acompanhar alguém'}
        onPress={() => router.push('/vincular')}
      />
      <Botao titulo="Configurações" variante="secundario" onPress={() => router.push('/configuracoes')} />
      <Botao titulo="Sair" variante="secundario" onPress={sairDaConta} />
    </Tela>
  );
}

const estilos = StyleSheet.create({
  avisos: {
    borderWidth: 3,
    borderColor: Cores.erro,
    borderRadius: 16,
    padding: Espaco.tres,
    gap: Espaco.tres,
  },
  aviso: {
    gap: Espaco.dois,
    paddingTop: Espaco.dois,
    borderTopWidth: 1,
    borderTopColor: Cores.borda,
  },
});
