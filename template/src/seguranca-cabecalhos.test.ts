import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Os cabeçalhos de segurança do front vivem no vercel.json (a Vercel os manda em toda resposta).
// Este teste trava o que o guia de segurança do ecossistema pede (seção 8) e o que o login com
// Google exige: se alguém "endurecer" ou afrouxar a política sem medir, ele cai.

type Cabecalho = { key: string; value: string }
const config = JSON.parse(readFileSync('vercel.json', 'utf8')) as { headers: { headers: Cabecalho[] }[] }
const cabecalhos = config.headers.flatMap((regra) => regra.headers)
const valor = (chave: string) => cabecalhos.find((h) => h.key === chave)?.value
// A CSP pode estar em bloqueio (Content-Security-Policy) ou só em relatório (-Report-Only).
const csp = valor('Content-Security-Policy-Report-Only') ?? valor('Content-Security-Policy') ?? ''
const diretiva = (nome: string) => csp.split(/;\s*/).find((d) => d.startsWith(`${nome} `))?.slice(nome.length + 1)

describe('cabeçalhos de segurança do vercel.json', () => {
  it('mandam os cabeçalhos do guia', () => {
    expect(valor('X-Content-Type-Options')).toBe('nosniff')
    expect(valor('X-Frame-Options')).toBe('DENY')
    expect(valor('Referrer-Policy')).toBe('strict-origin-when-cross-origin')
    expect(valor('Permissions-Policy')).toContain('camera=()')
    // O HSTS vem da Vercel (63072000 s, mais que os 31536000 do guia): repetir aqui só o desalinharia.
    expect(valor('Strict-Transport-Security')).toBeUndefined()
  })

  it('a CSP fecha o que o app não usa e proíbe ser embutida', () => {
    expect(diretiva('default-src')).toBe("'self'")
    expect(diretiva('object-src')).toBe("'none'")
    expect(diretiva('base-uri')).toBe("'self'")
    expect(diretiva('form-action')).toBe("'self'")
    expect(diretiva('frame-ancestors')).toBe("'none'")
  })

  it('não aceita script embutido sem hash, eval nem curinga', () => {
    expect(diretiva('script-src')).not.toContain("'unsafe-inline'")
    expect(csp).not.toContain("'unsafe-eval'")
    for (const nome of ['script-src', 'connect-src', 'frame-src']) {
      expect(diretiva(nome), nome).not.toMatch(/\*|\shttps?:(\s|$)/)
    }
  })

  it('libera o login com Google (gapi, iframe do authDomain e APIs de identidade) e a API do app', () => {
    expect(diretiva('script-src')).toContain('https://apis.google.com')
    // Lista exata: www.googleapis.com, accounts.google.com e content.googleapis.com saíram em 16/11/2026
    // (login com Google completo em produção, nos 3 apps, sem chamá-los).
    const conexoes = diretiva('connect-src')?.split(' ') ?? []
    const daApi = (origem: string) => /^https:\/\/api-[\w-]+\.meuecoo\.com$/.test(origem)
    expect(conexoes.filter((origem) => !daApi(origem))).toEqual([
      "'self'",
      'https://api.meuecoo.com',
      'https://apis.google.com',
      'https://identitytoolkit.googleapis.com',
      'https://securetoken.googleapis.com',
    ])
    // O widget do Conselheiro: o script vem do site e a conversa vai à API do MeuEcoo (acima).
    expect(diretiva('script-src')).toContain('https://meuecoo.com')
    expect(diretiva('frame-src')).toBe('https://descontoss-vip.firebaseapp.com')
    // A API mora em api-<app>.meuecoo.com, o mesmo site do app (o refresh token vai num cookie HttpOnly e
    // só vale entre os dois): troque pelo subdomínio escolhido ao provisionar (docs/PUBLICAR-MINI-APP.md).
    expect(conexoes.filter(daApi)).toHaveLength(1)
  })

  it('avisa o coletor de violações do Meu Ecoo (report-uri)', () => {
    expect(diretiva('report-uri')).toBe('https://api-production-1b34.up.railway.app/api/csp-report')
  })

  it('o build não embute asset como data:, porque a CSP só aceita o próprio site em font-src e img-src', () => {
    expect(diretiva('font-src')).toBe("'self'")
    expect(diretiva('img-src')).toBe("'self'")
    expect(readFileSync('vite.config.ts', 'utf8')).toMatch(/assetsInlineLimit:\s*0/)
  })
})
