import axios, { type InternalAxiosRequestConfig } from 'axios'

// Chave do JWT no localStorage. Use um valor único por app para não colidir
// com outros apps VS servidos no mesmo domínio.
export const TOKEN_KEY = '{{APP_SLUG}}_token'
// Sessão curta: o JWT de acesso dura minutos e o refresh token o renova. O refresh token mora num
// cookie HttpOnly da API (<app>.meuecoo.com e api-<app>.meuecoo.com são o mesmo site): a página não o
// lê. Esta chave é a de antes da troca: sessão antiga manda o token uma vez no corpo e a chave sai
// (transição até 08/01/2027, o teto de 30 dias de uma família; depois, tirar).
export const REFRESH_KEY = '{{APP_SLUG}}_refresh'

// ── Instância base ────────────────────────────────────────────────────────────
// VITE_API_URL é definido em .env.local (dev) e nas env vars da Vercel (prod).
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:{{BACKEND_PORT}}',
  timeout: 12000,
  headers: { 'Content-Type': 'application/json' },
})

// Request interceptor: injeta o JWT em todas as chamadas autenticadas.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

const ROTA_LOGIN = '/api/auth/login'
const ROTA_GOOGLE = '/api/auth/google'
const ROTA_MEU_ECOO = '/api/auth/meu-ecoo'
const ROTA_REFRESH = '/api/auth/refresh'
const ROTA_LOGOUT = '/api/auth/logout'
const ROTAS_DE_LOGIN = [ROTA_LOGIN, ROTA_GOOGLE, ROTA_MEU_ECOO]
const ROTAS_SEM_RENOVACAO = [...ROTAS_DE_LOGIN, ROTA_REFRESH, ROTA_LOGOUT]

// Quem escuta a renovação recebe o usuário atualizado (assinatura, nome).
const ouvintesDeRenovacao = new Set<(user: AuthUser) => void>()
export function aoRenovarSessao(ouvinte: (user: AuthUser) => void): () => void {
  ouvintesDeRenovacao.add(ouvinte)
  return () => ouvintesDeRenovacao.delete(ouvinte)
}

// Guarda o token de acesso de um login ou de uma renovação; o refresh token já veio no cookie, e a
// chave antiga (de outra sessão ou da transição) sai.
export function guardarSessao(sessao: LoginResponse) {
  localStorage.setItem(TOKEN_KEY, sessao.token)
  localStorage.removeItem(REFRESH_KEY)
}

export function limparSessao() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(REFRESH_KEY)
}

// Só as rotas de sessão levam e recebem o cookie do refresh token.
const COM_COOKIE = { withCredentials: true }

// Transição: sessão de antes do cookie ainda tem o refresh token no localStorage. Ele vai uma vez
// no corpo; a resposta grava o cookie e a chave sai.
const corpoDaTransicao = (antigo: string | null) => (antigo ? { refreshToken: antigo } : {})

// Sair: revoga a família e apaga o cookie no backend (melhor esforço, sem travar a saída) e limpa o
// armazenamento.
export function sairDaSessao() {
  const antigo = localStorage.getItem(REFRESH_KEY)
  limparSessao()
  api.post(ROTA_LOGOUT, corpoDaTransicao(antigo), COM_COOKIE).catch(() => {})
}

// Só o servidor dizendo que a conta não tem mais acesso (403/404) apaga a sessão no bootstrap.
// O 401 o interceptor já tratou (renovou, ou encerrou e recarregou); rede caída e 5xx não derrubam.
export function sessaoRecusada(err: unknown): boolean {
  const status = (err as { response?: { status?: number } } | null)?.response?.status
  return status === 403 || status === 404
}

const statusDe = (err: unknown) => (err as { response?: { status?: number } } | null)?.response?.status

// 409: a outra aba está renovando ao mesmo tempo (o cookie é um só). Espera (até ~3 s) ela gravar o
// token de acesso novo no armazenamento; o cookie novo que ela recebeu já vale para esta aba.
async function outraAbaRenovou(acessoAnterior: string | null): Promise<boolean> {
  for (let i = 0; i < 12; i += 1) {
    if (localStorage.getItem(TOKEN_KEY) !== acessoAnterior) return true
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  return false
}

async function renovar(): Promise<void> {
  const acessoAnterior = localStorage.getItem(TOKEN_KEY)
  try {
    const { data } = await api.post<RenovacaoResponse>(
      ROTA_REFRESH,
      corpoDaTransicao(localStorage.getItem(REFRESH_KEY)),
      COM_COOKIE,
    )
    guardarSessao(data)
    ouvintesDeRenovacao.forEach((ouvinte) => ouvinte(data.user))
  } catch (err) {
    if (statusDe(err) === 409 && (await outraAbaRenovou(acessoAnterior))) return
    throw err
  }
}

// Uma renovação por vez: as requisições que falharam juntas esperam a mesma promessa.
let renovacaoEmCurso: Promise<void> | null = null
function renovarSessao(): Promise<void> {
  renovacaoEmCurso ??= renovar().finally(() => {
    renovacaoEmCurso = null
  })
  return renovacaoEmCurso
}

function encerrarSessao() {
  limparSessao()
  window.location.reload()
}

type ConfigRepetivel = InternalAxiosRequestConfig & { _renovada?: boolean }

// Response interceptor: 401 renova a sessão (pelo cookie) e repete a requisição uma vez; sem sessão
// ou sem sucesso, limpa a sessão e recarrega (volta ao Gatekeeper).
// Fora do jogo ficam as rotas de login, da renovação e da saída: ali o 401 é tentativa recusada
// (senha errada, Google recusado, refresh inválido), não sessão expirada. O erro
// volta para a tela sem recarregar, e a sessão já guardada continua valendo.
// Renovação que não deu por rede caída ou 5xx não derruba a sessão: devolve o erro original.
api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const config: ConfigRepetivel | undefined = err.config
    if (err.response?.status !== 401 || !config || ROTAS_SEM_RENOVACAO.includes(config.url ?? '')) {
      return Promise.reject(err)
    }
    if (config._renovada) {
      encerrarSessao()
      return Promise.reject(err)
    }

    if (!localStorage.getItem(TOKEN_KEY)) {
      encerrarSessao()
      return Promise.reject(err)
    }

    // Outra renovação (aba ao lado, ou a que acabou de terminar aqui) já trocou o JWT que esta
    // requisição levou: basta repetir com o atual, sem gastar outro refresh token.
    if (config.headers.Authorization !== `Bearer ${localStorage.getItem(TOKEN_KEY)}`) {
      config._renovada = true
      return api(config)
    }

    try {
      await renovarSessao()
    } catch (falha) {
      if ([401, 403, 409].includes(statusDe(falha) ?? 0)) encerrarSessao()
      return Promise.reject(err)
    }
    config._renovada = true
    return api(config)
  },
)

// ── Tipos ──────────────────────────────────────────────────────────────────────
export interface AuthUser {
  id: string
  email: string
  nome: string
  isMember: boolean
  memberUntil: string | null
}

export interface LoginResponse {
  token: string
  user: AuthUser
}

export type RenovacaoResponse = LoginResponse

// ── Chamadas de auth ────────────────────────────────────────────────────────────
// Os logins gravam o cookie do refresh token: por isso vão com credenciais.
export const loginUser = (email: string, password: string) =>
  api.post<LoginResponse>(ROTA_LOGIN, { email, password }, COM_COOKIE)

export const loginWithGoogle = (idToken: string) =>
  api.post<LoginResponse>(ROTA_GOOGLE, { idToken }, COM_COOKIE)

// Login único: troca o código de uso único que o "Abrir" do Meu Ecoo levou na URL (ver loginUnico.ts).
export const loginComMeuEcoo = (codigo: string) =>
  api.post<LoginResponse>(ROTA_MEU_ECOO, { codigo }, COM_COOKIE)

export const getMe = () => api.get<AuthUser>('/api/auth/me')

export default api
