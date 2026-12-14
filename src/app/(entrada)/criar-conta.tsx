import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Botao, Campo, Tela, Texto } from '@/components/ui';
import { AlturaToque, Cores, Espaco } from '@/constants/tema';
import { useSessao } from '@/lib/sessao';
import type { Enum } from '@/types/database';

type Perfil = Enum<'perfil_usuario'>;

const OPCOES: { perfil: Perfil; titulo: string; descricao: string }[] = [
  { perfil: 'idoso', titulo: 'Eu tomo os remédios', descricao: 'Ou cuido de quem toma, neste celular.' },
  { perfil: 'responsavel', titulo: 'Eu acompanho alguém', descricao: 'Vejo se os remédios foram tomados.' },
];

export default function CriarConta() {
  const { criarConta } = useSessao();
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [consentimento, setConsentimento] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const pronto = perfil && nome.trim() && email.trim() && senha.length >= 6 && consentimento;

  async function aoCriar() {
    if (!perfil) return;
    setEnviando(true);
    setMensagem(await criarConta({ nome, email, senha, perfil, consentimento }));
    setEnviando(false);
  }

  return (
    <Tela>
      <Texto tipo="titulo">Criar conta</Texto>

      <View style={{ gap: Espaco.tres }} role="radiogroup" accessibilityLabel="Como você vai usar o Tomei?">
        <Texto negrito>Como você vai usar o Tomei?</Texto>
        {OPCOES.map((opcao) => {
          const escolhida = perfil === opcao.perfil;
          return (
            <Pressable
              key={opcao.perfil}
              role="radio"
              accessibilityState={{ checked: escolhida }}
              onPress={() => setPerfil(opcao.perfil)}
              style={[estilos.opcao, escolhida && estilos.opcaoEscolhida]}>
              <Texto tipo="destaque" negrito cor={escolhida ? 'primaria' : 'texto'}>
                {escolhida ? '● ' : '○ '}
                {opcao.titulo}
              </Texto>
              <Texto tipo="pequeno" cor="textoSecundario">
                {opcao.descricao}
              </Texto>
            </Pressable>
          );
        })}
      </View>

      <Campo rotulo="Seu nome" value={nome} onChangeText={setNome} autoComplete="name" textContentType="name" />
      <Campo
        rotulo="E-mail"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
      />
      <Campo
        rotulo="Senha (pelo menos 6 letras ou números)"
        value={senha}
        onChangeText={setSenha}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
      />

      {/* RNF05 / LGPD: consentimento explícito antes de guardar dados de saúde */}
      <Pressable
        role="checkbox"
        accessibilityState={{ checked: consentimento }}
        onPress={() => setConsentimento((v) => !v)}
        style={estilos.consentimento}>
        <Texto tipo="destaque" cor="primaria">
          {consentimento ? '☑' : '☐'}
        </Texto>
        <Texto style={{ flex: 1 }}>
          Concordo que o Tomei guarde meus remédios, horários e fotos. Só eu e as pessoas que eu ligar à
          minha conta podemos ver.
        </Texto>
      </Pressable>

      {mensagem ? (
        <Texto role="alert" cor="alerta">
          {mensagem}
        </Texto>
      ) : null}

      <Botao titulo="Criar conta" onPress={aoCriar} carregando={enviando} desabilitado={!pronto} />
      <Botao titulo="Já tenho conta" variante="secundario" onPress={() => router.back()} />
    </Tela>
  );
}

const estilos = StyleSheet.create({
  opcao: {
    minHeight: AlturaToque,
    borderWidth: 2,
    borderColor: Cores.borda,
    borderRadius: 16,
    padding: Espaco.tres,
    gap: Espaco.um,
  },
  opcaoEscolhida: {
    borderWidth: 4,
    borderColor: Cores.primaria,
    backgroundColor: Cores.fundoElemento,
  },
  consentimento: {
    flexDirection: 'row',
    gap: Espaco.tres,
    alignItems: 'flex-start',
    minHeight: AlturaToque,
  },
});
