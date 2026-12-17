import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

// Sem DOM: o AuthContext e o seletor de tema são simulados e a tela é renderizada como HTML.
vi.mock('./AuthContext', () => ({ useAuth: () => ({ user: { nome: 'Ana' }, logout: vi.fn() }) }))
vi.mock('../components/SeletorTema', () => ({ SeletorTema: () => null }))

import MembershipGate from './MembershipGate'

// Desde 17/12/2026 o "Assinar agora" leva aos planos do Meu Ecoo; o checkout antigo do VS abria uma página vazia.
describe('MembershipGate', () => {
  it('o botão de assinar leva aos planos do Meu Ecoo', () => {
    expect(renderToStaticMarkup(<MembershipGate />)).toContain('href="https://meuecoo.com/planos"')
  })
})
