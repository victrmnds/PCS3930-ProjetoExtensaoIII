import { router } from 'expo-router';
import { useState } from 'react';

import { Botao, Campo, Tela, Texto } from '@/components/ui';
import { useSessao } from '@/lib/sessao';

export default function Entrar() {
  const { entrar } = useSessao();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function aoEntrar() {
    setEnviando(true);
    setErro(await entrar(email, senha));
    setEnviando(false);
  }

  return (
    <Tela centralizar>
      <Texto tipo="titulo">Tomei</Texto>
      <Texto cor="textoSecundario">Seus remédios na hora certa.</Texto>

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
        rotulo="Senha"
        value={senha}
        onChangeText={setSenha}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        erro={erro}
      />

      <Botao titulo="Entrar" onPress={aoEntrar} carregando={enviando} desabilitado={!email || !senha} />
      <Botao titulo="Criar conta" variante="secundario" onPress={() => router.push('/criar-conta')} />
    </Tela>
  );
}
