import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { Botao, Tela, Texto } from '@/components/ui';
import { Cores, Espaco } from '@/constants/tema';
import { useSessao } from '@/lib/sessao';
import { supabase } from '@/lib/supabase';

type Acompanhado = { id: string; nome: string };

/**
 * Painel do responsável (seção 8). Esqueleto — falta doses do dia por status,
 * alertas recentes, histórico com fotos e a tela de vínculo por código.
 */
export default function Painel() {
  const { usuario, sair } = useSessao();
  const [pessoas, setPessoas] = useState<Acompanhado[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!usuario) return;
      let ativo = true;

      supabase
        .from('vinculos')
        .select('idoso:usuarios!vinculos_idoso_id_fkey(id, nome)')
        .eq('responsavel_id', usuario.id)
        .eq('ativo', true)
        .then(({ data }) => {
          if (!ativo) return;
          setPessoas((data ?? []).flatMap((v) => (v.idoso ? [v.idoso] : [])));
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

      {pessoas?.length === 0 ? (
        <Texto>Ninguém ainda. Peça o código de convite no celular da pessoa que você vai acompanhar.</Texto>
      ) : null}

      {pessoas?.map((pessoa) => (
        <View key={pessoa.id} style={estilos.cartao}>
          <Texto tipo="destaque" negrito>
            {pessoa.nome}
          </Texto>
        </View>
      ))}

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
