import { useEffect, useMemo, useState, useCallback } from 'react'
import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'
import type {
  AppUser,
  Branch,
  Company,
  Department,
  IntegrationItem,
  Plan,
  SystemRole,
  UserProfile,
} from '@/types'
import {
  authService,
  fetchBranches,
  fetchCompanies,
  fetchDepartments,
  fetchIntegrations,
  fetchPlans,
  fetchProfiles,
  fetchUsers,
  createRecord,
  updateRecord,
  deleteRecord,
} from '@/services/backend'
import {
  mapBranch,
  mapCompany,
  mapDepartment,
  mapIntegration,
  mapPlan,
  mapProfile,
  mapUser,
} from '@/services/mappers'
import { isSuperadmin } from '@/services/permissions'

export type LoadState = 'restoring' | 'loading' | 'ready' | 'anonymous' | 'error'

interface AppContextValue {
  currentUser: AppUser | null
  loadState: LoadState
  loading: boolean
  error: string | null

  companies: Company[]
  branches: Branch[]
  departments: Department[]
  users: AppUser[]
  profiles: UserProfile[]
  plans: Plan[]
  integrations: IntegrationItem[]

  login: (email: string, password: string) => Promise<void>
  logout: () => void
  requestPasswordReset: (email: string) => Promise<{ emailSent: boolean; error?: string }>
  validateResetToken: (email: string, token: string) => Promise<void>
  resetPassword: (email: string, token: string, password: string) => Promise<void>

  createCompany: (data: Partial<Company>) => Promise<Company>
  updateCompany: (id: string, data: Partial<Company>) => Promise<Company>
  deleteCompany: (id: string) => Promise<void>

  createBranch: (data: Partial<Branch>) => Promise<Branch>
  updateBranch: (id: string, data: Partial<Branch>) => Promise<Branch>
  deleteBranch: (id: string) => Promise<void>

  createDepartment: (data: Partial<Department>) => Promise<Department>
  updateDepartment: (id: string, data: Partial<Department>) => Promise<Department>
  deleteDepartment: (id: string) => Promise<void>

  createPlan: (data: Partial<Plan>) => Promise<Plan>
  updatePlan: (id: string, data: Partial<Plan>) => Promise<Plan>
  deletePlan: (id: string) => Promise<void>

  createProfile: (data: Partial<UserProfile>) => Promise<UserProfile>
  updateProfile: (id: string, data: Partial<UserProfile>) => Promise<UserProfile>
  deleteProfile: (id: string) => Promise<void>

  createUser: (data: Partial<AppUser> & { password?: string }) => Promise<AppUser>
  updateUser: (id: string, data: Partial<AppUser> & { password?: string }) => Promise<AppUser>
  deleteUser: (id: string) => Promise<void>

  updateIntegrationCredentials: (
    integrationId: string,
    credentials: Record<string, string>,
  ) => Promise<{ credentialsConfigured: boolean; credentialsSummary: string }>

  can: (module: string, action: 'view' | 'create' | 'edit' | 'delete' | 'admin') => boolean
  refreshAll: () => Promise<void>
}

const AppContext = createContext<AppContextValue | null>(null)

const toPB = (data: Record<string, any>): Record<string, any> => {
  const out: Record<string, any> = {}
  for (const [k, v] of Object.entries(data)) {
    if (k === 'password' || k === 'id' || k === 'createdAt') continue
    out[k] = v === undefined ? null : v
  }
  return out
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null)
  const [loadState, setLoadState] = useState<LoadState>('restoring')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [companies, setCompanies] = useState<Company[]>([])
  const [branches, setBranches] = useState<Branch[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [users, setUsers] = useState<AppUser[]>([])
  const [profiles, setProfiles] = useState<UserProfile[]>([])
  const [plans, setPlans] = useState<Plan[]>([])
  const [integrations, setIntegrations] = useState<IntegrationItem[]>([])

  // Restaura sessão do authStore (localStorage fica só como cache de sessão);
  // o token é revalidado no servidor via authRefresh.
  useEffect(() => {
    let cancelled = false
    const restore = async () => {
      try {
        const { default: pb } = await import('@/lib/pocketbase/client')
        if (pb.authStore.isValid && (pb.authStore.record as any)?.id) {
          const fresh = await pb.collection('users').authRefresh()
          if (!cancelled) setCurrentUser(mapUser(fresh.record as unknown as Record<string, any>))
        }
      } catch {
        try {
          const { default: pb } = await import('@/lib/pocketbase/client')
          pb.authStore.clear()
        } catch {
          /* noop */
        }
      } finally {
        if (!cancelled) setLoadState((s) => (s === 'restoring' ? 'anonymous' : s))
      }
    }
    restore()
    return () => {
      cancelled = true
    }
  }, [])

  const refreshAll = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [c, b, d, u, p, pl, integ] = await Promise.all([
        fetchCompanies(),
        fetchBranches(),
        fetchDepartments(),
        fetchUsers(),
        fetchProfiles(),
        fetchPlans(),
        fetchIntegrations(),
      ])
      setCompanies(c)
      setBranches(b)
      setDepartments(d)
      setUsers(u)
      setProfiles(p)
      setPlans(pl)
      setIntegrations(integ)
      setLoadState('ready')
    } catch (e: any) {
      setError(e?.message || 'Falha ao carregar dados do servidor')
      setLoadState('error')
    } finally {
      setLoading(false)
    }
  }, [])

  // Renovação de sessão dentro da validade: a cada 10 minutos E sempre que o
  // usuário volta à aba (visibilitychange/focus) chama authRefresh (mecanismo
  // oficial do PocketBase; token curto renovado, nada de token permanente).
  // Single-flight: chamadas simultâneas compartilham a mesma promessa —
  // requisições paralelas não disparam N refreshes nem 401 cruzados.
  useEffect(() => {
    if (!currentUser) return
    let cancelled = false
    let inFlight: Promise<void> | null = null

    const refresh = async () => {
      if (inFlight) return inFlight
      inFlight = (async () => {
        try {
          const { default: pb } = await import('@/lib/pocketbase/client')
          if (!pb.authStore.isValid || cancelled) return
          await pb.collection('users').authRefresh()
        } catch (e: unknown) {
          if (cancelled) return
          // Só desloga em 401/403 (token revogado/expirado). Falha de rede
          // (offline, 5xx) NÃO derruba a sessão — o usuário não perde o que
          // estava digitando por instabilidade momentânea.
          const status = (e as { status?: number })?.status
          if (status === 401 || status === 403) {
            authService.logout()
            setCurrentUser(null)
            setLoadState('anonymous')
            const { toast } = await import('@/hooks/use-toast')
            toast({
              title: 'Sua sessão expirou',
              description: 'Faça login novamente para continuar usando o sistema.',
              variant: 'destructive',
            })
          }
        } finally {
          inFlight = null
        }
      })()
      return inFlight
    }

    const REFRESH_INTERVAL_MS = 10 * 60 * 1000
    const timer = setInterval(refresh, REFRESH_INTERVAL_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)

    return () => {
      cancelled = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [currentUser])

  // Carrega dados quando o usuário loga; limpa quando desloga.
  useEffect(() => {
    if (currentUser) {
      refreshAll()
    } else {
      setCompanies([])
      setBranches([])
      setDepartments([])
      setUsers([])
      setProfiles([])
      setPlans([])
      setIntegrations([])
    }
  }, [currentUser, refreshAll])

  // ------------------------------------------------------------------- auth

  const login = useCallback(async (email: string, password: string) => {
    setLoading(true)
    try {
      const user = await authService.login(email, password)
      setCurrentUser(user)
    } finally {
      setLoading(false)
    }
  }, [])

  const logout = useCallback(() => {
    authService.logout()
    setCurrentUser(null)
    setLoadState('anonymous')
  }, [])

  const requestPasswordReset = useCallback(async (email: string) => {
    return authService.requestPasswordReset(email)
  }, [])

  const validateResetToken = useCallback(async (email: string, token: string) => {
    return authService.validateResetToken(email, token)
  }, [])

  const resetPassword = useCallback(async (email: string, token: string, password: string) => {
    return authService.resetPassword(email, token, password)
  }, [])

  // -------------------------------------------------------------- mutations

  const createCompany = useCallback(async (data: Partial<Company>) => {
    const rec = await createRecord('companies', toPB(data))
    const mapped = mapCompany(rec as unknown as Record<string, any>)
    setCompanies((prev) => [mapped, ...prev])
    return mapped
  }, [])

  const updateCompany = useCallback(async (id: string, data: Partial<Company>) => {
    const rec = await updateRecord('companies', id, toPB(data))
    const mapped = mapCompany(rec as unknown as Record<string, any>)
    setCompanies((prev) => prev.map((c) => (c.id === id ? mapped : c)))
    return mapped
  }, [])

  const deleteCompany = useCallback(async (id: string) => {
    await deleteRecord('companies', id)
    setCompanies((prev) => prev.filter((c) => c.id !== id))
  }, [])

  const createBranch = useCallback(async (data: Partial<Branch>) => {
    const rec = await createRecord('branches', toPB(data))
    const mapped = mapBranch(rec as unknown as Record<string, any>)
    setBranches((prev) => [mapped, ...prev])
    return mapped
  }, [])

  const updateBranch = useCallback(async (id: string, data: Partial<Branch>) => {
    const rec = await updateRecord('branches', id, toPB(data))
    const mapped = mapBranch(rec as unknown as Record<string, any>)
    setBranches((prev) => prev.map((b) => (b.id === id ? mapped : b)))
    return mapped
  }, [])

  const deleteBranch = useCallback(async (id: string) => {
    await deleteRecord('branches', id)
    setBranches((prev) => prev.filter((b) => b.id !== id))
  }, [])

  const createDepartment = useCallback(async (data: Partial<Department>) => {
    const rec = await createRecord('departments', toPB(data))
    const mapped = mapDepartment(rec as unknown as Record<string, any>)
    setDepartments((prev) => [mapped, ...prev])
    return mapped
  }, [])

  const updateDepartment = useCallback(async (id: string, data: Partial<Department>) => {
    const rec = await updateRecord('departments', id, toPB(data))
    const mapped = mapDepartment(rec as unknown as Record<string, any>)
    setDepartments((prev) => prev.map((d) => (d.id === id ? mapped : d)))
    return mapped
  }, [])

  const deleteDepartment = useCallback(async (id: string) => {
    await deleteRecord('departments', id)
    setDepartments((prev) => prev.filter((d) => d.id !== id))
  }, [])

  const createPlan = useCallback(async (data: Partial<Plan>) => {
    const rec = await createRecord('plans', toPB(data))
    const mapped = mapPlan(rec as unknown as Record<string, any>)
    setPlans((prev) => [mapped, ...prev])
    return mapped
  }, [])

  const updatePlan = useCallback(async (id: string, data: Partial<Plan>) => {
    const rec = await updateRecord('plans', id, toPB(data))
    const mapped = mapPlan(rec as unknown as Record<string, any>)
    setPlans((prev) => prev.map((p) => (p.id === id ? mapped : p)))
    return mapped
  }, [])

  const deletePlan = useCallback(async (id: string) => {
    await deleteRecord('plans', id)
    setPlans((prev) => prev.filter((p) => p.id !== id))
  }, [])

  const createProfile = useCallback(async (data: Partial<UserProfile>) => {
    const rec = await createRecord('profiles', toPB(data))
    const mapped = mapProfile(rec as unknown as Record<string, any>)
    setProfiles((prev) => [mapped, ...prev])
    return mapped
  }, [])

  const updateProfile = useCallback(async (id: string, data: Partial<UserProfile>) => {
    const rec = await updateRecord('profiles', id, toPB(data))
    const mapped = mapProfile(rec as unknown as Record<string, any>)
    setProfiles((prev) => prev.map((p) => (p.id === id ? mapped : p)))
    return mapped
  }, [])

  const deleteProfile = useCallback(async (id: string) => {
    await deleteRecord('profiles', id)
    setProfiles((prev) => prev.filter((p) => p.id !== id))
  }, [])

  const createUser = useCallback(async (data: Partial<AppUser> & { password?: string }) => {
    const payload = toPB(data)
    if (data.password) {
      payload.password = data.password
      payload.passwordConfirm = data.password
    }
    const rec = await createRecord('users', payload)
    const mapped = mapUser(rec as unknown as Record<string, any>)
    setUsers((prev) => [mapped, ...prev])
    return mapped
  }, [])

  const updateUser = useCallback(
    async (id: string, data: Partial<AppUser> & { password?: string }) => {
      const payload = toPB(data)
      if (data.password) {
        payload.password = data.password
        payload.passwordConfirm = data.password
      }
      const rec = await updateRecord('users', id, payload)
      const mapped = mapUser(rec as unknown as Record<string, any>)
      setUsers((prev) => prev.map((u) => (u.id === id ? mapped : u)))
      return mapped
    },
    [],
  )

  const deleteUser = useCallback(async (id: string) => {
    await deleteRecord('users', id)
    setUsers((prev) => prev.filter((u) => u.id !== id))
  }, [])

  const updateIntegrationCredentials = useCallback(
    async (integrationId: string, credentials: Record<string, string>) => {
      const { default: pb } = await import('@/lib/pocketbase/client')
      const res = (await pb.send(`/backend/v1/integrations/${integrationId}/credentials`, {
        method: 'POST',
        body: { credentials },
      })) as { credentialsSummary?: string }
      const summary = res?.credentialsSummary || 'Credenciais salvas (criptografadas no servidor)'
      setIntegrations((prev) =>
        prev.map((i) =>
          i.id === integrationId
            ? {
                ...i,
                credentialsConfigured: true,
                credentialsSummary: summary,
                status: 'connected',
              }
            : i,
        ),
      )
      return { credentialsConfigured: true, credentialsSummary: summary }
    },
    [],
  )

  const can = useCallback(
    (module: string, action: 'view' | 'create' | 'edit' | 'delete' | 'admin') => {
      if (!currentUser) return false
      if (isSuperadmin(currentUser)) return true
      const profile = profiles.find((p) => p.id === currentUser.profileId)
      if (!profile) return false
      const entry = profile.permissions?.find((p) => p.module === module)
      if (!entry) return false
      const key = ('can' + action.charAt(0).toUpperCase() + action.slice(1)) as
        | 'canView'
        | 'canCreate'
        | 'canEdit'
        | 'canDelete'
        | 'canAdmin'
      return !!entry[key]
    },
    [currentUser, profiles],
  )

  const value = useMemo<AppContextValue>(
    () => ({
      currentUser,
      loadState,
      loading,
      error,
      companies,
      branches,
      departments,
      users,
      profiles,
      plans,
      integrations,
      login,
      logout,
      requestPasswordReset,
      validateResetToken,
      resetPassword,
      createCompany,
      updateCompany,
      deleteCompany,
      createBranch,
      updateBranch,
      deleteBranch,
      createDepartment,
      updateDepartment,
      deleteDepartment,
      createPlan,
      updatePlan,
      deletePlan,
      createProfile,
      updateProfile,
      deleteProfile,
      createUser,
      updateUser,
      deleteUser,
      updateIntegrationCredentials,
      can,
      refreshAll,
    }),
    [
      currentUser,
      loadState,
      loading,
      error,
      companies,
      branches,
      departments,
      users,
      profiles,
      plans,
      integrations,
      login,
      logout,
      requestPasswordReset,
      validateResetToken,
      resetPassword,
      createCompany,
      updateCompany,
      deleteCompany,
      createBranch,
      updateBranch,
      deleteBranch,
      createDepartment,
      updateDepartment,
      deleteDepartment,
      createPlan,
      updatePlan,
      deletePlan,
      createProfile,
      updateProfile,
      deleteProfile,
      createUser,
      updateUser,
      deleteUser,
      updateIntegrationCredentials,
      can,
      refreshAll,
    ],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp deve ser usado dentro de AppProvider')
  return ctx
}
