import { useEffect, useRef } from 'react'

import api from '../../auth/api'
import { GUIA_DO_APP } from './doApp'

/*
 * O widget do Conselheiro do MeuEcoo: o mesmo chat em todos os Mini Apps, carregado do site. O token do widget vem do
 * servidor deste app (POST /api/conselheiro/token), que pede ao MeuEcoo com o token de serviço: nada de segredo no
 * navegador.
 */
export const SCRIPT_DO_WIDGET = 'https://meuecoo.com/widget/conselheiro.js'

type Token = { token: string; expiraEm?: number }
type Widget = { abrir(): void; fechar(): void; ocultar(oculto: boolean): void; destruir(): void }

interface ScriptDoWidget {
  montar(opcoes: {
    obterToken: () => Promise<Token>
    saudacao?: string
    sugestoes?: readonly string[]
    contexto?: () => { tela?: string }
    /** O resumo do app (números, nunca textos da pessoa): só sai com o "sim" dela, no interruptor do widget. */
    dados?: () => string[]
    oQueVai?: string
  }): Widget
}

declare global {
  interface Window {
    MeuEcooConselheiro?: ScriptDoWidget
  }
}

export async function obterTokenDoWidget(): Promise<Token> {
  const { data } = await api.post<Token>('/api/conselheiro/token')
  return data
}

let carregando: Promise<ScriptDoWidget> | null = null

/** Carrega o script uma vez por página; se falhar (sem rede, site fora), a próxima chamada tenta de novo. */
export function carregarWidget(): Promise<ScriptDoWidget> {
  if (window.MeuEcooConselheiro) return Promise.resolve(window.MeuEcooConselheiro)
  carregando ??= new Promise<ScriptDoWidget>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT_DO_WIDGET
    script.async = true
    script.onload = () => (window.MeuEcooConselheiro ? resolve(window.MeuEcooConselheiro) : reject(new Error('o script não trouxe o widget')))
    script.onerror = () => reject(new Error('o script do widget não carregou'))
    document.head.append(script)
  }).catch((erro: Error) => {
    carregando = null
    document.querySelectorAll(`script[src="${SCRIPT_DO_WIDGET}"]`).forEach((script) => script.remove())
    throw erro
  })
  return carregando
}

/**
 * O botão flutuante do Conselheiro, montado com a sessão; `oculto` esconde o botão. Sem o script, o app segue sem ele.
 * `dados` monta o resumo do app na hora do envio (com o estado de agora; o widget é montado uma vez só).
 */
export function useWidgetDoConselheiro(oculto: boolean, dados?: () => string[]) {
  const widget = useRef<Widget | null>(null)
  const ocultoAgora = useRef(oculto)
  const dadosAgora = useRef(dados)
  useEffect(() => {
    dadosAgora.current = dados
  })

  useEffect(() => {
    let ativo = true
    carregarWidget()
      .then((script) => {
        if (!ativo) return
        widget.current = script.montar({
          obterToken: obterTokenDoWidget,
          saudacao: GUIA_DO_APP.saudacao,
          sugestoes: GUIA_DO_APP.sugestoes,
          contexto: () => ({ tela: GUIA_DO_APP.tela }),
          ...(dadosAgora.current && { dados: () => dadosAgora.current?.() ?? [], oQueVai: GUIA_DO_APP.oQueVai }),
        })
        widget.current.ocultar(ocultoAgora.current)
      })
      .catch((erro: Error) => console.warn('[Conselheiro]', erro.message))
    return () => {
      ativo = false
      widget.current?.destruir()
      widget.current = null
    }
  }, [])

  useEffect(() => {
    ocultoAgora.current = oculto
    widget.current?.ocultar(oculto)
  }, [oculto])
}
