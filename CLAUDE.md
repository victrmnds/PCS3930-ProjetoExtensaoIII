# Tomei — controle de remédios para idosos

App do grupo G4 (PCS3930, Poli-USP). O idoso recebe lembretes progressivos e confirma a tomada com uma foto; um responsável acompanha à distância. A especificação completa está em `Documentação do Projeto — Controle de Rotina para Idosos.pdf`. Os IDs RFxx, RNFxx e RNxx citados no código vêm dela; cite o ID ao implementar ou mudar uma regra.

@AGENTS.md

## Stack

- **App**: Expo SDK 58 + React Native + TypeScript (strict), Expo Router com rotas em `src/app/`. Um só app com dois perfis; a área do responsável também roda na web (`npm run web`).
- **Backend**: Supabase (Postgres + RLS, Auth, Storage, pg_cron). Tudo em `supabase/migrations/`.
- **Idioma**: interface, nomes de domínio (tabelas, colunas, tipos, componentes, funções) e comentários em português. Nomes de bibliotecas e APIs ficam como são.

## Comandos

```bash
npm run web            # app no navegador (precisa de .env)
npm start              # Expo Go no celular (QR code)
npm run verificar      # typecheck + lint + testes do banco; rode antes de dar algo por pronto
npm run test:db        # só os testes do banco (PGlite em memória, sem Docker)
npm run db:start       # Supabase local (precisa de Docker Desktop)
npm run db:reset       # recria o banco local com migrações + supabase/seed.sql
npm run db:types       # regenera src/types/database.ts a partir do projeto na nuvem
npx supabase db push --remote   # aplica migrações novas no projeto na nuvem
npx supabase migration new <nome_em_snake_case>   # nova migração
```

Contas do seed (só banco local): `idoso@tomei.test` e `responsavel@tomei.test`, senha `tomei123`.

## Estrutura

```
src/app/              rotas (Expo Router)
  _layout.tsx         sessão + Stack.Protected por perfil
  index.tsx           redireciona para a área do perfil
  (entrada)/          entrar, criar-conta (sem login)
  (idoso)/            área do idoso/cuidador: hoje, acompanhantes
  (responsavel)/      área do responsável: painel, vincular
    idoso/[idosoId]/  pessoa acompanhada: hoje, historico, dose/[doseId] (frente C) e remedios (frente A); sem _layout
src/components/ui.tsx Texto, Botao, Campo, Tela — componentes acessíveis
src/components/tela-*.tsx telas usadas pelos dois perfis (rotas diferentes, mesmo componente)
src/components/acompanhamento.tsx resumo do dia e cartão de dose das telas do responsável
src/constants/tema.ts cores, fontes, espaçamentos, altura mínima de toque
src/domain/           regras de negócio puras (sem React, sem Supabase)
src/lib/supabase.ts   cliente tipado + caminhos das fotos
src/lib/sessao.tsx    SessaoProvider / useSessao: login, cadastro, perfil
src/lib/acompanhamento.ts doses de hoje, histórico, detalhe com foto e alertas do responsável
src/lib/push.ts       permissão e token de push do responsável (tabela dispositivos)
src/lib/vinculos.ts   dados do vínculo; padrão para src/lib/*: funções que devolvem { ok, valor } ou { ok: false, mensagem } já em português simples
src/types/database.ts tipos gerados do banco (não editar; `npm run db:types`)
src/types/atalhos.ts  Tabela<>, NovaLinha<>, Enum<> sobre os tipos gerados
supabase/migrations/  esquema, RLS, storage, pg_cron
supabase/tests/       testes das regras do banco (node:test + PGlite)
supabase/functions/   Edge Functions (Deno; fora do tsc e do lint do app)
```

## Modelo e regras do banco

Tabelas: `usuarios`, `convites`, `vinculos`, `remedios`, `horarios`, `doses`, `confirmacoes`, `alertas`, `dispositivos`. O modelo segue a seção 9 da documentação.

- **Acesso (RN07)**: tudo passa por RLS. O idoso e os responsáveis com vínculo ativo acessam os dados do idoso (`public.pode_acessar_idoso`). O papel `anon` não acessa nada. O cuidador usa a conta do idoso, então não existe perfil "cuidador".
- **Vínculo (RF02)**: só por código, via `gerar_convite()` e `aceitar_convite(codigo)`. Qualquer um dos dois perfis gera o código. Desfazer é `update vinculos set ativo = false`. Reativar exige um código novo.
- **Doses**: o servidor gera as doses das próximas 48 h a partir dos horários (`gerar_doses_internas`, de hora em hora pelo pg_cron, e ao criar ou alterar horário/remédio). O app chama `rpc('gerar_doses', { p_idoso })`. A chave `(horario_id, previsto_para)` torna a geração idempotente. O app também pode inserir doses com um id gerado no aparelho (modo offline).
- **Status (RN06)**: o app só alterna `pendente` ↔ `atrasada` e atualiza `etapa_atual`, `adiamentos` e `adiado_ate`. Status `tomada` vem de inserir em `confirmacoes` (gatilho). Status `perdida` vem de `marcar_doses_perdidas()` (pg_cron, a cada minuto), que também cria os `alertas`. Uma dose perdida confirmada depois vira `tomada_com_atraso` (RN05).
- **Excluir = arquivar**: `remedios.arquivado_em` ou `horarios.ativo = false`. A exclusão real de um horário com histórico é bloqueada pela chave estrangeira, de propósito.
- **Fotos**: bucket privado `fotos`. Use `caminhoFoto.remedio(...)` e `caminhoFoto.dose(...)` de `src/lib/supabase.ts`. Foto de dose só o idoso envia, e ninguém altera nem apaga. Para exibir, use `createSignedUrl` (o bucket não é público).

### Ao mexer no banco

1. **Nunca edite uma migração que já foi aplicada** num projeto Supabase compartilhado: crie uma nova. Enquanto nenhuma foi aplicada fora da máquina de alguém, ajustar as atuais é aceitável.
2. Toda tabela nova precisa de `enable row level security`, de políticas `to authenticated` e de testes em `supabase/tests/banco.test.mjs`, cobrindo quem pode e quem não pode.
3. O Supabase dá `execute` a `anon` em toda função nova. Em cada função, faça `revoke execute ... from public, anon` e conceda só o necessário.
4. Funções `security definer` sempre com `set search_path = ''` e nomes qualificados (`public.tabela`).
5. Nas políticas, use `(select auth.uid())`, não `auth.uid()` direto (desempenho).
6. Depois de aplicar uma migração no projeto (`npx supabase db push --remote`), rode `npm run db:types` (ou `npm run db:types:local` com o banco local) e commite o `src/types/database.ts` gerado. Não edite esse arquivo à mão.
7. A migração `*_agendamentos.sql` (pg_cron) não roda no PGlite. Teste as funções que ela chama diretamente.

## Acessibilidade e linguagem (RNF01, RNF02, RNF08)

- Use sempre `Texto`, `Botao`, `Campo` e `Tela` de `src/components/ui.tsx`. Não use `Text`, `Pressable` ou `TextInput` soltos nas telas. Esses componentes aplicam o tamanho de fonte escolhido pelo usuário (`usuarios.tamanho_fonte`), o contraste e o alvo de toque mínimo de 64 dp.
- Telas do idoso: **no máximo uma ação principal** (`Botao` primário) por tela. Confirmar uma dose a partir da notificação deve levar poucos toques, sem menus.
- Textos curtos, em português simples, sem termos técnicos: "Tomei", "Daqui a pouco", "Não tomado". Nada de "sincronizar", "status" ou "erro 500". Mensagens de erro dizem o que fazer ("Sem internet. Tente de novo daqui a pouco.").
- Todo elemento tocável tem `role` e `accessibilityLabel`, e cartões informativos têm um `accessibilityLabel` que resume o conteúdo (leitor de tela).
- O app **não sugere doses** e não dá orientação médica: só registra o que foi cadastrado.

## Lembretes e offline (RNF03, RNF04) — decisões para implementar

- O escalonamento é feito com **notificações locais agendadas de uma vez** no horário da dose (etapas 1, 2 e 3, a cada `usuarios.minutos_por_etapa`; veja `horariosDasEtapas` em `src/domain/doses.ts`). Elas são canceladas quando a foto é confirmada. Funciona sem internet e com o app fechado.
- O iOS guarda no máximo **64 notificações pendentes**: agende só a janela das próximas ~48 h e reagende ao abrir o app.
- Alarme de verdade (etapa 3, tela cheia, som contínuo) no Android exige biblioteca nativa (por exemplo, Notifee) e **development build**; não funciona no Expo Go. No iOS a etapa 3 vira notificações repetidas. Até lá, use `expo-notifications`.
- Confirmações offline vão para uma fila local (`expo-sqlite`) e são enviadas quando a internet volta. Use o id da dose como chave, e `confirmado_em` com a hora do aparelho.
- Já instalados e configurados no `app.json` (textos de permissão em português): `expo-notifications`, `expo-camera`, `expo-image-picker`, `expo-sqlite`. Use `npx expo install` para adicionar outros (ele resolve versões compatíveis com o SDK 58).

## Push ao responsável (RN04, RF11)

Fluxo: `marcar_doses_perdidas()` (pg_cron, a cada minuto) cria os `alertas` → o pg_cron chama a Edge Function `enviar-alertas` por HTTP (pg_net), só quando há alerta com `push_enviado_em` nulo → a função chama `reservar_alertas_para_push()`, envia pela Expo Push API para os tokens de `dispositivos` e apaga tokens que o Expo diz não existirem (`DeviceNotRegistered`). Se o envio falhar por completo, limpa `push_enviado_em` para tentar no minuto seguinte. Alertas lidos, de vínculo desfeito, sem aparelho ou com mais de 12 h não viram push. A mensagem não traz o nome do remédio (aparece na tela bloqueada).

- App: o Painel pergunta se o responsável quer avisos (explicação antes do pedido do sistema) e guarda o token em `dispositivos`; ao sair, apaga o token do aparelho. Tocar no aviso abre o detalhe da dose. Não funciona na web, em simulador nem no Expo Go do Android: precisa de **development build**.
- `getExpoPushTokenAsync` precisa de `extra.eas.projectId` no `app.json` (`npx eas-cli@latest init`). Sem ele, o Painel simplesmente não oferece os avisos. No Android também são precisas credenciais FCM V1 no EAS; no iOS, conta paga da Apple.
- Função: `supabase/functions/enviar-alertas/index.ts`, `verify_jwt = false` em `supabase/config.jsonc`; ela própria confere a chave secreta no cabeçalho `apikey`. Usa `SUPABASE_URL` e `SUPABASE_SECRET_KEYS`, que o Supabase já fornece. `EXPO_ACCESS_TOKEN` é opcional (só com "enhanced push security" ligado no Expo).
- Deploy (uma vez, por quem administra o projeto na nuvem):
  1. `npx supabase functions deploy enviar-alertas --no-verify-jwt`
  2. No SQL Editor do Supabase, crie os segredos do Vault: `select vault.create_secret('https://<ref>.supabase.co', 'tomei_url_projeto');` e `select vault.create_secret('<sb_secret_...>', 'tomei_chave_secreta');`
  3. `npx supabase db push --remote` (aplica `*_alertas_push.sql` e `*_agendamentos_push.sql`) e depois `npm run db:types`
  4. Opcional: `npx supabase secrets set EXPO_ACCESS_TOKEN=...`
- Conferir: Supabase > Edge Functions > enviar-alertas > Logs; `select * from cron.job_run_details order by start_time desc limit 5;` e `select * from net._http_response order by created desc limit 5;`.

## Estado atual e próximos passos

Pronto: esquema, RLS, storage e pg_cron com testes; login e cadastro com consentimento LGPD; navegação protegida por perfil; tela inicial "Hoje" (idoso), só de leitura; área do responsável (Painel com resumo do dia por pessoa e avisos de remédio não tomado, doses de hoje, histórico de 30 dias, detalhe com foto) e push ao responsável (falta deploy: veja "Push ao responsável"); vínculo por código nos dois perfis ("Quem me acompanha" e "Pessoas que acompanho"), com aviso automático quando a outra pessoa digita o código.

A fazer, em ordem sugerida:
1. Meus remédios + cadastro de remédio com foto e horários (`expo-image-picker`)
2. Lembretes progressivos locais (`expo-notifications`) + "Daqui a pouco" (RN03)
3. Confirmação por foto (`expo-camera`) + fila offline
4. ~~Painel do responsável~~ e 5. ~~Push ao responsável~~: feitos (frente C). Falta: deploy da função, `eas init` e testar o push num development build
6. Configurações: tamanho da fonte, tempos das etapas

Questões em aberto (seção 11 da documentação), que não devem ser decididas no código sem o grupo: foto obrigatória ou opcional (o banco aceita `foto_path` nulo, mas o app exige a foto); tempos de cada etapa (hoje 10 min, configurável); limite de adiamentos (hoje 3); se o alerta ao responsável entra no escopo final. Login hoje é por e-mail e senha; login por telefone/SMS também está em aberto.

Projeto Supabase na nuvem: "Confirm email" está **desligado** para os testes do grupo (o e-mail embutido do Supabase só envia poucos e-mails por hora e o link aponta para `localhost`). Antes da entrega: configurar SMTP próprio (ex.: Resend, Brevo), religar a confirmação e fazer o link abrir o app (`tomei://`). Contas criadas pelo painel do Supabase nascem com perfil `idoso`: crie contas de teste pelo app.

## Trabalho em grupo

- Um branch por funcionalidade e Pull Request para `main`. Rode `npm run verificar` antes de abrir o PR.
- Frentes independentes, que podem andar em paralelo (pessoas ou sessões do Claude em worktrees separados), divididas por funcionalidade e não por camada: **A** remédios (passo 1), **B** lembrete + confirmação + offline (passos 2 e 3), **C** responsável + push (passos 4 e 5). Navegação nova a partir de "Hoje" ou do "Painel" é um ponto de conflito entre frentes: mexa só no botão da sua. Mudanças em `supabase/migrations/`, `src/types/database.ts` e `src/components/ui.tsx` afetam todos: combine antes e faça PRs pequenos.
- Nunca commite `.env` nem chaves. `supabase/seed.sql` é só para o banco local.
