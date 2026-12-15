// Tela de vínculo (seção 8: "Gerar ou digitar código de convite"), usada pelos
// dois perfis. O idoso costuma mostrar o código; o responsável costuma digitar,
// porque digitar é mais difícil para o idoso. As duas ações existem nos dois.

import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';

import { Botao, Campo, Tela, Texto } from '@/components/ui';
import { Cores, Espaco } from '@/constants/tema';
import { useSessao } from '@/lib/sessao';
import {
  aceitarConvite,
  desfazerVinculo,
  formatarCodigo,
  gerarConvite,
  listarVinculados,
  type PessoaVinculada,
} from '@/lib/vinculos';

type Modo = 'inicio' | 'codigo' | 'digitar';

/** Enquanto o código está na tela, confere a cada 5 s se a outra pessoa já digitou. */
const INTERVALO_CONFERENCIA_MS = 5000;

export function TelaVinculo() {
  const { usuario } = useSessao();
  const ehIdoso = usuario?.perfil === 'idoso';

  const [pessoas, setPessoas] = useState<PessoaVinculada[] | null>(null);
  const [modo, setModo] = useState<Modo>('inicio');
  const [codigoGerado, setCodigoGerado] = useState<string | null>(null);
  const [codigoDigitado, setCodigoDigitado] = useState('');
  const [mensagem, setMensagem] = useState<{ texto: string; tipo: 'sucesso' | 'erro' } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [confirmandoSaida, setConfirmandoSaida] = useState<string | null>(null);
  const quantidadeAnterior = useRef(0);

  const carregar = useCallback(async () => {
    if (!usuario) return null;
    const resultado = await listarVinculados(usuario.id, usuario.perfil);
    if (!resultado.ok) {
      setMensagem({ texto: resultado.mensagem, tipo: 'erro' });
      return null;
    }
    setPessoas(resultado.valor);
    return resultado.valor;
  }, [usuario]);

  useEffect(() => {
    if (!usuario) return;
    let ativo = true;
    listarVinculados(usuario.id, usuario.perfil).then((resultado) => {
      if (!ativo) return;
      if (!resultado.ok) {
        setMensagem({ texto: resultado.mensagem, tipo: 'erro' });
        return;
      }
      quantidadeAnterior.current = resultado.valor.length;
      setPessoas(resultado.valor);
    });
    return () => {
      ativo = false;
    };
  }, [usuario]);

  // Avisa quando a outra pessoa digitar o código mostrado.
  useEffect(() => {
    if (modo !== 'codigo') return;
    const timer = setInterval(async () => {
      const lista = await carregar();
      if (lista && lista.length > quantidadeAnterior.current) {
        const nova = lista[lista.length - 1];
        quantidadeAnterior.current = lista.length;
        setModo('inicio');
        setCodigoGerado(null);
        setMensagem({ texto: `Pronto! Você e ${nova.nome} estão ligados.`, tipo: 'sucesso' });
      }
    }, INTERVALO_CONFERENCIA_MS);
    return () => clearInterval(timer);
  }, [modo, carregar]);

  async function mostrarCodigo() {
    setOcupado(true);
    setMensagem(null);
    const resultado = await gerarConvite();
    setOcupado(false);
    if (!resultado.ok) {
      setMensagem({ texto: resultado.mensagem, tipo: 'erro' });
      return;
    }
    setCodigoGerado(resultado.valor);
    setModo('codigo');
  }

  async function ligarContas() {
    setOcupado(true);
    setMensagem(null);
    const resultado = await aceitarConvite(codigoDigitado);
    setOcupado(false);
    if (!resultado.ok) {
      setMensagem({ texto: resultado.mensagem, tipo: 'erro' });
      return;
    }
    const lista = await carregar();
    quantidadeAnterior.current = lista?.length ?? 0;
    const nova = lista?.[lista.length - 1];
    setCodigoDigitado('');
    setModo('inicio');
    setMensagem({
      texto: nova ? `Pronto! Você e ${nova.nome} estão ligados.` : 'Pronto! As contas estão ligadas.',
      tipo: 'sucesso',
    });
  }

  async function desfazer(pessoa: PessoaVinculada) {
    setOcupado(true);
    const resultado = await desfazerVinculo(pessoa.vinculoId);
    setOcupado(false);
    setConfirmandoSaida(null);
    if (!resultado.ok) {
      setMensagem({ texto: resultado.mensagem, tipo: 'erro' });
      return;
    }
    const lista = await carregar();
    quantidadeAnterior.current = lista?.length ?? 0;
    setMensagem({ texto: `${pessoa.nome} não está mais ligado a você.`, tipo: 'sucesso' });
  }

  async function enviarPorMensagem(codigo: string) {
    try {
      await Share.share({
        message: `Meu código do Tomei é ${formatarCodigo(codigo)}. Digite no app para acompanhar meus remédios. Vale por 24 horas.`,
      });
    } catch {
      // A pessoa fechou o compartilhamento, ou o navegador não oferece: nada a fazer.
    }
  }

  function voltar() {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  const titulo = ehIdoso ? 'Quem me acompanha' : 'Pessoas que acompanho';
  const vazio = ehIdoso
    ? 'Ninguém acompanha você ainda. Mostre seu código para um familiar ligar a conta dele à sua.'
    : 'Você ainda não acompanha ninguém. Peça o código no celular da pessoa e digite aqui.';

  return (
    <Tela>
      <Texto tipo="titulo">{titulo}</Texto>

      {mensagem ? (
        <Texto role="alert" negrito cor={mensagem.tipo === 'sucesso' ? 'sucesso' : 'erro'}>
          {mensagem.texto}
        </Texto>
      ) : null}

      {modo === 'inicio' ? (
        <>
          {pessoas?.length === 0 ? <Texto>{vazio}</Texto> : null}

          {pessoas?.map((pessoa) => (
            <View key={pessoa.vinculoId} style={estilos.cartao}>
              <Texto tipo="destaque" negrito>
                {pessoa.nome}
              </Texto>
              {confirmandoSaida === pessoa.vinculoId ? (
                <>
                  <Texto>
                    {ehIdoso
                      ? `${pessoa.nome} vai deixar de ver seus remédios. Tem certeza?`
                      : `Você vai deixar de ver os remédios de ${pessoa.nome}. Tem certeza?`}
                  </Texto>
                  <Botao
                    titulo="Sim, desligar"
                    variante="secundario"
                    carregando={ocupado}
                    onPress={() => desfazer(pessoa)}
                  />
                  <Botao titulo="Não, manter" variante="secundario" onPress={() => setConfirmandoSaida(null)} />
                </>
              ) : (
                <Botao
                  titulo="Desligar"
                  variante="secundario"
                  onPress={() => {
                    setMensagem(null);
                    setConfirmandoSaida(pessoa.vinculoId);
                  }}
                />
              )}
            </View>
          ))}

          <Texto tipo="destaque" negrito>
            {ehIdoso ? 'Ligar um familiar' : 'Acompanhar alguém'}
          </Texto>
          {ehIdoso ? (
            <>
              <Botao titulo="Mostrar meu código" onPress={mostrarCodigo} carregando={ocupado} />
              <Botao titulo="Recebi um código" variante="secundario" onPress={() => setModo('digitar')} />
            </>
          ) : (
            <>
              <Botao titulo="Digitar código" onPress={() => setModo('digitar')} />
              <Botao
                titulo="Mostrar meu código"
                variante="secundario"
                onPress={mostrarCodigo}
                carregando={ocupado}
              />
            </>
          )}
          <Botao titulo="Voltar" variante="secundario" onPress={voltar} />
        </>
      ) : null}

      {modo === 'codigo' && codigoGerado ? (
        <>
          <Texto>Peça para a outra pessoa digitar este código no celular dela:</Texto>
          <View
            style={estilos.codigo}
            accessible
            accessibilityLabel={`Código: ${codigoGerado.split('').join(' ')}`}>
            <Texto tipo="titulo" style={estilos.textoCodigo} selectable>
              {formatarCodigo(codigoGerado)}
            </Texto>
          </View>
          <Texto cor="textoSecundario">Vale por 24 horas. Esta tela avisa quando der certo.</Texto>
          {Platform.OS !== 'web' ? (
            <Botao
              titulo="Enviar por mensagem"
              variante="secundario"
              onPress={() => enviarPorMensagem(codigoGerado)}
            />
          ) : null}
          <Botao
            titulo="Fechar"
            variante="secundario"
            onPress={() => {
              setModo('inicio');
              setCodigoGerado(null);
            }}
          />
        </>
      ) : null}

      {modo === 'digitar' ? (
        <>
          <Campo
            rotulo="Código de 6 letras e números"
            value={codigoDigitado}
            onChangeText={(texto) => setCodigoDigitado(texto.toUpperCase())}
            autoCapitalize="characters"
            autoCorrect={false}
            autoComplete="off"
            maxLength={7}
            placeholder="ABC 234"
          />
          <Botao
            titulo="Ligar contas"
            onPress={ligarContas}
            carregando={ocupado}
            desabilitado={codigoDigitado.replace(/\s/g, '').length !== 6}
          />
          <Botao
            titulo="Cancelar"
            variante="secundario"
            onPress={() => {
              setModo('inicio');
              setCodigoDigitado('');
              setMensagem(null);
            }}
          />
        </>
      ) : null}
    </Tela>
  );
}

const estilos = StyleSheet.create({
  cartao: {
    borderWidth: 2,
    borderColor: Cores.borda,
    borderRadius: 16,
    padding: Espaco.tres,
    gap: Espaco.tres,
  },
  codigo: {
    borderWidth: 3,
    borderColor: Cores.primaria,
    borderRadius: 16,
    paddingVertical: Espaco.cinco,
    alignItems: 'center',
    backgroundColor: Cores.fundoElemento,
  },
  textoCodigo: {
    fontSize: 48,
    lineHeight: 60,
    letterSpacing: 6,
  },
});
