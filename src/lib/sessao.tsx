import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { createContext, use, useEffect, useState, type PropsWithChildren } from 'react';

import { supabase } from '@/lib/supabase';
import type { Enum, Tabela } from '@/types/database';

type DadosCadastro = {
  nome: string;
  email: string;
  senha: string;
  perfil: Enum<'perfil_usuario'>;
  consentimento: boolean;
};

type Sessao = {
  /** true até sabermos se há alguém logado e qual é o perfil. */
  carregando: boolean;
  sessao: Session | null;
  usuario: Tabela<'usuarios'> | null;
  /** Estas três devolvem uma mensagem para mostrar na tela, ou null se deu certo. */
  entrar:(email: string, senha: string) => Promise<string | null>;
  criarConta: (dados: DadosCadastro) => Promise<string | null>;
  sair: () => Promise<void>;
  /** Busca de novo o perfil no servidor (ex.: depois de mudar o tamanho da fonte). */
  recarregar: () => Promise<void>;
};

const SessaoContext = createContext<Sessao | null>(null);

export function useSessao() {
  const valor = use(SessaoContext);
  if (!valor) {
    throw new Error('useSessao precisa estar dentro de <SessaoProvider />');
  }
  return valor;
}

const CHAVE_USUARIO = 'tomei:usuario';

/**
 * Busca o perfil no servidor e guarda uma cópia no aparelho: sem internet, o
 * app ainda abre na área certa (RNF03).
 */
async function buscarUsuario(id: string): Promise<Tabela<'usuarios'> | null> {
  const { data, error } = await supabase.from('usuarios').select('*').eq('id', id).maybeSingle();
  if (!error) {
    if (data) await AsyncStorage.setItem(CHAVE_USUARIO, JSON.stringify(data));
    return data;
  }
  const guardado = await AsyncStorage.getItem(CHAVE_USUARIO);
  const usuario = guardado ? (JSON.parse(guardado) as Tabela<'usuarios'>) : null;
  return usuario?.id === id ? usuario : null;
}

/** Mensagens curtas e sem termos técnicos (RNF08). */
function mensagemDeErro(mensagem: string) {
  if (/invalid login credentials/i.test(mensagem)) return 'E-mail ou senha errados.';
  if (/already registered/i.test(mensagem)) return 'Já existe uma conta com este e-mail.';
  if (/password/i.test(mensagem)) return 'A senha precisa ter pelo menos 6 letras ou números.';
  if (/network|fetch/i.test(mensagem)) return 'Sem internet. Tente de novo daqui a pouco.';
  return 'Não deu certo. Tente de novo.';
}

export function SessaoProvider({ children }: PropsWithChildren) {
  const [carregando, setCarregando] = useState(true);
  const [sessao, setSessao] = useState<Session | null>(null);
  const [usuario, setUsuario] = useState<Tabela<'usuarios'> | null>(null);

  useEffect(() => {
    let ativo = true;

    async function aplicar(nova: Session | null) {
      const perfil = nova ? await buscarUsuario(nova.user.id) : null;
      if (!ativo) return;
      setSessao(nova);
      setUsuario(perfil);
      setCarregando(false);
    }

    supabase.auth.getSession().then(({ data }) => aplicar(data.session));

    const { data } = supabase.auth.onAuthStateChange((evento, nova) => {
      // Não chamar o Supabase direto aqui dentro: adiar evita travar o cliente.
      if (evento === 'TOKEN_REFRESHED') {
        setSessao(nova);
        return;
      }
      setTimeout(() => aplicar(nova), 0);
    });

    return () => {
      ativo = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const valor: Sessao = {
    carregando,
    sessao,
    usuario,
    async entrar(email, senha) {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: senha });
      return error ? mensagemDeErro(error.message) : null;
    },
    async criarConta({ nome, email, senha, perfil, consentimento }) {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password: senha,
        options: { data: { nome: nome.trim(), perfil, consentimento } },
      });
      if (error) return mensagemDeErro(error.message);
      // Projeto com confirmação de e-mail ligada: ainda não há sessão.
      if (!data.session) return 'Enviamos um link para o seu e-mail. Abra o link e depois entre.';
      return null;
    },
    async sair() {
      await supabase.auth.signOut();
      await AsyncStorage.removeItem(CHAVE_USUARIO);
    },
    async recarregar() {
      if (sessao) setUsuario(await buscarUsuario(sessao.user.id));
    },
  };

  return <SessaoContext value={valor}>{children}</SessaoContext>;
}
