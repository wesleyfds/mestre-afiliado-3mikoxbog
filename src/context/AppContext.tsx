import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from 'react'
import {
  Company,
  Branch,
  Department,
  Plan,
  AppUser,
  UserProfile,
  IntegrationItem,
  ModuleKey,
} from '@/types'
import {
  INITIAL_COMPANIES,
  INITIAL_BRANCHES,
  INITIAL_DEPARTMENTS,
  INITIAL_PLANS,
  INITIAL_USERS,
  INITIAL_PROFILES,
  INITIAL_INTEGRATIONS,
  MODULE_DEFINITIONS,
} from '@/data/initialData'

interface AuthState {
  currentUser: AppUser | null
  activeCompanyId: string | null
}

interface AppContextType {
  // Auth state
  currentUser: AppUser | null
  activeCompany: Company | null
  activeCompanyId: string | null
  isSuperAdmin: boolean
  isCompanyAdmin: boolean
  login: (email: string, password?: string) => { success: boolean; message?: string }
  logout: () => void
  switchActiveCompany: (companyId: string) => void

  // Data collections
  companies: Company[]
  branches: Branch[]
  departments: Department[]
  plans: Plan[]
  users: AppUser[]
  profiles: UserProfile[]
  integrations: IntegrationItem[]

  // Methods for companies
  createCompany: (company: Omit<Company, 'id' | 'createdAt'>) => Company
  updateCompany: (id: string, updates: Partial<Company>) => void
  toggleCompanyStatus: (id: string) => void

  // Methods for branches
  createBranch: (branch: Omit<Branch, 'id'>) => Branch
  updateBranch: (id: string, updates: Partial<Branch>) => void
  deleteBranch: (id: string) => void

  // Methods for departments
  createDepartment: (dept: Omit<Department, 'id'>) => Department
  updateDepartment: (id: string, updates: Partial<Department>) => void
  deleteDepartment: (id: string) => void

  // Methods for plans & modules
  createPlan: (plan: Omit<Plan, 'id'>) => Plan
  updatePlan: (id: string, updates: Partial<Plan>) => void
  toggleCompanyModule: (companyId: string, moduleKey: ModuleKey, enabled: boolean) => void

  // Methods for users & profiles
  createUser: (user: Omit<AppUser, 'id' | 'createdAt'>) => AppUser
  updateUser: (id: string, updates: Partial<AppUser>) => void
  toggleUserStatus: (id: string) => void
  createProfile: (profile: Omit<UserProfile, 'id'>) => UserProfile
  updateProfile: (id: string, updates: Partial<UserProfile>) => void

  // Methods for integrations
  updateIntegration: (id: string, updates: Partial<IntegrationItem>) => void

  // Helper check for active modules
  isModuleEnabledForActiveCompany: (moduleKey: ModuleKey) => boolean
  getAvailableModulesForCompany: (company: Company) => ModuleKey[]
  resetToInitialDemoData: () => void
}

const STORAGE_KEYS = {
  COMPANIES: 'ma_companies_v1',
  BRANCHES: 'ma_branches_v1',
  DEPARTMENTS: 'ma_departments_v1',
  PLANS: 'ma_plans_v1',
  USERS: 'ma_users_v1',
  PROFILES: 'ma_profiles_v1',
  INTEGRATIONS: 'ma_integrations_v1',
  AUTH: 'ma_auth_v1',
}

const AppContext = createContext<AppContextType | undefined>(undefined)

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function saveToStorage<T>(key: string, data: T) {
  try {
    localStorage.setItem(key, JSON.stringify(data))
  } catch (err) {
    console.error(`Erro ao salvar no localStorage para chave ${key}`, err)
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Initial states from localStorage or defaults
  const [companies, setCompanies] = useState<Company[]>(() =>
    loadFromStorage(STORAGE_KEYS.COMPANIES, INITIAL_COMPANIES),
  )
  const [branches, setBranches] = useState<Branch[]>(() =>
    loadFromStorage(STORAGE_KEYS.BRANCHES, INITIAL_BRANCHES),
  )
  const [departments, setDepartments] = useState<Department[]>(() =>
    loadFromStorage(STORAGE_KEYS.DEPARTMENTS, INITIAL_DEPARTMENTS),
  )
  const [plans, setPlans] = useState<Plan[]>(() =>
    loadFromStorage(STORAGE_KEYS.PLANS, INITIAL_PLANS),
  )
  const [users, setUsers] = useState<AppUser[]>(() =>
    loadFromStorage(STORAGE_KEYS.USERS, INITIAL_USERS),
  )
  const [profiles, setProfiles] = useState<UserProfile[]>(() =>
    loadFromStorage(STORAGE_KEYS.PROFILES, INITIAL_PROFILES),
  )
  const [integrations, setIntegrations] = useState<IntegrationItem[]>(() =>
    loadFromStorage(STORAGE_KEYS.INTEGRATIONS, INITIAL_INTEGRATIONS),
  )

  // Auth state
  const [authState, setAuthState] = useState<AuthState>(() => {
    const saved = loadFromStorage<AuthState | null>(STORAGE_KEYS.AUTH, null)
    if (saved && saved.currentUser) {
      return saved
    }
    // Default logged in as Superadmin on first load for rapid access and exploration
    const defaultUser = INITIAL_USERS[0]
    return {
      currentUser: defaultUser,
      activeCompanyId: 'comp_crystallife',
    }
  })

  // Sync state changes to storage
  useEffect(() => saveToStorage(STORAGE_KEYS.COMPANIES, companies), [companies])
  useEffect(() => saveToStorage(STORAGE_KEYS.BRANCHES, branches), [branches])
  useEffect(() => saveToStorage(STORAGE_KEYS.DEPARTMENTS, departments), [departments])
  useEffect(() => saveToStorage(STORAGE_KEYS.PLANS, plans), [plans])
  useEffect(() => saveToStorage(STORAGE_KEYS.USERS, users), [users])
  useEffect(() => saveToStorage(STORAGE_KEYS.PROFILES, profiles), [profiles])
  useEffect(() => saveToStorage(STORAGE_KEYS.INTEGRATIONS, integrations), [integrations])
  useEffect(() => saveToStorage(STORAGE_KEYS.AUTH, authState), [authState])

  const currentUser = authState.currentUser
  const isSuperAdmin = currentUser?.role === 'superadmin'

  // Active company resolution
  const activeCompany = useMemo(() => {
    if (!currentUser) return null
    if (!isSuperAdmin && currentUser.companyId) {
      return companies.find((c) => c.id === currentUser.companyId) || companies[0] || null
    }
    if (authState.activeCompanyId) {
      const match = companies.find((c) => c.id === authState.activeCompanyId)
      if (match) return match
    }
    return companies[0] || null
  }, [currentUser, isSuperAdmin, authState.activeCompanyId, companies])

  const isCompanyAdmin =
    isSuperAdmin ||
    (currentUser?.role === 'company_admin' && currentUser?.companyId === activeCompany?.id)

  // Login handler
  const login = useCallback(
    (email: string, password = 'demo'): { success: boolean; message?: string } => {
      const trimmed = email.trim().toLowerCase()
      const found = users.find((u) => u.email.toLowerCase() === trimmed)
      if (!found) {
        return { success: false, message: 'Usuário não encontrado com este e-mail.' }
      }
      if (!found.active) {
        return { success: false, message: 'Esta conta de usuário está desativada no sistema.' }
      }
      // Demo password check - matches stored or accepts "demo"
      if (found.password && found.password !== password && password !== 'demo') {
        return { success: false, message: 'Senha incorreta. Use a senha de demonstração.' }
      }

      const defaultCompany = found.companyId || companies[0]?.id || 'comp_crystallife'
      setAuthState({
        currentUser: found,
        activeCompanyId: defaultCompany,
      })
      return { success: true }
    },
    [users, companies],
  )

  const logout = useCallback(() => {
    setAuthState({
      currentUser: null,
      activeCompanyId: null,
    })
  }, [])

  const switchActiveCompany = useCallback(
    (companyId: string) => {
      if (!isSuperAdmin) return
      setAuthState((prev) => ({
        ...prev,
        activeCompanyId: companyId,
      }))
    },
    [isSuperAdmin],
  )

  // Available modules calculation
  const getAvailableModulesForCompany = useCallback(
    (company: Company): ModuleKey[] => {
      // If company has explicit custom enabled modules, use them
      if (company.customEnabledModules && company.customEnabledModules.length > 0) {
        return company.customEnabledModules
      }
      // Otherwise fallback to company's plan modules
      const plan = plans.find((p) => p.id === company.planId)
      if (plan) {
        return plan.enabledModules
      }
      return ['dashboard', 'attendance', 'crm', 'settings']
    },
    [plans],
  )

  const isModuleEnabledForActiveCompany = useCallback(
    (moduleKey: ModuleKey): boolean => {
      // Core modules always accessible
      if (['dashboard', 'settings'].includes(moduleKey)) return true
      // Superadmin administrative modules
      if (['companies', 'plans'].includes(moduleKey)) {
        return isSuperAdmin
      }
      // Integrations & Users can be viewed by admins
      if (['users', 'integrations'].includes(moduleKey)) {
        return isSuperAdmin || isCompanyAdmin
      }
      // Commercial modules depend on company plan
      if (!activeCompany) return false
      const enabledModules = getAvailableModulesForCompany(activeCompany)
      return enabledModules.includes(moduleKey)
    },
    [isSuperAdmin, isCompanyAdmin, activeCompany, getAvailableModulesForCompany],
  )

  // Company actions
  const createCompany = useCallback((companyData: Omit<Company, 'id' | 'createdAt'>): Company => {
    const newCompany: Company = {
      ...companyData,
      id: `comp_${Date.now()}`,
      createdAt: new Date().toISOString(),
      branchesCount: 1,
    }
    setCompanies((prev) => [newCompany, ...prev])

    // Auto-create default headquarter branch
    const headquarter: Branch = {
      id: `branch_${Date.now()}_hq`,
      companyId: newCompany.id,
      name: `${newCompany.name} - Matriz`,
      code: 'HQ-01',
      city: 'São Paulo',
      state: 'SP',
      isHeadquarter: true,
      active: true,
    }
    setBranches((prev) => [headquarter, ...prev])

    return newCompany
  }, [])

  const updateCompany = useCallback((id: string, updates: Partial<Company>) => {
    setCompanies((prev) => prev.map((c) => (c.id === id ? { ...c, ...updates } : c)))
  }, [])

  const toggleCompanyStatus = useCallback((id: string) => {
    setCompanies((prev) =>
      prev.map((c) => {
        if (c.id === id) {
          const nextStatus = c.status === 'active' ? 'inactive' : 'active'
          return { ...c, status: nextStatus }
        }
        return c
      }),
    )
  }, [])

  // Branch actions
  const createBranch = useCallback((branchData: Omit<Branch, 'id'>): Branch => {
    const newBranch: Branch = {
      ...branchData,
      id: `branch_${Date.now()}`,
    }
    setBranches((prev) => [...prev, newBranch])
    setCompanies((prev) =>
      prev.map((c) =>
        c.id === branchData.companyId ? { ...c, branchesCount: (c.branchesCount || 0) + 1 } : c,
      ),
    )
    return newBranch
  }, [])

  const updateBranch = useCallback((id: string, updates: Partial<Branch>) => {
    setBranches((prev) => prev.map((b) => (b.id === id ? { ...b, ...updates } : b)))
  }, [])

  const deleteBranch = useCallback((id: string) => {
    setBranches((prev) => {
      const target = prev.find((b) => b.id === id)
      if (target) {
        setCompanies((comps) =>
          comps.map((c) =>
            c.id === target.companyId
              ? { ...c, branchesCount: Math.max(1, (c.branchesCount || 1) - 1) }
              : c,
          ),
        )
      }
      return prev.filter((b) => b.id !== id)
    })
  }, [])

  // Department actions
  const createDepartment = useCallback((deptData: Omit<Department, 'id'>): Department => {
    const newDept: Department = {
      ...deptData,
      id: `dep_${Date.now()}`,
    }
    setDepartments((prev) => [...prev, newDept])
    return newDept
  }, [])

  const updateDepartment = useCallback((id: string, updates: Partial<Department>) => {
    setDepartments((prev) => prev.map((d) => (d.id === id ? { ...d, ...updates } : d)))
  }, [])

  const deleteDepartment = useCallback((id: string) => {
    setDepartments((prev) => prev.filter((d) => d.id !== id))
  }, [])

  // Plan actions
  const createPlan = useCallback((planData: Omit<Plan, 'id'>): Plan => {
    const newPlan: Plan = {
      ...planData,
      id: `plan_${Date.now()}`,
    }
    setPlans((prev) => [...prev, newPlan])
    return newPlan
  }, [])

  const updatePlan = useCallback((id: string, updates: Partial<Plan>) => {
    setPlans((prev) => prev.map((p) => (p.id === id ? { ...p, ...updates } : p)))
  }, [])

  const toggleCompanyModule = useCallback(
    (companyId: string, moduleKey: ModuleKey, enabled: boolean) => {
      setCompanies((prev) =>
        prev.map((c) => {
          if (c.id !== companyId) return c
          const current = getAvailableModulesForCompany(c)
          let updated: ModuleKey[]
          if (enabled) {
            updated = Array.from(new Set([...current, moduleKey]))
          } else {
            updated = current.filter((m) => m !== moduleKey)
          }
          return {
            ...c,
            customEnabledModules: updated,
          }
        }),
      )
    },
    [getAvailableModulesForCompany],
  )

  // Users & Profiles
  const createUser = useCallback((userData: Omit<AppUser, 'id' | 'createdAt'>): AppUser => {
    const newUser: AppUser = {
      ...userData,
      id: `user_${Date.now()}`,
      createdAt: new Date().toISOString(),
    }
    setUsers((prev) => [...prev, newUser])
    return newUser
  }, [])

  const updateUser = useCallback((id: string, updates: Partial<AppUser>) => {
    setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, ...updates } : u)))
    // If updating current user, refresh in auth state
    setAuthState((prev) => {
      if (prev.currentUser?.id === id) {
        return { ...prev, currentUser: { ...prev.currentUser, ...updates } }
      }
      return prev
    })
  }, [])

  const toggleUserStatus = useCallback((id: string) => {
    setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, active: !u.active } : u)))
  }, [])

  const createProfile = useCallback((profileData: Omit<UserProfile, 'id'>): UserProfile => {
    const newProf: UserProfile = {
      ...profileData,
      id: `prof_${Date.now()}`,
    }
    setProfiles((prev) => [...prev, newProf])
    return newProf
  }, [])

  const updateProfile = useCallback((id: string, updates: Partial<UserProfile>) => {
    setProfiles((prev) => prev.map((p) => (p.id === id ? { ...p, ...updates } : p)))
  }, [])

  // Integrations
  const updateIntegration = useCallback((id: string, updates: Partial<IntegrationItem>) => {
    setIntegrations((prev) => prev.map((i) => (i.id === id ? { ...i, ...updates } : i)))
  }, [])

  // Reset demo
  const resetToInitialDemoData = useCallback(() => {
    localStorage.clear()
    setCompanies(INITIAL_COMPANIES)
    setBranches(INITIAL_BRANCHES)
    setDepartments(INITIAL_DEPARTMENTS)
    setPlans(INITIAL_PLANS)
    setUsers(INITIAL_USERS)
    setProfiles(INITIAL_PROFILES)
    setIntegrations(INITIAL_INTEGRATIONS)
    setAuthState({
      currentUser: INITIAL_USERS[0],
      activeCompanyId: 'comp_crystallife',
    })
  }, [])

  // Dynamically reflect active company brand color in CSS variables
  useEffect(() => {
    if (activeCompany?.branding?.primaryColor) {
      document.documentElement.style.setProperty(
        '--company-primary',
        activeCompany.branding.primaryColor,
      )
    } else {
      document.documentElement.style.removeProperty('--company-primary')
    }
  }, [activeCompany?.branding?.primaryColor])

  const value = useMemo(
    () => ({
      currentUser,
      activeCompany,
      activeCompanyId: authState.activeCompanyId,
      isSuperAdmin,
      isCompanyAdmin,
      login,
      logout,
      switchActiveCompany,
      companies,
      branches,
      departments,
      plans,
      users,
      profiles,
      integrations,
      createCompany,
      updateCompany,
      toggleCompanyStatus,
      createBranch,
      updateBranch,
      deleteBranch,
      createDepartment,
      updateDepartment,
      deleteDepartment,
      createPlan,
      updatePlan,
      toggleCompanyModule,
      createUser,
      updateUser,
      toggleUserStatus,
      createProfile,
      updateProfile,
      updateIntegration,
      isModuleEnabledForActiveCompany,
      getAvailableModulesForCompany,
      resetToInitialDemoData,
    }),
    [
      currentUser,
      activeCompany,
      authState.activeCompanyId,
      isSuperAdmin,
      isCompanyAdmin,
      login,
      logout,
      switchActiveCompany,
      companies,
      branches,
      departments,
      plans,
      users,
      profiles,
      integrations,
      createCompany,
      updateCompany,
      toggleCompanyStatus,
      createBranch,
      updateBranch,
      deleteBranch,
      createDepartment,
      updateDepartment,
      deleteDepartment,
      createPlan,
      updatePlan,
      toggleCompanyModule,
      createUser,
      updateUser,
      toggleUserStatus,
      createProfile,
      updateProfile,
      updateIntegration,
      isModuleEnabledForActiveCompany,
      getAvailableModulesForCompany,
      resetToInitialDemoData,
    ],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const context = useContext(AppContext)
  if (!context) {
    throw new Error('useApp must be used within an AppProvider')
  }
  return context
}
