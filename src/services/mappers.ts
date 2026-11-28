import type {
  AppUser,
  Branch,
  Company,
  Department,
  IntegrationItem,
  ModuleKey,
  Plan,
  UserPermission,
  UserProfile,
} from '@/types'

// ---------------------------------------------------------------- helpers
type PBRecord = Record<string, any>

const str = (v: any, fallback = ''): string => (typeof v === 'string' ? v : fallback)

const num = (v: any, fallback = 0): number => (typeof v === 'number' ? v : fallback)

const bool = (v: any, fallback = false): boolean => (typeof v === 'boolean' ? v : fallback)

const jsonArr = (v: any): any[] => (Array.isArray(v) ? v : [])

const mapRelations = (rec: PBRecord, field: string): string[] => {
  const raw = rec[field]
  if (Array.isArray(raw)) return raw.map((r) => String(r))
  return raw ? [String(raw)] : []
}

const relationId = (rec: PBRecord, field: string): string => mapRelations(rec, field)[0] || ''

// ---------------------------------------------------------------- mappers
export const mapCompany = (rec: PBRecord): Company => ({
  id: rec.id,
  name: str(rec.name),
  legalName: str(rec.legalName),
  cnpj: str(rec.cnpj),
  email: str(rec.email),
  phone: str(rec.phone),
  status: rec.status || 'active',
  planId: str(rec.planId),
  customEnabledModules: jsonArr(rec.customEnabledModules) as ModuleKey[],
  branding: {
    primaryColor: rec.branding?.primaryColor || '#0284c7',
    accentColor: rec.branding?.accentColor || '#0ea5e9',
    logoUrl: rec.branding?.logoUrl || '',
    slogan: rec.branding?.slogan || '',
  },
  timezone: str(rec.timezone, 'America/Sao_Paulo'),
  currency: str(rec.currency, 'BRL'),
  dateFormat: str(rec.dateFormat, 'DD/MM/YYYY'),
  createdAt: str(rec.created),
})

export const mapBranch = (rec: PBRecord): Branch => ({
  id: rec.id,
  companyId: relationId(rec, 'company'),
  name: str(rec.name),
  code: str(rec.code),
  city: str(rec.city),
  state: str(rec.state),
  address: str(rec.address),
  phone: str(rec.phone),
  isHeadquarter: bool(rec.isHeadquarter),
  active: bool(rec.active, true),
})

export const mapDepartment = (rec: PBRecord): Department => ({
  id: rec.id,
  companyId: relationId(rec, 'company'),
  name: str(rec.name),
  description: str(rec.description),
  active: bool(rec.active, true),
})

export const mapPlan = (rec: PBRecord): Plan => ({
  id: rec.id,
  name: str(rec.name),
  description: str(rec.description),
  priceMonthly: num(rec.priceMonthly),
  enabledModules: jsonArr(rec.enabledModules) as ModuleKey[],
  maxUsers: num(rec.maxUsers, 1),
  maxBranches: num(rec.maxBranches, 1),
  isPopular: bool(rec.isPopular),
  active: bool(rec.active, true),
})

export const mapProfile = (rec: PBRecord): UserProfile => ({
  id: rec.id,
  companyId: null,
  role: rec.role || 'custom',
  name: str(rec.name),
  description: str(rec.description),
  permissions: jsonArr(rec.permissions) as UserPermission[],
  isSystemDefault: bool(rec.isSystemDefault),
})

export const mapUser = (rec: PBRecord): AppUser => ({
  id: rec.id,
  name: str(rec.name),
  email: str(rec.email),
  password: '',
  avatarUrl: rec.avatar ? '' : undefined,
  companyId: str(rec.companyId) || null,
  branchId: str(rec.branchId) || null,
  departmentId: str(rec.departmentId) || null,
  role: rec.role || 'custom',
  profileId: str(rec.profileId),
  active: bool(rec.active, true),
  phone: str(rec.phone),
  createdAt: str(rec.created),
})

export const mapIntegration = (rec: PBRecord): IntegrationItem => ({
  id: rec.id,
  companyId: relationId(rec, 'companyId'),
  provider: rec.provider || 'whatsapp_cloud',
  name: str(rec.name),
  category: rec.category || 'mensageria',
  description: str(rec.description),
  status: rec.status || 'not_configured',
  credentialsConfigured: bool(rec.credentialsConfigured),
  credentialsSummary: str(rec.credentialsSummary),
  lastSyncAt: rec.lastSyncAt ? String(rec.lastSyncAt) : null,
  docsUrl: str(rec.docsUrl),
  notes: str(rec.notes),
})
