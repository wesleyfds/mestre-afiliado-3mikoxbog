import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

export function extractFieldErrors(error: unknown): FieldErrors {
  if (!(error instanceof ClientResponseError)) return {}
  const data = error.response?.data
  if (!data || typeof data !== 'object') return {}
  const errors: FieldErrors = {}
  for (const [field, detail] of Object.entries(data)) {
    if (
      detail &&
      typeof detail === 'object' &&
      'message' in detail &&
      typeof (detail as { message: unknown }).message === 'string'
    ) {
      errors[field] = (detail as { message: string }).message
    }
  }
  return errors
}

/** A sessão expirou? (401 do servidor, antes de qualquer lógica de rota) */
export function isUnauthorized(error: unknown): boolean {
  return error instanceof ClientResponseError && error.status === 401
}

/**
 * Mensagem de erro real do servidor — nunca um "Something went wrong" genérico.
 * Ordem: campos validados (data.field.message) → message → error → fallback.
 */
export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? error.message : 'Erro inesperado.'
  }

  const fieldMsgs = Object.values(extractFieldErrors(error))
  if (fieldMsgs.length > 0) return fieldMsgs.join(' ')

  const res = error.response as Record<string, unknown> | undefined
  const candidates = [res?.message, res?.error]
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) return candidate.trim()
  }

  // O PocketBase devolve "Something went wrong while processing your request."
  // para exceções do servidor (hooks): substitui por algo acionável ao usuário.
  if (error.status >= 500 || /something went wrong/i.test(error.message || '')) {
    return (
      'Erro no servidor ao processar a solicitação. Tente novamente e, se persistir, ' +
      'os logs do backend têm o detalhe (ver painel de logs).'
    )
  }

  if (isUnauthorized(error)) {
    return 'Sessão expirada. Faça login novamente para continuar.'
  }

  return error.message || 'Erro inesperado.'
}
