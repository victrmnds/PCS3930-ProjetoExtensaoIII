# Tomei

App de controle de remédios para idosos, com lembretes progressivos, confirmação por foto e acompanhamento por um responsável. Projeto do grupo G4 de PCS3930 (Poli-USP), com supervisão do Prof. Reginaldo Arakaki.

A especificação está em [Documentação do Projeto — Controle de Rotina para Idosos.pdf](<Documentação do Projeto — Controle de Rotina para Idosos.pdf>).

## Como rodar

Requisitos: Node 20+ e, para o banco local, [Docker Desktop](https://www.docker.com/products/docker-desktop/).

```bash
npm install
cp .env.example .env
```

### Opção 1: banco local (recomendado para desenvolver)

```bash
npm run db:start     # sobe o Supabase local e mostra a API URL e a Publishable key
npm run db:reset     # aplica as migrações e cria as contas de teste
```

Coloque a API URL e a Publishable key no `.env`. Depois:

```bash
npm run web          # no navegador
npm start            # no celular, pelo app Expo Go (leia o QR code)
```

Contas de teste: `idoso@tomei.test` e `responsavel@tomei.test`, senha `tomei123`.

### Opção 2: projeto Supabase na nuvem

1. Crie um projeto em [supabase.com](https://supabase.com) (o plano gratuito basta).
2. `npx supabase login` e `npx supabase link --project-ref <id-do-projeto>`.
3. `npx supabase db push --remote` para aplicar as migrações (sem `--remote`, a CLI tenta o banco local).
4. Em *Project Settings > API Keys*, copie a URL e a Publishable key para o `.env`.
5. Para testes em grupo, considere desligar *Confirm email* em *Authentication > Sign In / Providers*.

## Verificação

```bash
npm run verificar    # typecheck + lint + testes das regras do banco
```

Os testes do banco (`supabase/tests/`) rodam as migrações num Postgres em memória (PGlite) e verificam as regras de acesso, a geração de doses e a regra da dose perdida, sem precisar de Docker.

## Estrutura

Veja [CLAUDE.md](CLAUDE.md) para a arquitetura, as regras do banco, as convenções de acessibilidade e os próximos passos.
