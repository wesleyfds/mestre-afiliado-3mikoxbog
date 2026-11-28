import PocketBase from 'pocketbase'

// A URL base do backend Skip Cloud (PocketBase) vem do ambiente do frontend.
// NUNCA usar a origin da janela (window.location.origin): no preview, esse host
// serve apenas o site estático e responde 405 para /api/*.
const baseUrl = import.meta.env.VITE_POCKETBASE_URL

if (!baseUrl) {
  // Falha rápido e explícito em desenvolvimento: sem a variável, todas as
  // requisições iriam para o host estático e quebrariam com 405.
  throw new Error(
    'VITE_POCKETBASE_URL não definida: configure a URL pública do backend Skip Cloud.',
  )
}

const pb = new PocketBase(baseUrl)

export default pb
