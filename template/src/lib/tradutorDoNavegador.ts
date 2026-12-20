/** O que o React guarda em cada nó que escreve: a posição dele na árvore (`alternate` é a mesma posição na versão anterior). */
type Fibra = {
  type: unknown
  stateNode: Node
  return: Fibra | null
  child: Fibra | null
  sibling: Fibra | null
  alternate: Fibra | null
}

const fibraDe = (no: Node) =>
  Object.entries(no).find(([chave]) => chave.startsWith('__reactFiber$'))?.[1] as Fibra | undefined

/** Os textos que o React escreveu direto num elemento, na ordem. Os de um componente no meio contam: moram no mesmo elemento. */
function textosDe(elemento: Fibra): Node[] {
  const textos: Node[] = []
  for (let filho = elemento.child; filho; filho = filho.sibling) {
    if (filho.stateNode?.nodeType === Node.TEXT_NODE) textos.push(filho.stateNode)
    else if (typeof filho.type !== 'string') textos.push(...textosDe(filho))
  }
  return textos
}

/**
 * O "Traduzir" do Safari e o Google Tradutor trocam os textos que o React escreveu. Na mudança seguinte o React manda
 * tirar um texto que não está mais ali, o navegador recusa (NotFoundError) e a tela inteira cai: aconteceu em 19/12/2026
 * no botão "Entrar" do site. É um limite conhecido do React (facebook/react#11538). Com isto a troca segue sem derrubar nada.
 * Cópia de src/lib/tradutorDoNavegador.ts do MeuEcoo, onde ficam os testes de comportamento: o que mudar lá muda aqui.
 */
export function aceitarPaginaTraduzida() {
  const { removeChild, insertBefore } = Node.prototype
  const nodeValue = Object.getOwnPropertyDescriptor(Node.prototype, 'nodeValue')!

  /**
   * O Safari tira da página o texto do React e põe outro, que não tem a marca dele. Antes de o React mexer num texto, os
   * originais daquele elemento voltam para o lugar; o Safari traduz de novo o que mudou.
   */
  function devolver(texto: Node, pai: Node | undefined) {
    if (texto.parentNode || texto.nodeType !== Node.TEXT_NODE || !pai) return
    const traduzidos = [...pai.childNodes].filter((no) => no.nodeType === Node.TEXT_NODE && !fibraDe(no))
    const elemento = fibraDe(pai)
    for (const versao of [elemento, elemento?.alternate]) {
      const originais = versao ? textosDe(versao).filter((no) => !no.parentNode) : []
      if (!originais.includes(texto) || originais.length !== traduzidos.length) continue
      traduzidos.forEach((traduzido, i) => pai.replaceChild(originais[i], traduzido))
      return
    }
  }

  /** O filho direto de `pai` que guarda o nó (o <font> do Google), ou null se ele não está mais na página. */
  function lugarDe(pai: Node, no: Node): Node | null {
    devolver(no, pai)
    let atual: Node | null = no
    while (atual && atual.parentNode !== pai) atual = atual.parentNode?.nodeName === 'FONT' ? atual.parentNode : null
    return atual
  }

  Node.prototype.removeChild = function <T extends Node>(this: Node, filho: T): T {
    const lugar = lugarDe(this, filho)
    if (lugar) removeChild.call(this, lugar)
    return filho
  }

  Node.prototype.insertBefore = function <T extends Node>(this: Node, novo: T, referencia: Node | null): T {
    return insertBefore.call(this, novo, referencia && lugarDe(this, referencia)) as T
  }

  // O React também muda o texto sem tirá-lo ("Iniciar" vira "Pausar"): fora da página, a mudança não apareceria.
  Object.defineProperty(Node.prototype, 'nodeValue', {
    ...nodeValue,
    set(this: Node, valor: string | null) {
      nodeValue.set!.call(this, valor)
      if (this.parentNode) return
      let acima = fibraDe(this)?.return
      while (acima && typeof acima.type !== 'string') acima = acima.return
      devolver(this, acima?.stateNode)
    },
  })
}
