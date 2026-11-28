import React, { useEffect, useRef, useState } from 'react'
import { Outlet, NavLink, useLocation, useNavigate, Link } from 'react-router-dom'
import {
  LayoutDashboard,
  MessageSquare,
  Bot,
  Kanban,
  Workflow,
  ShoppingCart,
  Share2,
  TrendingUp,
  BarChart3,
  Building2,
  Users2,
  Package,
  Network,
  Sliders,
  LogOut,
  ChevronDown,
  Menu,
  X,
  Sparkles,
  ShieldCheck,
  Check,
  Building,
  RotateCcw,
  LucideIcon,
  ChevronsLeft,
  ChevronsRight,
} from 'lucide-react'
import { useApp } from '@/context/AppContext'
import { MODULE_DEFINITIONS } from '@/data/initialData'
import { ThemeToggle } from './ThemeToggle'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { toast } from 'sonner'

// Map string icon names to Lucide components
const ICON_MAP: Record<string, LucideIcon> = {
  LayoutDashboard,
  MessageSquare,
  Bot,
  Kanban,
  Workflow,
  ShoppingCart,
  Share2,
  TrendingUp,
  BarChart3,
  Building2,
  Users2,
  Package,
  Network,
  Sliders,
}

export default function Layout() {
  const {
    currentUser,
    activeCompany,
    companies,
    switchActiveCompany,
    isSuperAdmin,
    isModuleEnabledForActiveCompany,
    logout,
    resetToInitialDemoData,
  } = useApp()

  const location = useLocation()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const lastPath = useRef(pathname)

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)

  // Accessible focus movement on route transition
  useEffect(() => {
    if (lastPath.current === pathname) return
    lastPath.current = pathname
    window.scrollTo({ top: 0, behavior: 'instant' })
    mainRef.current?.focus({ preventScroll: true })
    setIsMobileMenuOpen(false)
  }, [pathname])

  // Redirect to login if unauthenticated
  useEffect(() => {
    if (!currentUser && pathname !== '/login') {
      navigate('/login', { replace: true })
    }
  }, [currentUser, pathname, navigate])

  if (!currentUser && pathname === '/login') {
    return (
      <main
        id="main"
        ref={mainRef}
        tabIndex={-1}
        className="min-h-dvh flex flex-col focus:outline-none"
      >
        <Outlet />
      </main>
    )
  }

  // Filter modules based on company plan and permissions
  const availableCoreModules = MODULE_DEFINITIONS.filter(
    (m) => m.category === 'core' && isModuleEnabledForActiveCompany(m.key),
  )

  const availableCommercialModules = MODULE_DEFINITIONS.filter(
    (m) => m.category === 'comercial' && isModuleEnabledForActiveCompany(m.key),
  )

  const availableAdminModules = MODULE_DEFINITIONS.filter((m) => {
    if (m.category !== 'admin') return false
    if (['companies', 'plans'].includes(m.key)) return isSuperAdmin
    return isModuleEnabledForActiveCompany(m.key)
  })

  const primaryCompanyColor = activeCompany?.branding?.primaryColor || '#0284c7'

  return (
    <div className="min-h-dvh flex bg-background text-foreground antialiased">
      {/* Skip Link for Keyboard Accessibility */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:ring-2 focus:ring-ring border border-border shadow-md"
      >
        Pular para o conteúdo principal
      </a>

      {/* Mobile Backdrop */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 md:hidden backdrop-blur-sm"
          onClick={() => setIsMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        aria-label="Navegação do Mestre Afiliado"
        className={`fixed inset-y-0 left-0 z-40 flex flex-col border-r border-sidebar-border bg-sidebar-background transition-[width] duration-200 md:static ${
          isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        } ${isSidebarCollapsed ? 'w-18' : 'w-64'}`}
      >
        {/* Brand & Active Company Header */}
        <div className="flex h-16 items-center justify-between border-b border-sidebar-border px-3.5">
          <div className="flex items-center gap-2.5 overflow-hidden">
            {activeCompany?.branding?.logoUrl ? (
              <img
                src={activeCompany.branding.logoUrl}
                alt=""
                width={34}
                height={34}
                className="h-8.5 w-8.5 shrink-0 rounded-lg object-contain p-1 border border-sidebar-border/60 bg-white shadow-xs"
              />
            ) : (
              <div
                className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-lg text-white font-bold text-sm shadow-xs"
                style={{ backgroundColor: primaryCompanyColor }}
              >
                {activeCompany?.name?.[0]?.toUpperCase() || 'M'}
              </div>
            )}

            {!isSidebarCollapsed && (
              <div className="flex flex-col truncate">
                <span className="font-semibold text-sm leading-tight truncate text-sidebar-foreground">
                  {activeCompany?.name || 'Mestre Afiliado'}
                </span>
                <span className="text-[11px] text-muted-foreground flex items-center gap-1 font-medium">
                  {isSuperAdmin ? (
                    <Badge
                      variant="outline"
                      className="px-1 py-0 h-4 text-[10px] font-normal border-primary/30 text-primary"
                    >
                      Superadmin
                    </Badge>
                  ) : activeCompany?.branchesCount ? (
                    `${activeCompany.branchesCount} filiais`
                  ) : (
                    'Ativa'
                  )}
                </span>
              </div>
            )}
          </div>

          {/* Mobile close button */}
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden h-8 w-8"
            onClick={() => setIsMobileMenuOpen(false)}
            aria-label="Fechar menu lateral"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Company Switcher for Superadmin */}
        {isSuperAdmin && !isSidebarCollapsed && (
          <div className="p-3 border-b border-sidebar-border bg-sidebar-accent/30">
            <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider block mb-1">
              Empresa em exibição
            </span>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  aria-label="Alternar empresa em exibição"
                  className="w-full justify-between h-9 text-xs px-2.5 font-medium border-sidebar-border"
                >
                  <span className="truncate flex items-center gap-1.5">
                    <Building className="h-3.5 w-3.5 text-muted-foreground" />
                    {activeCompany?.name}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56">
                <DropdownMenuLabel className="text-xs">Alternar entre empresas</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {companies.map((comp) => (
                  <DropdownMenuItem
                    key={comp.id}
                    onClick={() => {
                      switchActiveCompany(comp.id)
                      toast.success(`Visualizando: ${comp.name}`)
                    }}
                    className="flex items-center justify-between text-xs cursor-pointer"
                  >
                    <span className="truncate">{comp.name}</span>
                    {comp.id === activeCompany?.id && (
                      <Check className="h-3.5 w-3.5 text-primary shrink-0 ml-1.5" />
                    )}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}

        {/* Nav links */}
        <nav
          aria-label="Módulos da plataforma"
          className="flex-1 overflow-y-auto px-2 py-3 space-y-4 text-xs font-medium"
        >
          {/* Core group */}
          <div className="space-y-1">
            {!isSidebarCollapsed && (
              <span className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                Principal
              </span>
            )}
            {availableCoreModules.map((mod) => {
              const IconComp = ICON_MAP[mod.icon] || LayoutDashboard
              return (
                <NavLink
                  key={mod.key}
                  to={mod.path}
                  end={mod.path === '/dashboard'}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-md px-2.5 py-2 transition-colors ${
                      isActive
                        ? 'bg-sidebar-accent text-sidebar-accent-foreground font-semibold shadow-2xs border-l-2'
                        : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'
                    }`
                  }
                  style={({ isActive }) =>
                    isActive
                      ? {
                          borderLeftColor: primaryCompanyColor,
                        }
                      : {}
                  }
                  title={isSidebarCollapsed ? mod.name : undefined}
                >
                  <IconComp className="h-4 w-4 shrink-0" />
                  {!isSidebarCollapsed && <span className="truncate">{mod.name}</span>}
                </NavLink>
              )
            })}
          </div>

          {/* Commercial modules (conditioned to plan) */}
          {availableCommercialModules.length > 0 && (
            <div className="space-y-1">
              {!isSidebarCollapsed && (
                <div className="px-2.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                  <span>Módulos Comerciais</span>
                  <Badge
                    variant="outline"
                    className="text-[9px] px-1 py-0 h-3.5 border-sidebar-border"
                  >
                    Plano
                  </Badge>
                </div>
              )}
              {availableCommercialModules.map((mod) => {
                const IconComp = ICON_MAP[mod.icon] || Sparkles
                return (
                  <NavLink
                    key={mod.key}
                    to={mod.path}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 rounded-md px-2.5 py-2 transition-colors ${
                        isActive
                          ? 'bg-sidebar-accent text-sidebar-accent-foreground font-semibold shadow-2xs border-l-2'
                          : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'
                      }`
                    }
                    style={({ isActive }) =>
                      isActive
                        ? {
                            borderLeftColor: primaryCompanyColor,
                          }
                        : {}
                    }
                    title={isSidebarCollapsed ? mod.name : undefined}
                  >
                    <IconComp className="h-4 w-4 shrink-0" />
                    {!isSidebarCollapsed && <span className="truncate">{mod.name}</span>}
                  </NavLink>
                )
              })}
            </div>
          )}

          {/* Admin & Config modules */}
          {availableAdminModules.length > 0 && (
            <div className="space-y-1">
              {!isSidebarCollapsed && (
                <span className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                  Administração
                </span>
              )}
              {availableAdminModules.map((mod) => {
                const IconComp = ICON_MAP[mod.icon] || Sliders
                return (
                  <NavLink
                    key={mod.key}
                    to={mod.path}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 rounded-md px-2.5 py-2 transition-colors ${
                        isActive
                          ? 'bg-sidebar-accent text-sidebar-accent-foreground font-semibold shadow-2xs border-l-2'
                          : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'
                      }`
                    }
                    style={({ isActive }) =>
                      isActive
                        ? {
                            borderLeftColor: primaryCompanyColor,
                          }
                        : {}
                    }
                    title={isSidebarCollapsed ? mod.name : undefined}
                  >
                    <IconComp className="h-4 w-4 shrink-0" />
                    {!isSidebarCollapsed && <span className="truncate">{mod.name}</span>}
                  </NavLink>
                )
              })}
            </div>
          )}
        </nav>

        {/* Sidebar Footer */}
        <div className="p-2 border-t border-sidebar-border space-y-1">
          {/* Quick Collapse Button (Desktop) */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsSidebarCollapsed((prev) => !prev)}
            className="hidden md:flex w-full items-center justify-center h-8 text-xs text-muted-foreground hover:text-foreground"
            aria-label={isSidebarCollapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
          >
            {isSidebarCollapsed ? (
              <ChevronsRight className="h-4 w-4" />
            ) : (
              <span className="flex items-center gap-2">
                <ChevronsLeft className="h-3.5 w-3.5" />
                <span>Recolher menu</span>
              </span>
            )}
          </Button>

          {/* Reset Demo Data shortcut */}
          {!isSidebarCollapsed && (
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    'Deseja restaurar todos os dados para o padrão de demonstração inicial?',
                  )
                ) {
                  resetToInitialDemoData()
                  toast.success('Dados de demonstração restaurados!')
                }
              }}
              className="w-full text-[11px] text-muted-foreground hover:text-foreground flex items-center justify-center gap-1.5 py-1 transition-colors"
            >
              <RotateCcw className="h-3 w-3" />
              Restaurar dados demo
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-border bg-background/95 px-4 md:px-6 backdrop-blur-sm">
          <div className="flex items-center gap-3">
            {/* Mobile menu trigger */}
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              onClick={() => setIsMobileMenuOpen(true)}
              aria-label="Abrir menu principal"
            >
              <Menu className="h-5 w-5" />
            </Button>

            {/* Current Context Breadcrumb */}
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm tracking-tight text-foreground flex items-center gap-2">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: primaryCompanyColor }}
                />
                {activeCompany?.name || 'Mestre Afiliado'}
              </span>
              <span className="text-muted-foreground hidden sm:inline">/</span>
              <span className="text-xs text-muted-foreground hidden sm:inline capitalize">
                {pathname.replace('/', '').replace('-', ' ') || 'Dashboard'}
              </span>
            </div>
          </div>

          {/* Right Header items: Theme, Company Status badge, User Profile */}
          <div className="flex items-center gap-2">
            {/* Quick demo switch helper */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Badge
                  variant="secondary"
                  className="hidden lg:flex items-center gap-1.5 text-xs font-normal py-1 border border-border"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                  <span>Sessão Demo</span>
                </Badge>
              </TooltipTrigger>
              <TooltipContent side="bottom">
                Modo local: alterações salvas no navegador (localStorage)
              </TooltipContent>
            </Tooltip>

            {/* Theme Toggle */}
            <ThemeToggle />

            {/* User Dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  className="relative flex items-center gap-2 h-9 pl-2 pr-2.5 rounded-full hover:bg-muted"
                  aria-label="Abrir menu de usuário"
                >
                  <Avatar className="h-7 w-7">
                    <AvatarImage src={currentUser?.avatarUrl} alt={currentUser?.name || ''} />
                    <AvatarFallback className="text-xs bg-primary text-primary-foreground font-medium">
                      {currentUser?.name?.[0]?.toUpperCase() || 'U'}
                    </AvatarFallback>
                  </Avatar>
                  <div className="hidden text-left md:block">
                    <p className="text-xs font-medium leading-none">
                      {currentUser?.name?.split(' ')[0]}
                    </p>
                    <p className="text-[10px] text-muted-foreground capitalize">
                      {currentUser?.role === 'superadmin' ? 'Superadmin' : 'Empresa'}
                    </p>
                  </div>
                  <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col space-y-1">
                    <p className="text-sm font-medium leading-none">{currentUser?.name}</p>
                    <p className="text-xs leading-none text-muted-foreground truncate">
                      {currentUser?.email}
                    </p>
                    <Badge variant="outline" className="mt-1 w-fit text-[10px] capitalize">
                      {currentUser?.role?.replace('_', ' ')}
                    </Badge>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to="/configuracoes" className="cursor-pointer">
                    <Sliders className="mr-2 h-4 w-4" />
                    Configurações
                  </Link>
                </DropdownMenuItem>
                {isSuperAdmin && (
                  <DropdownMenuItem asChild>
                    <Link to="/empresas" className="cursor-pointer">
                      <Building2 className="mr-2 h-4 w-4" />
                      Gerenciar Empresas
                    </Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => {
                    logout()
                    toast.info('Sessão finalizada.')
                    navigate('/login')
                  }}
                  className="text-destructive focus:text-destructive cursor-pointer"
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  Sair da conta
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Dynamic Route Content */}
        <main
          id="main-content"
          ref={mainRef}
          tabIndex={-1}
          className="flex-1 p-4 md:p-6 lg:p-8 max-w-7xl w-full mx-auto focus:outline-none"
        >
          <Outlet />
        </main>
      </div>
    </div>
  )
}
