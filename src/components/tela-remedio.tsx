// "Cadastro de remédio" (seção 8): nome, dosagem, foto, observações e horários
// (RF03, RF04). Ao abrir um remédio existente, também pausa, retoma e exclui
// (RF05). Usada pelo idoso e pelo responsável (RF12).
// Tudo fica na tela até "Salvar remédio": é a única ação principal.

import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { CartaoTocavel } from '@/components/controles';
import { EditorHorario } from '@/components/editor-horario';
import { Botao, Campo, Tela, Texto } from '@/components/ui';
import { Cores, Espaco } from '@/constants/tema';
import {
  descreverHorario,
  descreverHorarioPorExtenso,
  descreverPeriodo,
  horarioNovo,
  validarHorario,
  type DadosHorario,
} from '@/domain/horarios';
import { escolherFoto, linkDaFoto, type FotoEscolhida } from '@/lib/fotos';
import {
  arquivarRemedio,
  buscarRemedio,
  criarHorario,
  criarRemedio,
  definirPausa,
  desativarHorario,
  editarHorario,
  editarRemedio,
  trocarFotoRemedio,
  validarRemedio,
  type DadosRemedio,
} from '@/lib/remedios';

type Props = {
  idosoId: string;
  /** Sem id, a tela cadastra um remédio novo. */
  remedioId?: string;
  /** Depois de salvar ou excluir, e no "Voltar". */
  aoTerminar: () => void;
};

/** Horário como está na tela: pode ainda não existir no banco (sem id). */
type HorarioNaTela = DadosHorario & { chave: string; id?: string; alterado: boolean };

type Mensagem = { texto: string; tipo: 'sucesso' | 'erro' };

let contador = 0;
const novaChave = () => `novo-${++contador}`;

export function TelaRemedio({ idosoId, remedioId: idInicial, aoTerminar }: Props) {
  // Depois do primeiro "Salvar" de um remédio novo, passa a ter id: se algo
  // falhar no meio, o próximo "Salvar" continua de onde parou, sem duplicar.
  const [remedioId, setRemedioId] = useState(idInicial);
  const [carregando, setCarregando] = useState(!!idInicial);
  const [naoEncontrado, setNaoEncontrado] = useState(false);

  const [dados, setDados] = useState<DadosRemedio>({ nome: '', dosagem: '', observacoes: '' });
  const [ativo, setAtivo] = useState(true);
  const [horarios, setHorarios] = useState<HorarioNaTela[]>([]);
  const [removidos, setRemovidos] = useState<string[]>([]);
  const [fotoNova, setFotoNova] = useState<FotoEscolhida | null>(null);
  const [linkFoto, setLinkFoto] = useState<string | null>(null);

  const [editando, setEditando] = useState<{ chave: string | null; rascunho: DadosHorario } | null>(null);
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [confirmandoExclusao, setConfirmandoExclusao] = useState(false);

  useEffect(() => {
    if (!idInicial) return;
    let vivo = true;
    (async () => {
      const resultado = await buscarRemedio(idInicial);
      if (!vivo) return;
      setCarregando(false);
      if (!resultado.ok) {
        setMensagem({ texto: resultado.mensagem, tipo: 'erro' });
        return;
      }
      const remedio = resultado.valor;
      if (!remedio) {
        setNaoEncontrado(true);
        return;
      }
      setDados({ nome: remedio.nome, dosagem: remedio.dosagem, observacoes: remedio.observacoes });
      setAtivo(remedio.ativo);
      setHorarios(remedio.horarios.map((h) => ({ ...h, chave: h.id, alterado: false })));
      if (remedio.fotoPath) {
        const link = await linkDaFoto(remedio.fotoPath);
        if (vivo) setLinkFoto(link);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [idInicial]);

  const novo = !remedioId;

  async function pegarFoto(origem: 'camera' | 'galeria') {
    setMensagem(null);
    const resultado = await escolherFoto(origem);
    if (!resultado.ok) {
      setMensagem({ texto: resultado.mensagem, tipo: 'erro' });
      return;
    }
    if (resultado.valor) setFotoNova(resultado.valor);
  }

  // --- Horários --------------------------------------------------------------

  function abrirHorario(horario: HorarioNaTela | null) {
    setMensagem(null);
    setEditando(
      horario
        ? { chave: horario.chave, rascunho: { ...horario } }
        : { chave: null, rascunho: horarios.length ? { ...horarios[horarios.length - 1] } : horarioNovo() },
    );
  }

  function concluirHorario() {
    if (!editando) return;
    const problema = validarHorario(editando.rascunho);
    if (problema) {
      setMensagem({ texto: problema, tipo: 'erro' });
      return;
    }
    const { chave, rascunho } = editando;
    const limpo: DadosHorario = {
      minutos: rascunho.minutos,
      recorrencia: rascunho.recorrencia,
      diasSemana: rascunho.diasSemana,
      intervaloHoras: rascunho.intervaloHoras,
      dataInicio: rascunho.dataInicio,
      dataFim: rascunho.dataFim,
    };
    setHorarios((lista) =>
      chave === null
        ? [...lista, { ...limpo, chave: novaChave(), alterado: true }]
        : lista.map((h) => (h.chave === chave ? { ...h, ...limpo, alterado: true } : h)),
    );
    setEditando(null);
    setMensagem(null);
  }

  function tirarHorario(chave: string) {
    const horario = horarios.find((h) => h.chave === chave);
    if (horario?.id) setRemovidos((lista) => [...lista, horario.id!]);
    setHorarios((lista) => lista.filter((h) => h.chave !== chave));
    setEditando(null);
    setMensagem(null);
  }

  // --- Salvar, pausar, excluir ----------------------------------------------

  async function salvar() {
    const problema =
      validarRemedio(dados) ?? (horarios.length === 0 ? 'Ponha pelo menos um horário.' : null);
    if (problema) {
      setMensagem({ texto: problema, tipo: 'erro' });
      return;
    }
    setOcupado(true);
    setMensagem(null);

    const falhar = (texto: string) => {
      setOcupado(false);
      setMensagem({ texto, tipo: 'erro' });
    };

    // 1. O remédio
    let id = remedioId;
    if (!id) {
      const criado = await criarRemedio(idosoId, dados);
      if (!criado.ok) return falhar(criado.mensagem);
      id = criado.valor;
      setRemedioId(id);
    } else {
      const editado = await editarRemedio(id, dados);
      if (!editado.ok) return falhar(editado.mensagem);
    }

    // 2. Os horários: novos, alterados e tirados. Guarda o progresso a cada passo.
    const salvos: HorarioNaTela[] = [];
    for (let i = 0; i < horarios.length; i++) {
      const h = horarios[i];
      if (!h.id) {
        const criado = await criarHorario(id, h);
        if (!criado.ok) {
          setHorarios([...salvos, ...horarios.slice(i)]);
          return falhar(criado.mensagem);
        }
        salvos.push({ ...h, id: criado.valor, alterado: false });
      } else if (h.alterado) {
        const editado = await editarHorario(h.id, h);
        if (!editado.ok) {
          setHorarios([...salvos, ...horarios.slice(i)]);
          return falhar(editado.mensagem);
        }
        salvos.push({ ...h, alterado: false });
      } else {
        salvos.push(h);
      }
    }
    setHorarios(salvos);

    const pendentes = [...removidos];
    while (pendentes.length) {
      const desativado = await desativarHorario(pendentes[0]);
      if (!desativado.ok) {
        setRemovidos(pendentes);
        return falhar(desativado.mensagem);
      }
      pendentes.shift();
    }
    setRemovidos([]);

    // 3. A foto (por último: precisa do id do remédio para o caminho)
    if (fotoNova) {
      const enviada = await trocarFotoRemedio(idosoId, id, fotoNova);
      if (!enviada.ok) {
        return falhar(`O remédio foi salvo, mas a foto não. ${enviada.mensagem}`);
      }
      setFotoNova(null);
    }

    setOcupado(false);
    aoTerminar();
  }

  async function alternarPausa() {
    if (!remedioId) return;
    setOcupado(true);
    setMensagem(null);
    const resultado = await definirPausa(remedioId, ativo);
    setOcupado(false);
    if (!resultado.ok) {
      setMensagem({ texto: resultado.mensagem, tipo: 'erro' });
      return;
    }
    setAtivo(!ativo);
    setMensagem({
      texto: ativo ? 'Remédio pausado. Não haverá lembretes até retomar.' : 'Remédio retomado. Os lembretes voltaram.',
      tipo: 'sucesso',
    });
  }

  async function excluir() {
    if (!remedioId) return;
    setOcupado(true);
    const resultado = await arquivarRemedio(remedioId);
    setOcupado(false);
    if (!resultado.ok) {
      setConfirmandoExclusao(false);
      setMensagem({ texto: resultado.mensagem, tipo: 'erro' });
      return;
    }
    aoTerminar();
  }

  // --- Telas ------------------------------------------------------------------

  const aviso = mensagem ? (
    <Texto role="alert" negrito cor={mensagem.tipo === 'sucesso' ? 'sucesso' : 'erro'}>
      {mensagem.texto}
    </Texto>
  ) : null;

  if (carregando) {
    return (
      <Tela>
        <Texto tipo="titulo">Remédio</Texto>
        <Texto>Carregando…</Texto>
      </Tela>
    );
  }

  if (naoEncontrado) {
    return (
      <Tela>
        <Texto tipo="titulo">Remédio</Texto>
        <Texto>Este remédio não está mais na lista.</Texto>
        <Botao titulo="Voltar" variante="secundario" onPress={aoTerminar} />
      </Tela>
    );
  }

  if (editando) {
    const existente = editando.chave !== null;
    return (
      <Tela>
        <Texto tipo="titulo">{existente ? 'Mudar horário' : 'Novo horário'}</Texto>
        {dados.nome.trim() ? <Texto cor="textoSecundario">{dados.nome.trim()}</Texto> : null}
        <EditorHorario valor={editando.rascunho} onChange={(rascunho) => setEditando({ ...editando, rascunho })} />
        {aviso}
        <Botao titulo="Pronto" onPress={concluirHorario} />
        {existente ? (
          <Botao titulo="Tirar este horário" variante="secundario" onPress={() => tirarHorario(editando.chave!)} />
        ) : null}
        <Botao
          titulo="Cancelar"
          variante="secundario"
          onPress={() => {
            setEditando(null);
            setMensagem(null);
          }}
        />
      </Tela>
    );
  }

  if (confirmandoExclusao) {
    return (
      <Tela>
        <Texto tipo="titulo">Excluir {dados.nome.trim() || 'remédio'}?</Texto>
        <Texto>
          Os lembretes param e o remédio sai da lista. O que já foi tomado continua guardado no histórico.
        </Texto>
        {aviso}
        <Botao titulo="Sim, excluir" variante="secundario" carregando={ocupado} onPress={excluir} />
        <Botao titulo="Não, manter" variante="secundario" onPress={() => setConfirmandoExclusao(false)} />
      </Tela>
    );
  }

  const fotoVisivel = fotoNova?.uri ?? linkFoto;

  return (
    <Tela>
      <Texto tipo="titulo">{novo ? 'Novo remédio' : 'Mudar remédio'}</Texto>

      {!novo && !ativo ? (
        <Texto negrito cor="alerta">
          Pausado: sem lembretes até retomar.
        </Texto>
      ) : null}

      {/* Foto da caixa (RF03): ajuda a reconhecer o remédio na hora de tomar. */}
      <View style={{ gap: Espaco.tres }}>
        <Texto tipo="destaque" negrito>
          Foto da caixa
        </Texto>
        {fotoVisivel ? (
          <Image
            source={{ uri: fotoVisivel }}
            style={estilos.foto}
            contentFit="contain"
            accessibilityLabel={`Foto de ${dados.nome.trim() || 'remédio'}`}
          />
        ) : (
          <Texto cor="textoSecundario">Sem foto. A foto ajuda a reconhecer o remédio.</Texto>
        )}
        {Platform.OS !== 'web' ? (
          <Botao
            titulo={fotoVisivel ? 'Tirar outra foto' : 'Tirar foto'}
            variante="secundario"
            onPress={() => pegarFoto('camera')}
          />
        ) : null}
        <Botao
          titulo={Platform.OS === 'web' ? (fotoVisivel ? 'Trocar foto' : 'Escolher foto') : 'Escolher da galeria'}
          variante="secundario"
          onPress={() => pegarFoto('galeria')}
        />
      </View>

      <Campo
        rotulo="Nome do remédio"
        value={dados.nome}
        onChangeText={(nome) => setDados({ ...dados, nome })}
        placeholder="Ex.: Losartana"
        maxLength={120}
        autoCapitalize="sentences"
      />
      <Campo
        rotulo="Quanto tomar"
        value={dados.dosagem}
        onChangeText={(dosagem) => setDados({ ...dados, dosagem })}
        placeholder="Ex.: 1 comprimido de 50 mg"
        maxLength={120}
      />
      <Campo
        rotulo="Observações (se quiser)"
        value={dados.observacoes}
        onChangeText={(observacoes) => setDados({ ...dados, observacoes })}
        placeholder="Ex.: tomar depois do café"
        maxLength={1000}
        multiline
        style={{ minHeight: 96, paddingVertical: Espaco.dois, textAlignVertical: 'top' }}
      />

      {/* Horários (RF04) */}
      <View style={{ gap: Espaco.tres }}>
        <Texto tipo="destaque" negrito>
          Horários
        </Texto>
        {horarios.length === 0 ? <Texto cor="textoSecundario">Nenhum horário ainda.</Texto> : null}
        {horarios.map((horario) => {
          const periodo = descreverPeriodo(horario);
          return (
            <CartaoTocavel
              key={horario.chave}
              rotulo={`${descreverHorarioPorExtenso(horario)}. ${periodo}`}
              dica="Abre para mudar ou tirar este horário"
              onPress={() => abrirHorario(horario)}>
              <Texto tipo="destaque" negrito>
                {descreverHorario(horario)}
              </Texto>
              {periodo ? <Texto cor="textoSecundario">{periodo}</Texto> : null}
              <Texto tipo="pequeno" cor="primaria" negrito>
                Toque para mudar
              </Texto>
            </CartaoTocavel>
          );
        })}
        <Botao
          titulo={horarios.length ? 'Pôr outro horário' : 'Pôr horário'}
          variante="secundario"
          onPress={() => abrirHorario(null)}
        />
      </View>

      {aviso}
      <Botao titulo="Salvar remédio" onPress={salvar} carregando={ocupado} />

      {!novo ? (
        <>
          <Botao
            titulo={ativo ? 'Pausar remédio' : 'Retomar remédio'}
            variante="secundario"
            desabilitado={ocupado}
            onPress={alternarPausa}
          />
          <Botao
            titulo="Excluir remédio"
            variante="secundario"
            desabilitado={ocupado}
            onPress={() => {
              setMensagem(null);
              setConfirmandoExclusao(true);
            }}
          />
        </>
      ) : null}
      <Botao
        titulo={novo ? 'Voltar sem salvar' : 'Voltar'}
        variante="secundario"
        desabilitado={ocupado}
        onPress={aoTerminar}
      />
    </Tela>
  );
}

const estilos = StyleSheet.create({
  foto: {
    width: '100%',
    height: 240,
    borderRadius: 16,
    backgroundColor: Cores.fundoElemento,
  },
});
