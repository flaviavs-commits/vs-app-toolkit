import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// O Railway instala o Node que `engines` pede. O 20 está sem correção de segurança desde 30/04/2026.
describe('Node da API', () => {
  it('pede a LTS com suporte', () => {
    const { engines } = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'))
    expect(engines.node).toBe('26.x')
  })
})
