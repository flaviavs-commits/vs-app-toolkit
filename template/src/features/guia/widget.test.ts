import { afterEach, describe, expect, it, vi } from 'vitest'

const post = vi.fn()
vi.mock('../../auth/api', () => ({ default: { post } }))

const { SCRIPT_DO_WIDGET, carregarWidget, obterTokenDoWidget } = await import('./widget')

afterEach(() => vi.unstubAllGlobals())

describe('widget do Conselheiro', () => {
  it('pede o token ao servidor do app, nunca direto ao MeuEcoo', async () => {
    post.mockResolvedValue({ data: { token: 't' } })
    await expect(obterTokenDoWidget()).resolves.toEqual({ token: 't' })
    expect(post).toHaveBeenCalledWith('/api/conselheiro/token')
  })

  it('carrega o script do site uma vez; se falhar, tira o script e a próxima chamada tenta de novo', async () => {
    const scripts: Array<{ src?: string; onload?: () => void; onerror?: () => void; remove: () => void }> = []
    vi.stubGlobal('window', {})
    vi.stubGlobal('document', {
      createElement: () => ({ remove: vi.fn() }),
      head: { append: (s: (typeof scripts)[number]) => scripts.push(s) },
      querySelectorAll: () => scripts,
    })

    const primeira = carregarWidget()
    expect(carregarWidget()).toBe(primeira)
    expect(scripts.map((s) => s.src)).toEqual([SCRIPT_DO_WIDGET])
    scripts[0].onerror!()
    await expect(primeira).rejects.toThrow('não carregou')
    expect(scripts[0].remove).toHaveBeenCalled()

    const segunda = carregarWidget()
    ;(window as unknown as { MeuEcooConselheiro: object }).MeuEcooConselheiro = { montar: vi.fn() }
    scripts[1].onload!()
    await expect(segunda).resolves.toBeDefined()
  })
})
