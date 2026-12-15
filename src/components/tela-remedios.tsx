// "Meus remédios" (seção 8): lista dos remédios de um idoso, com acesso ao
// cadastro. Usada pelo idoso (os próprios remédios) e pelo responsável, que
// escolhe de qual idoso (RF12). Remédios arquivados não aparecem.

import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CartaoTocavel } from '@/components/controles';
import { Botao, Tela, Texto } from '@/components/ui';
import { Cores, Espaco } from '@/constants/tema';
import { descreverHorario, descreverHorarioPorExtenso, descreverPeriodo } from '@/domain/horarios';
import { linksDasFotos } from '@/lib/fotos';
import { listarRemedios, nomeDoIdoso, type Remedio } from '@/lib/remedios';
import { useSessao } from '@/lib/sessao';

type Props = {
  idosoId: string;
  abrirNovo: () => void;
  abrirRemedio: (remedioId: string) => void;
  voltar: () => void;
};

function rotuloDoCartao(remedio: Remedio) {
  const horarios = remedio.horarios.map(descreverHorarioPorExtenso).join('. ');
  return [
    remedio.nome,
    remedio.dosagem,
    horarios || 'Sem horário',
    remedio.ativo ? null : 'Pausado, sem lembretes',
  ]
    .filter(Boolean)
    .join('. ');
}

export function TelaRemedios({ idosoId, abrirNovo, abrirRemedio, voltar }: Props) {
  const { usuario } = useSessao();
  const souEu = usuario?.id === idosoId;

  const [remedios, setRemedios] = useState<Remedio[] | null>(null);
  const [fotos, setFotos] = useState<Record<string, string>>({});
  const [nome, setNome] = useState<string | null>(null);
  const [semAcesso, setSemAcesso] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let ativo = true;

      (async () => {
        if (!souEu) {
          const pessoa = await nomeDoIdoso(idosoId);
          if (!ativo) return;
          if (pessoa.ok) {
            setNome(pessoa.valor);
            setSemAcesso(pessoa.valor === null);
            if (pessoa.valor === null) return;
          }
        }

        const resultado = await listarRemedios(idosoId);
        if (!ativo) return;
        setErro(resultado.ok ? null : resultado.mensagem);
        if (!resultado.ok) return;
        setRemedios(resultado.valor);

        const caminhos = resultado.valor.flatMap((r) => (r.fotoPath ? [r.fotoPath] : []));
        const links = await linksDasFotos(caminhos);
        if (ativo) setFotos(links);
      })();

      return () => {
        ativo = false;
      };
    }, [idosoId, souEu]),
  );

  if (semAcesso) {
    return (
      <Tela>
        <Texto tipo="titulo">Remédios</Texto>
        <Texto>Você não acompanha esta pessoa. Peça o código dela em &quot;Pessoas que acompanho&quot;.</Texto>
        <Botao titulo="Voltar" variante="secundario" onPress={voltar} />
      </Tela>
    );
  }

  const titulo = souEu ? 'Meus remédios' : nome ? `Remédios de ${nome}` : 'Remédios';

  return (
    <Tela>
      <Texto tipo="titulo">{titulo}</Texto>

      {erro ? (
        <Texto role="alert" cor="erro">
          {erro}
        </Texto>
      ) : null}

      {remedios?.length === 0 ? (
        <Texto>
          {souEu
            ? 'Nenhum remédio cadastrado ainda. Toque em "Cadastrar remédio" para começar.'
            : 'Nenhum remédio cadastrado ainda.'}
        </Texto>
      ) : null}

      {remedios?.map((remedio) => {
        const foto = remedio.fotoPath ? fotos[remedio.fotoPath] : undefined;
        return (
          <CartaoTocavel
            key={remedio.id}
            rotulo={rotuloDoCartao(remedio)}
            dica="Abre para ver e mudar"
            apagado={!remedio.ativo}
            onPress={() => abrirRemedio(remedio.id)}>
            <View style={estilos.linha}>
              {foto ? (
                <Image source={{ uri: foto }} style={estilos.foto} contentFit="cover" accessible={false} />
              ) : null}
              <View style={estilos.textos}>
                <Texto tipo="destaque" negrito>
                  {remedio.nome}
                </Texto>
                <Texto cor="textoSecundario">{remedio.dosagem}</Texto>
              </View>
            </View>
            {remedio.horarios.map((horario) => {
              const periodo = descreverPeriodo(horario);
              return (
                <View key={horario.id}>
                  <Texto negrito>{descreverHorario(horario)}</Texto>
                  {periodo ? (
                    <Texto tipo="pequeno" cor="textoSecundario">
                      {periodo}
                    </Texto>
                  ) : null}
                </View>
              );
            })}
            {remedio.horarios.length === 0 ? <Texto cor="alerta">Sem horário</Texto> : null}
            {!remedio.ativo ? (
              <Texto negrito cor="alerta">
                Pausado: sem lembretes
              </Texto>
            ) : null}
          </CartaoTocavel>
        );
      })}

      <Botao titulo="Cadastrar remédio" onPress={abrirNovo} />
      <Botao titulo="Voltar" variante="secundario" onPress={voltar} />
    </Tela>
  );
}

const estilos = StyleSheet.create({
  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Espaco.tres,
  },
  foto: {
    width: 80,
    height: 80,
    borderRadius: 12,
    backgroundColor: Cores.fundoElemento,
  },
  textos: {
    flex: 1,
    gap: Espaco.um,
  },
});
