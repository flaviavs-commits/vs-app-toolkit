// Origens permitidas no CORS. Em produção a URL do frontend é obrigatória: sem ela o backend recusa
// subir, em vez de rodar com CORS quebrado e sem nenhum aviso. `FRONTEND_URL` aceita uma lista
// separada por vírgula (o endereço novo em meuecoo.com e o antigo na Vercel, durante a mudança).
// Fora de produção reflete a origem do pedido (`true`): `*` não vale com credenciais (cookie).
export function corsOrigin(env: NodeJS.ProcessEnv = process.env): true | string | string[] {
  if (env.NODE_ENV !== 'production') return true

  const origens = (env.FRONTEND_URL ?? '')
    .split(',')
    .map((origem) => origem.trim().replace(/\/+$/, ''))
    .filter(Boolean)
  if (origens.length === 0) {
    throw new Error(
      'FRONTEND_URL é obrigatória com NODE_ENV=production: defina a URL exata do frontend (sem barra no final).',
    )
  }
  return origens.length === 1 ? origens[0] : origens
}
