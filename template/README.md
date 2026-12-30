# {{APP_NAME}}

<div align="center">

![React](https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Node](https://img.shields.io/badge/Node-26-339933?style=for-the-badge&logo=node.js&logoColor=white)
![License](https://img.shields.io/badge/Licen%C3%A7a-Propriet%C3%A1ria-lightgrey?style=for-the-badge)

**{{APP_NAME}} — app do ecossistema VS, com login do Descontos VIP e acesso restrito a membros ativos.**

[🚀 Como Usar](#-como-usar) • [🔐 Login VS](#-login-vs) • [📝 Licença](#-licença)

</div>

---

## 📋 Sobre

App **fullstack** gerado pelo `vs-app-toolkit`. Já vem plugado no **login do VS**: o usuário entra
com email+senha ou Google (Firebase `descontoss-vip`), e o app só libera para **membros ativos** do
Descontos VIP. A lógica de negócio do {{APP_NAME}} entra em `src/AppContent.tsx` (frontend) e nas
rotas de `backend/src/server.ts` (backend, protegidas por `requireMember`).

## 📁 Estrutura

```
{{APP_SLUG}}/
├── src/
│   ├── auth/            # 🔐 módulo de auth VS (não precisa mexer)
│   ├── AppContent.tsx   # ← seu app começa aqui (só membros chegam)
│   └── App.tsx          # AuthProvider + gate de membership
├── backend/
│   ├── src/auth/             # 🔐 auth VS no backend (login/google/me + guards)
│   │   └── __tests__/        # ✅ testes de auth/membership (Vitest)
│   ├── src/server.ts         # rotas — adicione as suas com requireMember
│   └── prisma/               # User base; adicione seus models
├── start_app.py         # ▶ sobe backend + frontend com um comando
└── .env.example
```

## 🎨 Visual

O botão do Conselheiro do MeuEcoo aparece na área do app (`src/features/guia/`). O token dele vem do backend
(`POST /api/conselheiro/token`), com as mesmas `PARTNER_AUTH_URL` e `PARTNER_AUTH_SERVICE_TOKEN` do login; os textos
de apresentação ficam em `src/features/guia/doApp.ts`.

O app segue o padrão dos Mini Apps do Meu Ecoo: tema escuro por padrão (o fundo do MeuEcoo) e claro
(seletor Claro / Escuro / Sistema no cabeçalho), tokens por papel em `src/index.css`, fonte servida pelo
app, foco visível em tudo, alvos de 44 px e "Baixar meus dados" no cabeçalho. As guardas em
`src/guardas/` rodam no `npm test` e acusam cor fixa, contraste abaixo do mínimo, texto < 12 px, emoji
de interface e animação sem movimento reduzido. Para mudar cores, fonte e marca:
`docs/PADRAO-VISUAL.md` no toolkit.

## 🛡️ Proteção para repositório público

Antes do primeiro commit, ative o hook versionado:

```bash
./scripts/install-public-repo-guard.sh
```

Ele recusa `.env`, exportações CSV, bancos, backups, documentos sensíveis e
possíveis atribuições de credenciais. O mesmo detector roda no GitHub Actions
para identificar qualquer bypass. Arquivos legítimos que precisem de exceção
devem receber uma allowlist revisada; não desative a proteção globalmente.

## 🚀 Como Usar

```bash
python start_app.py
```

Instala dependências (backend + frontend), sobe os dois e abre o navegador.

- `python start_app.py restart` — reinicia
- `python start_app.py --no-browser` — sobe sem abrir o navegador

> Antes do primeiro login: copie `backend/.env.example` → `backend/.env` e `.env.example` →
> `.env.local`, e preencha as variáveis (ver `PLUGAR-LOGIN-VS.md` no toolkit).

## 🧪 Testes

O fluxo de auth/membership (o que mais quebra silenciosamente) já vem coberto:

```bash
cd backend && npm test     # Vitest — não precisa de Postgres nem do VS no ar
npm test                   # Vitest do frontend (renovação da sessão em src/auth)
```

Cobre `requireAuth`, `requireMember`, os handlers `login`/`google`/`me`, a renovação da sessão
(`refresh`/`logout`, rotação e detecção de reuso) e o interceptor do frontend. Ao adicionar regras de
negócio críticas, escreva o teste junto (ver roteiro de verificação manual em `IA.md`).

## 🔐 Login VS

- **Backend:** `/api/auth/login` (email+senha) e `/api/auth/google` (Firebase) fazem proxy para o
  VS, que valida e devolve o status de membership. O backend emite um JWT próprio.
- **Sessão curta:** o JWT dura 30 minutos (`JWT_EXPIRES_IN`) e um refresh token rotativo (7 dias por
  token, no máximo 30 dias desde o login; só o hash fica na tabela `sessoes_de_renovacao`) o renova em
  `POST /api/auth/refresh`, que antes reconsulta o Meu Ecoo. `POST /api/auth/logout` revoga a sessão.
  Os logins mandam o IP de quem entra ao Meu Ecoo (`X-Client-IP`). Contrato em `PLUGAR-LOGIN-VS.md` (toolkit).
- **Avisos de conta:** `POST /api/meuecoo/eventos` recebe do Meu Ecoo a exclusão de conta (anonimiza e encerra as
  sessões) e a troca de e-mail, com o `X-Service-Token` do app. Os logins gravam o id do Meu Ecoo em `users.meuecoo_id`.
  Num banco que já tem contas, rode `backend/prisma/antes-do-deploy/20261112_meuecoo_id.sql` antes de publicar.
- **Gate:** o frontend mostra `MembershipGate` para não-membros; o backend bloqueia rotas com
  `requireMember` (403). A **fonte de verdade do membership é o VS** (admin / painel / Betalabs).

## Versionamento (git)

Commits pequenos direto no `main`, no formato `tipo(escopo): descrição` em português, com a documentação e o `IA.md`
no mesmo push; branch só para feature grande, refatoração significativa ou alto risco, e apagada depois de entrar.
Regras, tipos e o que confere sozinho: [`docs/VERSIONAMENTO.md`](docs/VERSIONAMENTO.md). Depois de clonar, rode `npm install`: ele instala o hook `commit-msg`.

## 📝 Licença

Software proprietario da Vitis Souls — todos os direitos reservados. Veja [LICENSE](LICENSE).

## 👤 Autor

**Vitis Souls** — flaviavs@vitissouls.com
