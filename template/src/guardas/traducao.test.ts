import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'

// O comportamento é testado no MeuEcoo, que tem DOM nos testes. Esta guarda não deixa a proteção sair da entrada do app
// nem ligar depois do React.
it('a proteção contra a página traduzida liga antes de o React montar a tela', () => {
  const entrada = readFileSync(resolve(process.cwd(), 'src/main.tsx'), 'utf8')
  const proteger = entrada.search(/^aceitarPaginaTraduzida\(\)/m)
  expect(proteger).toBeGreaterThan(-1)
  expect(proteger).toBeLessThan(entrada.search(/createRoot\(document/))
})
