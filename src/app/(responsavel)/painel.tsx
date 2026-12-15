import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Botao, Tela, Texto } from '@/components/ui';
import { Cores, Espaco } from '@/constants/tema';
import { useSessao } from '@/lib/sessao';
import { listarVinculados, type PessoaVinculada } from '@/lib/vinculos';

/**
 * Painel do responsável (seção 8). Esqueleto — falta doses do dia por status,
 * alertas recentes e histórico com fotos.
 */
export default function Painel() {
  const { usuario, sair } = useSessao();
  const [pessoas, setPessoas] = useState<PessoaVinculada[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!usuario) return;
      let ativo = true;

      listarVinculados(usuario.id, usuario.perfil).then((resultado) => {
        if (!ativo) return;
        setErro(resultado.ok ? null : resultado.mensagem);
        setPessoas(resultado.ok ? resultado.valor : []);
      });

      return () => {
        ativo = false;
      };
    }, [usuario]),
  );

  return (
    <Tela>
      <Texto tipo="titulo">Olá, {usuario?.nome}</Texto>
      <Texto tipo="destaque">Quem você acompanha</Texto>

      {erro ? <Texto cor="erro">{erro}</Texto> : null}
      {pessoas?.length === 0 && !erro ? (
        <Texto>Ninguém ainda. Peça o código no celular da pessoa que você vai acompanhar.</Texto>
      ) : null}

      {pessoas?.map((pessoa) => (
        <View key={pessoa.vinculoId} style={estilos.cartao}>
          <Texto tipo="destaque" negrito>
            {pessoa.nome}
          </Texto>
        </View>
      ))}

      <Botao
        titulo={pessoas?.length ? 'Gerenciar pessoas' : 'Acompanhar alguém'}
        onPress={() => router.push('/vincular')}
      />
      <Botao titulo="Sair" variante="secundario" onPress={sair} />
    </Tela>
  );
}

const estilos = StyleSheet.create({
  cartao: {
    borderWidth: 2,
    borderColor: Cores.borda,
    borderRadius: 16,
    padding: Espaco.tres,
  },
});
