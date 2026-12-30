import type { Request, Response } from 'express'

// ── POST /api/conselheiro/token ───────────────────────────────────────────────
// O token do widget do Conselheiro do MeuEcoo: o mesmo chat em todos os Mini Apps, carregado de
// https://meuecoo.com/widget/conselheiro.js. Só este servidor fala com o MeuEcoo com o token de serviço, e o e-mail é o
// da sessão deste app. O token que volta só vale nas rotas do widget: não abre a conta em nenhum outro lugar.

const TEMPO_MAXIMO_MS = 15_000
const SEM_CONFIGURACAO = 'O conselheiro não está ligado neste app agora. Avise a equipe do MeuEcoo.'
const INDISPONIVEL = 'O conselheiro não está disponível agora.'

export async function tokenDoConselheiro(req: Request, res: Response) {
  const servico = process.env.PARTNER_AUTH_SERVICE_TOKEN
  let url: URL | null
  try {
    url = new URL('/api/partner/conselheiro/token', process.env.PARTNER_AUTH_URL)
  } catch {
    url = null
  }
  if (!servico || !url) {
    console.error('[Conselheiro] falta PARTNER_AUTH_URL ou PARTNER_AUTH_SERVICE_TOKEN neste servidor')
    return res.status(503).json({ error: SEM_CONFIGURACAO, code: 'GUIA_SEM_CONFIGURACAO' })
  }

  try {
    const raw = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Service-Token': servico },
      body: JSON.stringify({ email: req.user!.email }),
      signal: AbortSignal.timeout(TEMPO_MAXIMO_MS),
    })
    const corpo: any = await raw.json().catch(() => ({}))
    if (raw.ok && typeof corpo?.token === 'string' && corpo.token) {
      res.setHeader('Cache-Control', 'private, no-store')
      return res.json({ token: corpo.token, ...(typeof corpo.expiraEm === 'number' ? { expiraEm: corpo.expiraEm } : {}) })
    }
    // Conta desativada ou que não existe no MeuEcoo: para o widget, a sessão acabou.
    if (corpo?.code === 'CONTA_DESATIVADA' || corpo?.code === 'CONTA_NAO_ENCONTRADA') {
      return res.status(403).json({ error: typeof corpo.error === 'string' ? corpo.error : INDISPONIVEL, code: corpo.code })
    }
    console.error('[Conselheiro] o MeuEcoo recusou o token do widget: HTTP', raw.status, corpo?.code ?? '')
    return res.status(502).json({ error: INDISPONIVEL })
  } catch (err) {
    console.error('[Conselheiro] sem resposta do MeuEcoo:', (err as Error).message)
    return res.status(504).json({ error: INDISPONIVEL })
  }
}
