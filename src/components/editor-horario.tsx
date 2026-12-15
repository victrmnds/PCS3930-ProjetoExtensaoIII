// Editor de um horário (RF04): hora, recorrência, começo e duração.
// Tudo com botões grandes (− e +, atalhos), sem rodinhas nem teclado.

import { View } from 'react-native';

import { Ajuste, GrupoOpcoes, Opcao } from '@/components/controles';
import { Texto } from '@/components/ui';
import { Espaco } from '@/constants/tema';
import {
  HORAS_COMUNS,
  INTERVALOS_COMUNS,
  INTERVALO_MAXIMO,
  INTERVALO_MINIMO,
  NOMES_DIAS,
  NOMES_DIAS_CURTOS,
  duracaoEmDias,
  fimPorDuracao,
  formatarData,
  formatarHora,
  hojeLocal,
  horaPorExtenso,
  somarDias,
  somarMinutos,
  type DadosHorario,
  type Recorrencia,
} from '@/domain/horarios';

const PASSO_MINUTOS = 5;
const DURACOES_COMUNS = [7, 10, 14, 30];

const OPCOES_RECORRENCIA: { valor: Recorrencia; titulo: string }[] = [
  { valor: 'diaria', titulo: 'Todo dia' },
  { valor: 'dias_semana', titulo: 'Alguns dias da semana' },
  { valor: 'intervalo_horas', titulo: 'A cada tantas horas' },
];

type Props = {
  valor: DadosHorario;
  onChange: (valor: DadosHorario) => void;
};

function textoHoras(n: number) {
  return n === 1 ? '1 hora' : `${n} horas`;
}

function textoDias(n: number) {
  return n === 1 ? '1 dia' : `${n} dias`;
}

export function EditorHorario({ valor, onChange }: Props) {
  const hoje = hojeLocal();
  const mudar = (parcial: Partial<DadosHorario>) => onChange({ ...valor, ...parcial });
  const intervalo = valor.recorrencia === 'intervalo_horas';
  const duracao = duracaoEmDias(valor);

  function alternarDia(dia: number) {
    const dias = valor.diasSemana.includes(dia)
      ? valor.diasSemana.filter((d) => d !== dia)
      : [...valor.diasSemana, dia].sort((a, b) => a - b);
    mudar({ diasSemana: dias });
  }

  function mudarInicio(novoInicio: string) {
    // Mantém a mesma duração quando o começo muda.
    mudar({ dataInicio: novoInicio, dataFim: duracao ? fimPorDuracao(novoInicio, duracao) : null });
  }

  return (
    <View style={{ gap: Espaco.cinco }}>
      {/* Hora */}
      <View style={{ gap: Espaco.tres }}>
        <Texto tipo="destaque" negrito>
          {intervalo ? 'Hora da primeira dose' : 'Hora'}
        </Texto>
        <Ajuste
          valor={formatarHora(valor.minutos)}
          valorFalado={`Hora: ${horaPorExtenso(valor.minutos)}`}
          menos={{ titulo: '− 1 h', rotulo: 'Uma hora mais cedo', onPress: () => mudar({ minutos: somarMinutos(valor.minutos, -60) }) }}
          mais={{ titulo: '+ 1 h', rotulo: 'Uma hora mais tarde', onPress: () => mudar({ minutos: somarMinutos(valor.minutos, 60) }) }}
        />
        <Ajuste
          valor=""
          valorFalado={`Minutos: ${valor.minutos % 60}`}
          menos={{
            titulo: `− ${PASSO_MINUTOS} min`,
            rotulo: `${PASSO_MINUTOS} minutos mais cedo`,
            onPress: () => mudar({ minutos: somarMinutos(valor.minutos, -PASSO_MINUTOS) }),
          }}
          mais={{
            titulo: `+ ${PASSO_MINUTOS} min`,
            rotulo: `${PASSO_MINUTOS} minutos mais tarde`,
            onPress: () => mudar({ minutos: somarMinutos(valor.minutos, PASSO_MINUTOS) }),
          }}
        />
        <GrupoOpcoes rotulo="Horas mais comuns">
          {HORAS_COMUNS.map((minutos) => (
            <Opcao
              key={minutos}
              titulo={formatarHora(minutos)}
              rotulo={horaPorExtenso(minutos)}
              selecionada={valor.minutos === minutos}
              onPress={() => mudar({ minutos })}
            />
          ))}
        </GrupoOpcoes>
      </View>

      {/* Recorrência */}
      <View style={{ gap: Espaco.tres }}>
        <Texto tipo="destaque" negrito>
          Quando repetir
        </Texto>
        <GrupoOpcoes rotulo="Quando repetir">
          {OPCOES_RECORRENCIA.map((opcao) => (
            <Opcao
              key={opcao.valor}
              titulo={opcao.titulo}
              selecionada={valor.recorrencia === opcao.valor}
              onPress={() => mudar({ recorrencia: opcao.valor })}
            />
          ))}
        </GrupoOpcoes>

        {valor.recorrencia === 'dias_semana' ? (
          <>
            <Texto>Em quais dias?</Texto>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Espaco.dois }}>
              {NOMES_DIAS_CURTOS.map((nome, dia) => (
                <Opcao
                  key={nome}
                  tipo="checkbox"
                  titulo={nome}
                  rotulo={NOMES_DIAS[dia]}
                  selecionada={valor.diasSemana.includes(dia)}
                  onPress={() => alternarDia(dia)}
                />
              ))}
            </View>
            {valor.diasSemana.length === 0 ? <Texto cor="erro">Escolha pelo menos um dia.</Texto> : null}
          </>
        ) : null}

        {intervalo ? (
          <>
            <Texto>De quantas em quantas horas?</Texto>
            <Ajuste
              valor={textoHoras(valor.intervaloHoras)}
              valorFalado={`A cada ${textoHoras(valor.intervaloHoras)}`}
              menos={{
                titulo: '−',
                rotulo: 'Uma hora a menos',
                desabilitado: valor.intervaloHoras <= INTERVALO_MINIMO,
                onPress: () => mudar({ intervaloHoras: Math.max(INTERVALO_MINIMO, valor.intervaloHoras - 1) }),
              }}
              mais={{
                titulo: '+',
                rotulo: 'Uma hora a mais',
                desabilitado: valor.intervaloHoras >= INTERVALO_MAXIMO,
                onPress: () => mudar({ intervaloHoras: Math.min(INTERVALO_MAXIMO, valor.intervaloHoras + 1) }),
              }}
            />
            <GrupoOpcoes rotulo="Intervalos mais comuns">
              {INTERVALOS_COMUNS.map((horas) => (
                <Opcao
                  key={horas}
                  titulo={`${horas} em ${horas} h`}
                  rotulo={`A cada ${horas} horas`}
                  selecionada={valor.intervaloHoras === horas}
                  onPress={() => mudar({ intervaloHoras: horas })}
                />
              ))}
            </GrupoOpcoes>
          </>
        ) : null}
      </View>

      {/* Começo */}
      <View style={{ gap: Espaco.tres }}>
        <Texto tipo="destaque" negrito>
          Começa
        </Texto>
        <Ajuste
          valor={formatarData(valor.dataInicio, hoje)}
          valorFalado={`Começa ${formatarData(valor.dataInicio, hoje)}`}
          menos={{
            titulo: '− 1 dia',
            rotulo: 'Um dia antes',
            desabilitado: valor.dataInicio <= hoje,
            onPress: () => mudarInicio(somarDias(valor.dataInicio, -1)),
          }}
          mais={{ titulo: '+ 1 dia', rotulo: 'Um dia depois', onPress: () => mudarInicio(somarDias(valor.dataInicio, 1)) }}
        />
      </View>

      {/* Duração */}
      <View style={{ gap: Espaco.tres }}>
        <Texto tipo="destaque" negrito>
          Por quanto tempo
        </Texto>
        <GrupoOpcoes rotulo="Por quanto tempo">
          <Opcao titulo="Sem data para acabar" selecionada={!duracao} onPress={() => mudar({ dataFim: null })} />
          <Opcao
            titulo="Por alguns dias"
            selecionada={!!duracao}
            onPress={() => mudar({ dataFim: duracao ? valor.dataFim : fimPorDuracao(valor.dataInicio, 7) })}
          />
        </GrupoOpcoes>
        {duracao ? (
          <>
            <Ajuste
              valor={textoDias(duracao)}
              valorFalado={`Por ${textoDias(duracao)}`}
              menos={{
                titulo: '−',
                rotulo: 'Um dia a menos',
                desabilitado: duracao <= 1,
                onPress: () => mudar({ dataFim: fimPorDuracao(valor.dataInicio, duracao - 1) }),
              }}
              mais={{
                titulo: '+',
                rotulo: 'Um dia a mais',
                onPress: () => mudar({ dataFim: fimPorDuracao(valor.dataInicio, duracao + 1) }),
              }}
            />
            <GrupoOpcoes rotulo="Durações mais comuns">
              {DURACOES_COMUNS.map((dias) => (
                <Opcao
                  key={dias}
                  titulo={textoDias(dias)}
                  selecionada={duracao === dias}
                  onPress={() => mudar({ dataFim: fimPorDuracao(valor.dataInicio, dias) })}
                />
              ))}
            </GrupoOpcoes>
            {valor.dataFim ? (
              <Texto cor="textoSecundario">Último dia: {formatarData(valor.dataFim, hoje)}</Texto>
            ) : null}
          </>
        ) : null}
      </View>
    </View>
  );
}
