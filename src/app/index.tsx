import { Redirect } from 'expo-router';

import { useSessao } from '@/lib/sessao';

/** Porta de entrada: manda cada pessoa para a área do seu perfil. */
export default function Index() {
  const { carregando, sessao, usuario } = useSessao();

  if (carregando) return null;
  if (!sessao) return <Redirect href="/entrar" />;
  if (usuario?.perfil === 'idoso') return <Redirect href="/hoje" />;
  if (usuario?.perfil === 'responsavel') return <Redirect href="/painel" />;
  return <Redirect href="/sem-perfil" />;
}
