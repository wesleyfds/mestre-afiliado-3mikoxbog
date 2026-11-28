import type { ModuleKey } from '@/types'
import type { AppUser, Company, Plan, UserProfile } from '@/types'

export interface PermissionDecision {
  canView: boolean
  canCreate: boolean
  canEdit: boolean
  canDelete: boolean
  canAdmin: boolean
}

const FULL: PermissionDecision = {
  canView: true,
  canCreate: true,
  canEdit: true,
  canDelete: true,
  canAdmin: true,
}

const NONE: PermissionDecision = {
  canView: false,
  canCreate: false,
  canEdit: false,
  canDelete: false,
  canAdmin: false,
}

/** Superadmin tem acesso irrestrito (validado também no servidor). */
export const isSuperadmin = (user: AppUser | null): boolean => user?.role === 'superadmin'

export const moduleEnabledForCompany = (
  module: ModuleKey,
  company: Company | null,
  plan: Plan | null,
): boolean => {
  if (!company) return false
  if (Array.isArray(company.customEnabledModules) && company.customEnabledModules.length > 0) {
    return company.customEnabledModules.includes(module)
  }
  if (plan) return plan.enabledModules.includes(module)
  return false
}

/** Permissões efetivas de um usuário para um módulo, resolvidas pelo perfil. */
export const userPermissionsFor = (
  user: AppUser | null,
  profiles: UserProfile[],
  module: ModuleKey,
): PermissionDecision => {
  if (!user) return NONE
  if (isSuperadmin(user)) return FULL
  const profile = profiles.find((p) => p.id === user.profileId)
  if (!profile) return NONE
  const entry = profile.permissions?.find((p) => p.module === module)
  if (!entry) return NONE
  return {
    canView: !!entry.canView,
    canCreate: !!entry.canCreate,
    canEdit: !!entry.canEdit,
    canDelete: !!entry.canDelete,
    canAdmin: !!entry.canAdmin,
  }
}

/** Verificação de permissão no SERVIDOR (fonte da verdade para ações sensíveis). */
export const serverCan = async (
  module: string,
  action: 'view' | 'create' | 'edit' | 'delete' | 'admin',
): Promise<boolean> => {
  try {
    const pb = (await import('@/lib/pocketbase/client')).default
    const res = await pb.send('/backend/v1/auth/can', {
      method: 'POST',
      body: { module, action },
    })
    return !!res?.allowed
  } catch {
    return false
  }
}
