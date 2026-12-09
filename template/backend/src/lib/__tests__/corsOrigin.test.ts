import { describe, it, expect } from 'vitest'
import { corsOrigin } from '../corsOrigin.js'

describe('corsOrigin', () => {
  it('fora de produção reflete a origem do pedido (desenvolvimento local; `*` não vale com cookie)', () => {
    expect(corsOrigin({})).toBe(true)
    expect(corsOrigin({ NODE_ENV: 'development' })).toBe(true)
  })

  it('em produção devolve a URL exata do frontend', () => {
    const env = { NODE_ENV: 'production', FRONTEND_URL: 'https://app.vercel.app' }
    expect(corsOrigin(env)).toBe('https://app.vercel.app')
  })

  it('em produção aceita uma lista separada por vírgula (endereço novo e antigo), sem barra no fim', () => {
    const env = { NODE_ENV: 'production', FRONTEND_URL: ' https://app.meuecoo.com/ , https://app.vercel.app,' }
    expect(corsOrigin(env)).toEqual(['https://app.meuecoo.com', 'https://app.vercel.app'])
  })

  it.each([
    ['ausente', undefined],
    ['vazia', ''],
    ['só espaços', '   '],
  ])('em produção recusa subir com FRONTEND_URL %s', (_caso, frontendUrl) => {
    const env = { NODE_ENV: 'production', FRONTEND_URL: frontendUrl }
    expect(() => corsOrigin(env)).toThrow(/FRONTEND_URL/)
  })
})
