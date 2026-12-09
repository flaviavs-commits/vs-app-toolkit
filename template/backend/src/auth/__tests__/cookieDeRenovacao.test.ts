import { describe, it, expect, vi, afterEach } from 'vitest'
import type { Request, Response } from 'express'
import { apagarCookieDeRenovacao, exigirOrigemPermitida, gravarCookieDeRenovacao } from '../cookieDeRenovacao.js'

function fakeRes() {
  const res = {} as Response & { statusCode?: number; body?: unknown }
  res.setHeader = vi.fn().mockReturnValue(res)
  res.status = vi.fn().mockImplementation((codigo: number) => {
    res.statusCode = codigo
    return res
  })
  res.json = vi.fn().mockImplementation((corpo: unknown) => {
    res.body = corpo
    return res
  })
  return res
}

afterEach(() => vi.unstubAllEnvs())

describe('cookie da renovação', () => {
  it('em produção sai com Secure, HttpOnly, SameSite=Lax e só nas rotas de sessão', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('REFRESH_TOKEN_TTL_DAYS', '7')
    const res = fakeRes()
    gravarCookieDeRenovacao(res, 'abc')

    expect(res.setHeader).toHaveBeenCalledWith(
      'Set-Cookie',
      'sessao_refresh=abc; Path=/api/auth; Max-Age=604800; HttpOnly; SameSite=Lax; Secure',
    )
  })

  it('apagar manda o mesmo cookie vazio com Max-Age=0', () => {
    vi.stubEnv('NODE_ENV', 'development')
    const res = fakeRes()
    apagarCookieDeRenovacao(res)

    expect(res.setHeader).toHaveBeenCalledWith('Set-Cookie', 'sessao_refresh=; Path=/api/auth; Max-Age=0; HttpOnly; SameSite=Lax')
  })
})

describe('exigirOrigemPermitida', () => {
  const pedido = (origin?: string) => ({ headers: origin ? { origin } : {} }) as Request

  it('origem da lista passa; de fora recebe 403', () => {
    const trava = exigirOrigemPermitida(['https://app.meuecoo.com', 'https://app-antigo.vercel.app'])
    const next = vi.fn()

    trava(pedido('https://app.meuecoo.com'), fakeRes(), next)
    expect(next).toHaveBeenCalledTimes(1)

    const res = fakeRes()
    trava(pedido('https://site-malicioso.exemplo'), res, next)
    expect(next).toHaveBeenCalledTimes(1)
    expect(res.statusCode).toBe(403)
    expect(res.body).toEqual({ error: 'Origem não permitida.', code: 'ORIGEM_NAO_PERMITIDA' })
  })

  it('uma origem só (texto) também vale como lista', () => {
    const res = fakeRes()
    exigirOrigemPermitida('https://app.meuecoo.com')(pedido('https://outro.exemplo'), res, vi.fn())
    expect(res.statusCode).toBe(403)
  })

  it('sem Origin (servidor, curl) e fora de produção (true), passa', () => {
    const next = vi.fn()
    exigirOrigemPermitida(['https://app.meuecoo.com'])(pedido(), fakeRes(), next)
    exigirOrigemPermitida(true)(pedido('https://qualquer.exemplo'), fakeRes(), next)
    expect(next).toHaveBeenCalledTimes(2)
  })
})
