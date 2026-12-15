// Configurações da própria conta, nos dois perfis: tamanho da letra (RNF01)
// e, para o idoso, o tempo entre os avisos do lembrete (RN01).
// A escolha vale na hora: não há botão de salvar.

import { useState } from 'react';

import { GrupoOpcoes, Opcao } from '@/components/controles';
import { Botao, Tela, Texto } from '@/components/ui';
import { EscalaFonte, type TamanhoFonte } from '@/constants/tema';
import { OPCOES_MINUTOS_POR_ETAPA, salvarConfiguracoes, type Configuracoes } from '@/lib/configuracoes';
import { voltarOu } from '@/lib/navegacao';
import { useSessao } from '@/lib/sessao';

const NOMES_TAMANHO: Record<TamanhoFonte, string> = {
  normal: 'Normal',
  grande: 'Grande',
  muito_grande: 'Muito grande',
};

export function TelaConfiguracoes() {
  const { usuario, recarregar } = useSessao();
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  if (!usuario) return null;
  const idoso = usuario.perfil === 'idoso';
  const tamanhoAtual = usuario.tamanho_fonte in EscalaFonte ? (usuario.tamanho_fonte as TamanhoFonte) : 'grande';

  async function mudar(mudancas: Configuracoes) {
    if (!usuario || salvando) return;
    setSalvando(true);
    setMensagem(null);
    const resultado = await salvarConfiguracoes(usuario.id, mudancas);
    if (resultado.ok) await recarregar();
    else setMensagem(resultado.mensagem);
    setSalvando(false);
  }

  return (
    <Tela>
      <Texto tipo="titulo">Configurações</Texto>

      <Texto negrito>Tamanho da letra</Texto>
      <GrupoOpcoes rotulo="Tamanho da letra">
        {(Object.keys(NOMES_TAMANHO) as TamanhoFonte[]).map((tamanho) => (
          <Opcao
            key={tamanho}
            titulo={NOMES_TAMANHO[tamanho]}
            selecionada={tamanhoAtual === tamanho}
            onPress={() => mudar({ tamanho_fonte: tamanho })}
          />
        ))}
      </GrupoOpcoes>

      {idoso ? (
        <>
          <Texto negrito>Tempo entre os avisos</Texto>
          <Texto cor="textoSecundario">
            Se você não responder, o aviso do remédio toca de novo depois deste tempo. Depois do terceiro aviso, quem
            acompanha você fica sabendo.
          </Texto>
          <GrupoOpcoes rotulo="Tempo entre os avisos">
            {OPCOES_MINUTOS_POR_ETAPA.map((minutos) => (
              <Opcao
                key={minutos}
                titulo={`${minutos} minutos`}
                selecionada={usuario.minutos_por_etapa === minutos}
                onPress={() => mudar({ minutos_por_etapa: minutos })}
              />
            ))}
          </GrupoOpcoes>
        </>
      ) : null}

      {mensagem ? (
        <Texto cor="erro" role="alert">
          {mensagem}
        </Texto>
      ) : null}

      <Botao titulo="Voltar" variante="secundario" onPress={() => voltarOu('/')} />
    </Tela>
  );
}
