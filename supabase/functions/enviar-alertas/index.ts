// Edge Function: envia por push os alertas de remédio não tomado (RN04, RF11).
//
// Quem chama: o pg_cron, a cada minuto (migração *_agendamentos_push.sql), com
// a chave secreta do projeto no cabeçalho "apikey". verify_jwt fica desligado
// (supabase/config.jsonc) e a própria função confere a chave.
//
// O que faz:
//   1. public.reservar_alertas_para_push() marca até 100 alertas como enviados
//      e devolve nome do idoso, horário e tokens dos aparelhos do responsável;
//   2. manda as mensagens pela Expo Push API (até 100 por requisição);
//   3. apaga de "dispositivos" os tokens que o Expo diz não existirem mais;
//   4. se a Expo Push API falhar por completo, desmarca os alertas para tentar
//      de novo no minuto seguinte.
//
// Segredos: SUPABASE_URL e SUPABASE_SECRET_KEYS já existem no ambiente da
// função. EXPO_ACCESS_TOKEN é opcional (só se o "enhanced push security" do
// Expo estiver ligado): `npx supabase secrets set EXPO_ACCESS_TOKEN=...`.
//
// Deploy: `npx supabase functions deploy enviar-alertas` (ver CLAUDE.md).

import { createClient } from 'npm:@supabase/supabase-js@2';

const URL_EXPO_PUSH = 'https://exp.host/--/api/v2/push/send';
const MAXIMO_POR_REQUISICAO = 100;
/** Mesmo canal criado pelo app no Android (src/lib/push.ts, CANAL_ALERTAS). */
const CANAL_ANDROID = 'alertas';

type AlertaReservado = {
  alerta_id: string;
  dose_id: string;
  idoso_id: string;
  responsavel_id: string;
  idoso_nome: string;
  remedio_nome: string;
  hora_prevista: string;
  tokens: string[];
};

type MensagemExpo = {
  to: string;
  title: string;
  body: string;
  data: Record<string, string>;
  sound: 'default';
  priority: 'high';
  channelId: string;
};

type TicketExpo = { status: 'ok'; id: string } | { status: 'error'; message: string; details?: { error?: string } };

/** Chaves secretas do projeto: as novas (sb_secret_...) e a service_role antiga. */
function chavesSecretas(): string[] {
  const chaves: string[] = [];
  const novas = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (novas) {
    try {
      chaves.push(...Object.values(JSON.parse(novas) as Record<string, string>));
    } catch {
      // formato inesperado: segue com a chave antiga, se houver
    }
  }
  const antiga = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (antiga) chaves.push(antiga);
  return chaves.filter(Boolean);
}

function iguais(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diferenca = 0;
  for (let i = 0; i < a.length; i++) diferenca |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diferenca === 0;
}

function chamadaAutorizada(req: Request, chaves: string[]) {
  const apikey = req.headers.get('apikey') ?? '';
  const bearer = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  return chaves.some((chave) => (apikey && iguais(apikey, chave)) || (bearer && iguais(bearer, chave)));
}

/** Texto curto, sem o nome do remédio: a mensagem aparece na tela bloqueada. */
function montarMensagens(alerta: AlertaReservado): MensagemExpo[] {
  return alerta.tokens.map((token) => ({
    to: token,
    title: `${alerta.idoso_nome} não confirmou o remédio das ${alerta.hora_prevista}`,
    body: 'Toque para ver no Tomei.',
    data: { tipo: 'alerta', alertaId: alerta.alerta_id, doseId: alerta.dose_id, idosoId: alerta.idoso_id },
    sound: 'default',
    priority: 'high',
    channelId: CANAL_ANDROID,
  }));
}

async function enviarLote(mensagens: MensagemExpo[]): Promise<TicketExpo[] | null> {
  const cabecalhos: Record<string, string> = {
    accept: 'application/json',
    'content-type': 'application/json',
  };
  const tokenExpo = Deno.env.get('EXPO_ACCESS_TOKEN');
  if (tokenExpo) cabecalhos.authorization = `Bearer ${tokenExpo}`;

  try {
    const resposta = await fetch(URL_EXPO_PUSH, {
      method: 'POST',
      headers: cabecalhos,
      body: JSON.stringify(mensagens),
    });
    if (!resposta.ok) {
      console.error('Expo Push API respondeu', resposta.status, await resposta.text());
      return null;
    }
    const corpo = (await resposta.json()) as { data?: TicketExpo[] };
    return corpo.data ?? null;
  } catch (erro) {
    console.error('Falha ao chamar a Expo Push API', erro);
    return null;
  }
}

Deno.serve(async (req) => {
  const chaves = chavesSecretas();
  if (!chamadaAutorizada(req, chaves)) {
    return Response.json({ erro: 'não autorizado' }, { status: 401 });
  }

  const url = Deno.env.get('SUPABASE_URL');
  if (!url || chaves.length === 0) {
    return Response.json({ erro: 'faltam SUPABASE_URL ou a chave secreta' }, { status: 500 });
  }
  const admin = createClient(url, chaves[0], { auth: { persistSession: false } });

  const { data, error } = await admin.rpc('reservar_alertas_para_push', { p_limite: 100 });
  if (error) {
    console.error('reservar_alertas_para_push falhou', error);
    return Response.json({ erro: error.message }, { status: 500 });
  }
  const alertas = (data ?? []) as AlertaReservado[];

  // Cada mensagem lembra de qual alerta veio, para tratar o resultado.
  const fila = alertas.flatMap((alerta) => montarMensagens(alerta).map((mensagem) => ({ alerta, mensagem })));

  const alertasEntregues = new Set<string>();
  const alertasComFalha = new Set<string>();
  const tokensInvalidos = new Set<string>();

  for (let i = 0; i < fila.length; i += MAXIMO_POR_REQUISICAO) {
    const lote = fila.slice(i, i + MAXIMO_POR_REQUISICAO);
    const tickets = await enviarLote(lote.map((item) => item.mensagem));
    if (!tickets) {
      for (const item of lote) alertasComFalha.add(item.alerta.alerta_id);
      continue;
    }
    tickets.forEach((ticket, j) => {
      const item = lote[j];
      if (!item) return;
      if (ticket.status === 'ok') {
        alertasEntregues.add(item.alerta.alerta_id);
      } else if (ticket.details?.error === 'DeviceNotRegistered') {
        tokensInvalidos.add(item.mensagem.to);
      } else {
        console.warn('Push recusado', item.mensagem.to, ticket.message);
      }
    });
  }

  // Tenta de novo só os alertas que não chegaram a nenhum aparelho.
  const paraTentarDeNovo = [...alertasComFalha].filter((id) => !alertasEntregues.has(id));
  if (paraTentarDeNovo.length) {
    const { error: erroDesfazer } = await admin
      .from('alertas')
      .update({ push_enviado_em: null })
      .in('id', paraTentarDeNovo);
    if (erroDesfazer) console.error('Não desmarcou alertas para nova tentativa', erroDesfazer);
  }

  if (tokensInvalidos.size) {
    const { error: erroTokens } = await admin
      .from('dispositivos')
      .delete()
      .in('expo_push_token', [...tokensInvalidos]);
    if (erroTokens) console.error('Não apagou tokens inválidos', erroTokens);
  }

  return Response.json({
    alertas: alertas.length,
    mensagens: fila.length,
    entregues: alertasEntregues.size,
    tentarDeNovo: paraTentarDeNovo.length,
    tokensApagados: tokensInvalidos.size,
  });
});
