import type { NextFunction, Request, Response } from 'express'

// ── Refresh token em cookie HttpOnly ──────────────────────────────────────────
// O site (<app>.meuecoo.com) fala com a API em api-<app>.meuecoo.com, o mesmo site (domínio
// registrável): o cookie é primário, e o JavaScript da página não o lê. Sem `Domain`, ele fica só
// na API; `Path` restringe às rotas de sessão. Mesmo desenho do MeuEcoo (docs/SESSAO-EM-COOKIE.md
// de lá).

export const NOME_DO_COOKIE = 'sessao_refresh'
const CAMINHO = '/api/auth'
const TAMANHO_MAXIMO = 200

function segundosDeRenovacao(): number {
  const dias = Number(process.env.REFRESH_TOKEN_TTL_DAYS)
  return (Number.isFinite(dias) && dias > 0 ? dias : 7) * 24 * 60 * 60
}

function atributos(maxAge: number): string {
  // `Secure` só em produção: no desenvolvimento a API roda em http://localhost.
  const seguro = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  return `Path=${CAMINHO}; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${seguro}`
}

export function gravarCookieDeRenovacao(res: Response, token: string): void {
  res.setHeader('Set-Cookie', `${NOME_DO_COOKIE}=${token}; ${atributos(segundosDeRenovacao())}`)
}

export function apagarCookieDeRenovacao(res: Response): void {
  res.setHeader('Set-Cookie', `${NOME_DO_COOKIE}=; ${atributos(0)}`)
}

// Lê o cookie sem dependência nova: o cabeçalho `Cookie` é `a=1; b=2`.
function tokenDoCookie(req: Request): string | undefined {
  const cabecalho = req.headers?.cookie
  if (!cabecalho) return undefined
  for (const par of cabecalho.split(';')) {
    const [nome, ...resto] = par.trim().split('=')
    if (nome === NOME_DO_COOKIE) return resto.join('=') || undefined
  }
  return undefined
}

// O cookie vem primeiro. O corpo só vale na transição: abas abertas antes da troca ainda guardam o
// token no localStorage (até 08/01/2027, o teto de 30 dias de uma família; depois, tirar o corpo).
export function tokenDoPedido(req: Request): { token?: string; veioDoCookie: boolean } {
  const doCookie = tokenDoCookie(req)
  if (doCookie && doCookie.length <= TAMANHO_MAXIMO) return { token: doCookie, veioDoCookie: true }
  const doCorpo = req.body?.refreshToken
  return { token: typeof doCorpo === 'string' ? doCorpo : undefined, veioDoCookie: false }
}

// Renovar e sair usam o cookie, que o navegador manda sozinho: um pedido vindo de outro site é
// recusado. `SameSite=Lax` já barra o POST de fora; isto é a segunda trava. Sem `Origin` (servidor,
// curl) segue, porque aí não há cookie de navegador para abusar. Fora de produção (`true`), tudo passa.
export function exigirOrigemPermitida(origens: boolean | string | string[]) {
  const lista = typeof origens === 'string' ? [origens] : origens
  return (req: Request, res: Response, next: NextFunction) => {
    const origem = req.headers.origin
    if (!origem || !Array.isArray(lista) || lista.includes(origem)) return next()
    return res.status(403).json({ error: 'Origem não permitida.', code: 'ORIGEM_NAO_PERMITIDA' })
  }
}
