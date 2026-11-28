import PocketBase from 'pocketbase'

// A URL do backend Skip Cloud é injetada pelo próprio ambiente do scaffold
// (a PocketBase detecta automaticamente a API da instância conectada).
// Nunca definir manualmente via env var — o scaffold resolve a URL correta.
export const pb = new PocketBase()
export default pb
