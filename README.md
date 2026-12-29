# 🧰 vs-app-toolkit

<div align="center">

![Python](https://img.shields.io/badge/Python-3-3776AB?style=for-the-badge&logo=python&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![License](https://img.shields.io/badge/Licen%C3%A7a-Propriet%C3%A1ria-lightgrey?style=for-the-badge)

**Gerador de apps satélite do ecossistema VS — cada app já nasce com login do Descontos VIP e acesso restrito a membros ativos.**

</div>

---

## 📋 Sobre

Criar um app novo que usa o **login compartilhado do VS** (Descontos VIP / FCVIP) era repetitivo e
propenso a erro. Este toolkit resolve isso: um **gerador** (`create-vs-app.py`) cria um app
fullstack já plugado — login email+senha e Google (Firebase `descontoss-vip`), JWT próprio, e gate
de membership no frontend **e** no backend.

A base de auth foi extraída do app `financeiro` (validada em produção) e convertida para TypeScript.

> ⚠️ **A arquitetura de identidade da Vitis Souls está em transição.** Em 29/07/2026 ficou decidido
> que o **Meu Ecoo** passa a ser o banco principal de usuários do ecossistema, no lugar do Descontos
> VIP. O gerador continua apontando para o VS de propósito — o Meu Ecoo ainda não valida credencial.
> Leia [`docs/ARQUITETURA-IDENTIDADE.md`](docs/ARQUITETURA-IDENTIDADE.md) **antes de gerar um app novo**.

## 📁 Estrutura

```
vs-app-toolkit/
├── create-vs-app.py     # gerador interativo
├── scripts/
│   └── verificar-producao.cjs   # confere um app no ar: CSP, CORS, tema, abas
├── template/            # esqueleto de um app VS (React+TS / Express+Prisma)
│   ├── src/auth/        # 🔐 módulo de auth frontend (copiável)
│   ├── backend/src/auth/# 🔐 módulo de auth backend (copiável)
│   └── ...              # configs, start_app.py, docs com placeholders
└── docs/
    ├── ARQUITETURA-IDENTIDADE.md  # onde mora o login, hoje e para onde vai
    ├── PADRAO-VISUAL.md           # tema claro/escuro, tokens por papel, guardas (06/11/2026)
    ├── PUBLICAR-MINI-APP.md       # checklist: repo, Railway, Vercel, token no Meu Ecoo, catálogo
    └── PLUGAR-LOGIN-VS.md         # como adicionar auth a um app existente
```

## 🎨 Padrão visual (desde 06/11/2026)

Todo app gerado já nasce no padrão dos Mini Apps do Meu Ecoo: tema claro por padrão e escuro derivado da
própria paleta (seletor Claro / Escuro / Sistema), tokens por papel em `src/index.css`, fonte servida pelo
app, anel de foco global, alvos de 44 px, `Shell` com cabeçalho e abas, "Baixar meus dados" e guardas
automáticas no `npm test` (contraste, cor fixa, foco, texto ≥ 12 px, emoji, movimento). Para dar a cara
do app: [`docs/PADRAO-VISUAL.md`](docs/PADRAO-VISUAL.md).

## 🚀 Como Usar

### Criar um app novo

```bash
python create-vs-app.py
# ou, sem prompts:
python create-vs-app.py --name "Cursos VIP" --slug cursos-vip --port 3002 --dest ../cursos-vip
```

O gerador copia o template, substitui os placeholders (`{{APP_NAME}}`, `{{APP_SLUG}}`,
`{{BACKEND_PORT}}`) e imprime o **checklist de provisionamento** (Railway + Vercel + Firebase).

O projeto gerado inclui uma proteção versionada para repositórios públicos.
Após gerá-lo, rode `./scripts/install-public-repo-guard.sh`: o hook bloqueia
arquivos de ambiente, exportações CSV, backups e possíveis valores de
credenciais; o GitHub Actions executa a mesma verificação contra bypass.

Depois:

```bash
cd ../cursos-vip
python start_app.py        # instala, sobe backend + frontend, abre o navegador
```

### Plugar auth num app existente

Veja [`docs/PLUGAR-LOGIN-VS.md`](docs/PLUGAR-LOGIN-VS.md) — passo a passo para adicionar o módulo de
auth a um app que já existe (ex.: quando ele chega na fase de área de membros).

## 🔐 O que o módulo de auth entrega

- **Backend** (`backend/src/auth/`): `/api/auth/login` (email+senha via VS), `/api/auth/google`
  (Firebase via VS), `/api/auth/me` (restaura sessão), middlewares `requireAuth` e `requireMember`.
  Emite JWT próprio e espelha `isMember`/`memberUntil` no Postgres.
- **Sessão curta** (backend e front): o JWT de acesso dura 30 minutos e um **refresh token rotativo**
  (`/api/auth/refresh`, `/api/auth/logout`; só o hash fica no Postgres, tabela `sessoes_de_renovacao`)
  mantém a pessoa logada por até 30 dias. A renovação reconsulta o Meu Ecoo antes de consumir o token.
  Detalhes em [`docs/PLUGAR-LOGIN-VS.md`](docs/PLUGAR-LOGIN-VS.md#sessão-curta-e-renovação).
- **Avisos de conta** (backend): `POST /api/meuecoo/eventos` recebe do Meu Ecoo a exclusão de conta (anonimiza a
  cópia e encerra as sessões) e a troca de e-mail (a conta passa ao e-mail novo), com o mesmo token de serviço.
  Os logins gravam o id da conta no Meu Ecoo (`users.meuecoo_id`). Banco que já tem contas: rode
  `backend/prisma/antes-do-deploy/20261112_meuecoo_id.sql` antes de publicar. Detalhes em
  [`docs/PLUGAR-LOGIN-VS.md`](docs/PLUGAR-LOGIN-VS.md#avisos-de-conta-do-meu-ecoo-post-apimeuecooeventos).
- **Frontend** (`src/auth/`): `AuthProvider`/`useAuth`, `Gatekeeper` (login), `MembershipGate`
  (acesso restrito). Bootstrap via `/api/auth/me` (sem loop de logout).
- **Regra:** a **fonte de verdade do membership é o VS** (admin / painel manual / Betalabs). O app
  só consome o `is_member` que o VS devolve.

## Versionamento (git)

Commits pequenos direto no `main`, no formato `tipo(escopo): descrição` em português, com a documentação e o `IA.md`
no mesmo push; branch só para feature grande, refatoração significativa ou alto risco, e apagada depois de entrar.
Regras, tipos e o que confere sozinho: [`docs/VERSIONAMENTO.md`](docs/VERSIONAMENTO.md). Depois de clonar, rode `git config core.hooksPath .githooks` (precisa do Node e do Python) para ligar os hooks `commit-msg` e `pre-commit`.

## 📝 Licença

Software proprietario da Vitis Souls — todos os direitos reservados. Veja [LICENSE](LICENSE).
O codigo gerado a partir de `template/` segue o mesmo regime ([template/LICENSE](template/LICENSE)).

## 👤 Autor

**Vitis Souls** — flaviavs@vitissouls.com
