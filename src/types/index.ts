export type SystemRole =
  | 'superadmin'
  | 'company_admin'
  | 'manager'
  | 'support_supervisor'
  | 'attendant'
  | 'sales'
  | 'marketing'
  | 'financial'
  | 'custom'

export type ModuleKey =
  | 'dashboard'
  | 'products'
  | 'attendance'
  | 'ai'
  | 'crm'
  | 'automations'
  | 'sales_orders'
  | 'social_media'
  | 'paid_traffic'
  | 'advanced_reports'
  | 'companies'
  | 'users'
  | 'plans'
  | 'settings'
  | 'integrations'

export interface ModuleDefinition {
  key: ModuleKey
  name: string
  description: string
  commercial: boolean // whether it can be activated/deactivated per plan/company
  category: 'core' | 'comercial' | 'admin'
  icon: string
  path: string
}

export interface Branch {
  id: string
  companyId: string
  name: string
  code: string
  city: string
  state: string
  address?: string
  phone?: string
  isHeadquarter: boolean
  active: boolean
}

export interface Department {
  id: string
  companyId: string
  name: string
  description?: string
  active: boolean
}

export interface CompanyBranding {
  primaryColor: string // hex code e.g. #0284c7 or #10b981
  accentColor: string
  logoUrl?: string
  slogan?: string
}

export interface Company {
  id: string
  name: string
  legalName?: string
  cnpj?: string
  email: string
  phone?: string
  status: 'active' | 'inactive' | 'trial'
  planId: string
  customEnabledModules?: ModuleKey[] // Overrides plan if specified
  branding: CompanyBranding
  timezone: string
  currency: string
  dateFormat: string
  createdAt: string
  branchesCount?: number
}

export interface Plan {
  id: string
  name: string
  description: string
  priceMonthly: number
  enabledModules: ModuleKey[]
  maxUsers: number
  maxBranches: number
  isPopular?: boolean
  active: boolean
}

export interface UserPermission {
  module: ModuleKey
  canView: boolean
  canCreate: boolean
  canEdit: boolean
  canDelete: boolean
  canAdmin: boolean
}

export interface UserProfile {
  id: string
  companyId: string | null // null for system superadmin
  role: SystemRole
  name: string
  description: string
  permissions: UserPermission[]
  isSystemDefault: boolean
}

export interface AppUser {
  id: string
  name: string
  email: string
  password: string // demo mock password
  avatarUrl?: string
  companyId: string | null // null for platform superadmin
  branchId?: string | null
  departmentId?: string | null
  role: SystemRole
  profileId: string
  active: boolean
  phone?: string
  createdAt: string
}

export type IntegrationStatus = 'not_configured' | 'in_development' | 'connected' | 'error'

export interface IntegrationItem {
  id: string
  companyId: string | null // can be global or per-company
  provider:
    | 'whatsapp_cloud'
    | 'instagram'
    | 'facebook'
    | 'hest'
    | 'openai'
    | 'n8n'
    | 'gmail'
    | 'google_calendar'
    | 'google_drive'
    | 'meta_ads'
    | 'google_ads'
  name: string
  category: 'mensageria' | 'ia_automacao' | 'produtividade' | 'anuncios'
  description: string
  status: IntegrationStatus
  credentialsConfigured: boolean
  credentialsSummary?: string
  lastSyncAt: string | null
  docsUrl?: string
  notes?: string
}
