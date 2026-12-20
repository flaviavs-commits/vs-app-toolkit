/** O que o React guarda em cada nó que escreve: a posição dele na árvore (`alternate` é a mesma posição em outra versão). */
type Fibra = {
  type: unknown
  stateNode: (Node & { containerInfo?: unknown }) | null
  memoizedProps: unknown
  return: Fibra | null
  child: Fibra | null
  sibling: Fibra | null
  alternate: Fibra | null
}

const fibraDe = (no: Node) =>
  Object.entries(no).find(([chave]) => chave.startsWith('__reactFiber$'))?.[1] as Fibra | undefined

/** Nó que o tradutor do navegador pôs na página: o Google usa <font>; o Safari, um texto sem a marca do React. */
const doTradutor = (no: Node) => no.nodeName === 'FONT' || (no.nodeType === Node.TEXT_NODE && !fibraDe(no))

/** O que o React tem direto num elemento (textos e elementos), na ordem. O de um componente no meio conta: mora no mesmo elemento. */
function filhosDe(fibra: Fibra | null | undefined): Fibra[] {
  const filhos: Fibra[] = []
  for (let filho = fibra?.child; filho; filho = filho.sibling) {
    if (filho.stateNode?.nodeType) filhos.push(filho)
    else if (!filho.stateNode?.containerInfo) filhos.push(...filhosDe(filho)) // portal mora em outro lugar da página
  }
  return filhos
}

/**
 * Deixa cópias no lugar dos textos do React: o Google não traduz de novo um nó que já viu, e assim a frase nova sai traduzida.
 * Os espaços das pontas vão em nós à parte, porque ele os come ao lado de um negrito ("Curso" + " aula 2").
 */
function trocarPorCopias(elemento: Node) {
  for (const no of [...elemento.childNodes]) {
    if (no.nodeType !== Node.TEXT_NODE || doTradutor(no) || !no.nodeValue?.trim()) continue
    no.replaceWith(...no.nodeValue.split(/^(\s+)|(\s+)$/).filter(Boolean))
  }
}

/**
 * O "Traduzir" do navegador tira da página os textos que o React escreveu e põe outros no lugar. Na mudança seguinte o React
 * manda tirar um texto que não está mais ali, o navegador recusa (NotFoundError) e a tela inteira cai: aconteceu em 19/12/2026
 * no botão "Entrar" do site. Só engolir o erro deixava o texto velho na tela ("Iniciar" depois de virar "Pausar"). Por isso, antes de
 * o React mexer num texto, o elemento volta a ser o que ele escreveu; depois da mudança entram cópias, que o navegador traduz.
 * É um limite conhecido do React (facebook/react#11538).
 * Cópia de src/lib/tradutorDoNavegador.ts do MeuEcoo, onde ficam os testes de comportamento: o que mudar lá muda aqui.
 */
export function aceitarPaginaTraduzida() {
  const { appendChild, insertBefore, removeChild } = Node.prototype
  const nodeValue = Object.getOwnPropertyDescriptor(Node.prototype, 'nodeValue')!

  /** `no`: o que o React vai tirar, pôr ou mudar; vale a versão do elemento que tem esse nó e, numa troca de texto, o `valor` novo. */
  function devolver(pai: Node, no: Node, valor?: string | null) {
    const trocados = [...pai.childNodes].filter(doTradutor)
    if (!trocados.length) return
    const elemento = fibraDe(pai)
    const versoes = [elemento, elemento?.alternate].map(filhosDe)
    const fibraDoNo = (versao: Fibra[]) => versao.find((filho) => filho.stateNode === no)
    const filhos = versoes.find((versao) => valor !== undefined && fibraDoNo(versao)?.memoizedProps === valor) ?? versoes.find(fibraDoNo)
    if (!filhos) return
    trocados.forEach((trocado) => trocado.remove())
    filhos.reduceRight<Node | null>((depois, fibra) => {
      const filho = fibra.stateNode!
      if (filho.parentNode !== pai && filho.nodeType !== Node.TEXT_NODE) return depois // elemento que o React já tirou ou ainda vai pôr
      if (filho.parentNode !== pai || filho.nextSibling !== depois) insertBefore.call(pai, filho, depois)
      return filho
    }, null)
    queueMicrotask(() => trocarPorCopias(pai)) // depois de o React terminar esta mudança
  }

  // Com o texto ainda na página, quem o tira pode ser o próprio tradutor.
  Node.prototype.removeChild = function <T extends Node>(this: Node, filho: T): T {
    if (filho.parentNode !== this) devolver(this, filho)
    return filho.parentNode === this ? (removeChild.call(this, filho) as T) : filho
  }

  // Um texto que entra faz a frase voltar inteira: traduzido sozinho, ele sai fora do lugar ou colado no vizinho.
  Node.prototype.insertBefore = function <T extends Node>(this: Node, novo: T, referencia: Node | null): T {
    if (novo.nodeType === Node.TEXT_NODE || (referencia && referencia.parentNode !== this)) devolver(this, novo)
    return insertBefore.call(this, novo, referencia?.parentNode === this ? referencia : null) as T
  }

  Node.prototype.appendChild = function <T extends Node>(this: Node, novo: T): T {
    if (novo.nodeType === Node.TEXT_NODE && this.isConnected) devolver(this, novo)
    return appendChild.call(this, novo) as T
  }

  // O React também muda o texto sem tirá-lo ("Iniciar" vira "Pausar"): fora da página, a mudança não apareceria.
  Object.defineProperty(Node.prototype, 'nodeValue', {
    ...nodeValue,
    set(this: Node, valor: string | null) {
      nodeValue.set!.call(this, valor)
      let acima = fibraDe(this)?.return
      while (acima && typeof acima.type !== 'string') acima = acima.return
      if (acima?.stateNode) devolver(acima.stateNode, this, valor)
    },
  })
}
