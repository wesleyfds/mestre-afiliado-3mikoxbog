import pb from '@/lib/pocketbase/client'
import {
  mapCompany,
  mapPlan,
  mapUser,
  mapProfile,
  mapBranch,
  mapDepartment,
  mapIntegration,
} from './mappers'
import type {
  AppUser,
  Branch,
  Company,
  Department,
  IntegrationItem,
  Plan,
  UserProfile,
} from '@/types'

// ------------------------------------------------------------------ helpers

/** AuthStore do PocketBase já persiste o token + model em localStorage por padrão. */
export const restoreSession = (): AppUser | null => {
  const model = pb.authStore.record as unknown as Record<string, any>
  if (!pb.authStore.isValid || !model?.id) return null
  return mapUser(model)
}

export const onAuthChange = (cb: () => void): (() => void) => {
  const unsubscribe = pb.authStore.onChange(cb)
  return unsubscribe
}

// -------------------------------------------------------------------- auth

export const authService = {
  login: async (email: string, password: string): Promise<AppUser> => {
    const auth = await pb.collection('users').authWithPassword(email.trim().toLowerCase(), password)
    return mapUser(auth.record as unknown as Record<string, any>)
  },

  logout: () => {
    pb.authStore.clear()
  },

  requestPasswordReset: async (email: string): Promise<{ emailSent: boolean; error?: string }> => {
    const res = await pb.send('/backend/v1/auth/forgot-password', {
      method: 'POST',
      body: { email: email.trim().toLowerCase() },
    })
    return { emailSent: !!res?.emailSent, error: res?.emailError || undefined }
  },

  validateResetToken: async (email: string, token: string): Promise<void> => {
    await pb.send('/backend/v1/auth/validate-reset-token', {
      method: 'POST',
      body: { email: email.trim().toLowerCase(), token: token.trim() },
    })
  },

  resetPassword: async (email: string, token: string, password: string): Promise<void> => {
    await pb.send('/backend/v1/auth/reset-password', {
      method: 'POST',
      body: { email: email.trim().toLowerCase(), token: token.trim(), password },
    })
  },

  /** Permissões resolvidas no servidor (fonte da verdade além das API rules). */
  serverPermissions: async (): Promise<{ role: string; permissions: unknown | null }> => {
    return await pb.send('/backend/v1/auth/permissions', { method: 'GET' })
  },
}

// ------------------------------------------------------------------ reading

export const fetchCompanies = async (): Promise<Company[]> => {
  const recs = await pb.collection('companies').getFullList({ sort: '-created' })
  return recs.map(mapCompany)
}

export const fetchPlans = async (): Promise<Plan[]> => {
  const recs = await pb.collection('plans').getFullList({ sort: '-created' })
  return recs.map(mapPlan)
}

export const fetchProfiles = async (): Promise<UserProfile[]> => {
  const recs = await pb.collection('profiles').getFullList({ sort: '-created' })
  return recs.map(mapProfile)
}

export const fetchUsers = async (): Promise<AppUser[]> => {
  const recs = await pb.collection('users').getFullList({ sort: '-created' })
  return recs.map(mapUser)
}

export const fetchBranches = async (): Promise<Branch[]> => {
  const recs = await pb.collection('branches').getFullList({ sort: '-created' })
  return recs.map(mapBranch)
}

export const fetchDepartments = async (): Promise<Department[]> => {
  const recs = await pb.collection('departments').getFullList({ sort: '-created' })
  return recs.map(mapDepartment)
}

export const fetchIntegrations = async (): Promise<IntegrationItem[]> => {
  const recs = await pb.collection('integrations').getFullList({ sort: 'name' })
  return recs.map(mapIntegration)
}

// ----------------------------------------------------------------- writing

export const createRecord = async (collection: string, data: Record<string, any>) => {
  return await pb.collection(collection).create(data)
}

export const updateRecord = async (collection: string, id: string, data: Record<string, any>) => {
  return await pb.collection(collection).update(id, data)
}

export const deleteRecord = async (collection: string, id: string) => {
  return await pb.collection(collection).delete(id)
}
