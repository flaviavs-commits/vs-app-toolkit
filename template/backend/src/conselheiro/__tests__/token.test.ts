import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Request, Response } from 'express'

import { tokenDoConselheiro } from '../token.js'

function mockRes() {
  const res = {} as Response
  res.status = vi.fn().mockReturnValue(res)
  res.json = vi.fn().mockReturnValue(res)
  res.setHeader = vi.fn().mockReturnValue(res)
  return res
}

// O e-mail vem da sessão (o JWT deste app); o do corpo é ignorado.
const pedido = (body: unknown = {}) => ({ body, user: { userId: 'u1', email: 'ana@exemplo.com' } }) as unknown as Request

function meuEcooResponde(status: number, body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue({ ok: status >= 200 && status < 300, status, json: vi.fn().mockResolvedValue(body) })
  global.fetch = fetchMock as unknown as typeof fetch
  return fetchMock
}

beforeEach(() => {
  process.env.PARTNER_AUTH_URL = 'https://vs.example/api/partner/auth/login/'
  process.env.PARTNER_AUTH_SERVICE_TOKEN = 'token-do-app'
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => vi.restoreAllMocks())

describe('POST /api/conselheiro/token (widget do Conselheiro)', () => {
  it('pede ao MeuEcoo com o token de serviço e o e-mail da sessão; devolve o token sem guardar em cache', async () => {
    const fetchMock = meuEcooResponde(200, { token: 'tok-do-widget', expiraEm: 123, outro: 'x' })
    const res = mockRes()
    await tokenDoConselheiro(pedido({ email: 'outra@pessoa.com' }), res)

    const [url, opcoes] = fetchMock.mock.calls[0] as [URL, RequestInit]
    expect(String(url)).toBe('https://vs.example/api/partner/conselheiro/token')
    expect(opcoes.headers).toMatchObject({ 'X-Service-Token': 'token-do-app' })
    expect(JSON.parse(String(opcoes.body))).toEqual({ email: 'ana@exemplo.com' })
    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'private, no-store')
    expect(res.json).toHaveBeenCalledWith({ token: 'tok-do-widget', expiraEm: 123 })
  })

  it('sem a configuração do MeuEcoo neste servidor: 503, sem chamar ninguém', async () => {
    delete process.env.PARTNER_AUTH_SERVICE_TOKEN
    const fetchMock = meuEcooResponde(200, { token: 'x' })
    const res = mockRes()
    await tokenDoConselheiro(pedido(), res)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(503)
  })

  it('conta desativada no MeuEcoo: 403 com o código; token do app recusado: 502; sem resposta: 504', async () => {
    meuEcooResponde(403, { error: 'Conta desativada.', code: 'CONTA_DESATIVADA' })
    const desativada = mockRes()
    await tokenDoConselheiro(pedido(), desativada)
    expect(desativada.status).toHaveBeenCalledWith(403)
    expect(desativada.json).toHaveBeenCalledWith({ error: 'Conta desativada.', code: 'CONTA_DESATIVADA' })

    meuEcooResponde(403, { error: 'Serviço não autorizado.', code: 'SERVICO_NAO_AUTORIZADO' })
    const recusado = mockRes()
    await tokenDoConselheiro(pedido(), recusado)
    expect(recusado.status).toHaveBeenCalledWith(502)

    global.fetch = vi.fn().mockRejectedValue(new Error('timeout')) as unknown as typeof fetch
    const caiu = mockRes()
    await tokenDoConselheiro(pedido(), caiu)
    expect(caiu.status).toHaveBeenCalledWith(504)
  })
})
