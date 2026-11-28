import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { isUnauthorized, getErrorMessage } from '@/lib/pocketbase/errors'
import pb from '@/lib/pocketbase/client'
import { toast } from 'sonner'

/**
 * Sessão expirada (401): avisa claramente (nunca "Something went wrong"),
 * limpa o authStore e manda para o login — uma única vez por expiração.
 */
export function useSessionExpiry() {
  const navigate = useNavigate()

  return useCallback(() => {
    if (!pb.authStore.isValid) return // já tratado (logout ou outro handler)
    pb.authStore.clear()
    toast.error('Sua sessão expirou. Faça login novamente para continuar.', { duration: 6000 })
    navigate('/login', { replace: true })
  }, [navigate])
}

/**
 * Converte um erro de chamada ao backend em mensagem para o usuário e, quando
 * for 401, dispara o fluxo de sessão expirada. Use onde hoje só há
 * getErrorMessage(e): o toast passa a mostrar a mensagem real do servidor.
 */
export function useApiError() {
  const handleSessionExpiry = useSessionExpiry()

  return useCallback(
    (error: unknown): string => {
      if (isUnauthorized(error)) {
        handleSessionExpiry()
        return 'Sua sessão expirou. Faça login novamente para continuar.'
      }
      return getErrorMessage(error)
    },
    [handleSessionExpiry],
  )
}
