import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import authRoutes, { requireAuth, requireMember } from './auth/authRoutes.js'
import { tokenDoConselheiro } from './conselheiro/token.js'
import { exigirOrigemPermitida } from './auth/cookieDeRenovacao.js'
import { corsOrigin } from './lib/corsOrigin.js'
import { securityHeaders } from './lib/securityHeaders.js'

const app = express()

// Não anuncia o framework (`x-powered-by: Express` só ajuda quem procura versões vulneráveis) e manda os
// cabeçalhos de segurança do guia em toda resposta, inclusive 404 e erro (ver lib/securityHeaders.ts).
app.disable('x-powered-by')
app.use(securityHeaders)

// ── CORS ─────────────────────────────────────────────────────────────────────
// Em produção, permite apenas o domínio exato do frontend (Vercel); sem
// FRONTEND_URL o boot falha (ver lib/corsOrigin.ts).
const origens = corsOrigin()
app.use(
  cors({
    origin: origens,
    credentials: true,
  }),
)
// Renovar e sair agem pelo cookie HttpOnly (auth/cookieDeRenovacao.ts): pedido de navegador vindo de
// outra origem é recusado (403).
app.use(['/api/auth/refresh', '/api/auth/logout'], exigirOrigemPermitida(origens))

app.use(express.json())

// ── Healthcheck ────────────────────────────────────────────────────────────────
app.get('/health', (_req, res) => res.json({ ok: true, ts: Date.now() }))

// ── Autenticação (módulo VS) ────────────────────────────────────────────────────
// /api/auth/login, /api/auth/google, /api/auth/refresh, /api/auth/logout, /api/auth/me
app.use(authRoutes)

// ── Rotas de negócio do {{APP_NAME}} ────────────────────────────────────────────
// Exemplo: rota restrita a membros ativos. `requireAuth` valida o JWT e
// `requireMember` bloqueia não-membros (403). Substitua/expanda com as rotas
// reais do seu app.
app.get('/api/exemplo', requireAuth, requireMember, (req, res) => {
  res.json({ message: `Olá, membro! (${req.user!.email})` })
})

// O token do widget do Conselheiro (conselheiro/token.ts): basta a sessão; o que o grátis alcança é o MeuEcoo que decide.
app.post('/api/conselheiro/token', requireAuth, tokenDoConselheiro)

// ── 404 ───────────────────────────────────────────────────────────────────────
app.use((_req, res) => res.status(404).json({ error: 'Rota não encontrada' }))

// ── Error handler ─────────────────────────────────────────────────────────────
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err)
  res.status(500).json({ error: 'Erro interno do servidor' })
})

const PORT = process.env.PORT || {{BACKEND_PORT}}
app.listen(PORT, () => {
  console.log(`✓  {{APP_NAME}} API → porta ${PORT}`)
})
