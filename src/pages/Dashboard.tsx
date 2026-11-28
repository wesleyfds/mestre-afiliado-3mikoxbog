import React from 'react'
import { Link } from 'react-router-dom'
import {
  Building2,
  Users2,
  Package,
  Sliders,
  Network,
  Bot,
  MessageSquare,
  Kanban,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  TrendingUp,
  Sparkles,
  ExternalLink,
  Shield,
  Layers,
} from 'lucide-react'
import { useApp } from '@/context/AppContext'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { formatCurrencyBRL, formatDateBR } from '@/lib/formatters'
import { isSuperadmin, moduleEnabledForCompany } from '@/services/permissions'

export default function Dashboard() {
  const { currentUser, companies, users, branches, plans, integrations } = useApp()

  const activeCompany =
    companies.find((c) => c.id === currentUser?.companyId) || companies[0] || null
  const isSuperAdmin = isSuperadmin(currentUser)
  const getAvailableModulesForCompany = (company: {
    planId: string
    customEnabledModules?: string[]
  }) => {
    if (!company) return []
    if (Array.isArray(company.customEnabledModules) && company.customEnabledModules.length > 0) {
      return company.customEnabledModules
    }
    return plans.find((p) => p.id === company.planId)?.enabledModules || []
  }

  const currentPlan = plans.find((p) => p.id === activeCompany?.planId)
  const companyBranches = branches.filter((b) => b.companyId === activeCompany?.id)
  const companyUsers = users.filter((u) => u.companyId === activeCompany?.id)
  const availableModules = activeCompany ? getAvailableModulesForCompany(activeCompany) : []

  const primaryCompanyColor = activeCompany?.branding?.primaryColor || '#0284c7'

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="relative overflow-hidden rounded-xl border border-border bg-card p-6 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Painel da Empresa: {activeCompany?.name}
              </h1>
              <Badge
                variant="outline"
                className="capitalize text-xs font-medium border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10"
              >
                {activeCompany?.status === 'active' ? 'Ativa' : activeCompany?.status}
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              {activeCompany?.branding?.slogan ||
                'Gestão integrada de vendas, atendimento e automações com IA.'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button asChild variant="outline" size="sm">
              <Link to="/configuracoes">
                <Sliders className="mr-1.5 h-3.5 w-3.5" />
                Configurar Identidade
              </Link>
            </Button>
            {isSuperAdmin && (
              <Button asChild size="sm">
                <Link to="/empresas">
                  <Building2 className="mr-1.5 h-3.5 w-3.5" />
                  Gerenciar Empresas
                </Link>
              </Button>
            )}
          </div>
        </div>

        {/* Brand visual accent strip */}
        <div
          className="absolute bottom-0 left-0 right-0 h-1"
          style={{ backgroundColor: primaryCompanyColor }}
        />
      </div>

      {/* Overview Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Plano da Empresa
            </CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold truncate">{currentPlan?.name || 'Personalizado'}</div>
            <p className="text-xs text-muted-foreground mt-1 flex items-center justify-between">
              <span>
                {currentPlan ? formatCurrencyBRL(currentPlan.priceMonthly) + '/mês' : 'Ativo'}
              </span>
              <Badge variant="secondary" className="text-[10px] px-1 py-0">
                {availableModules.length} módulos
              </Badge>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              {isSuperAdmin ? 'Total de Empresas' : 'Filiais e Unidades'}
            </CardTitle>
            <Building2 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold">
              {isSuperAdmin ? companies.length : companyBranches.length}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {isSuperAdmin
                ? `${companies.filter((c) => c.status === 'active').length} ativas na plataforma`
                : `${companyBranches.filter((b) => b.active).length} unidades operando`}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              {isSuperAdmin ? 'Total de Usuários' : 'Equipe da Empresa'}
            </CardTitle>
            <Users2 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold">
              {isSuperAdmin ? users.length : companyUsers.length}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {isSuperAdmin
                ? 'Em todas as empresas cadastradas'
                : `${companyUsers.filter((u) => u.active).length} usuários com acesso ativo`}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Conexões e Canais
            </CardTitle>
            <Network className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold">{integrations.length}</div>
            <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full bg-amber-500" />
              <span>Em desenvolvimento / Aguardando credenciais</span>
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Grid: Modules summary + Quick Shortcuts */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left Column (2 spans): Modules released for this company */}
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base font-semibold">Módulos da Empresa</CardTitle>
                  <CardDescription className="text-xs">
                    Módulos contratados e liberados para {activeCompany?.name}
                  </CardDescription>
                </div>
                {isSuperAdmin && (
                  <Button asChild variant="outline" size="sm" className="text-xs h-8">
                    <Link to="/planos">
                      Gerenciar Módulos
                      <ArrowRight className="ml-1 h-3 w-3" />
                    </Link>
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  {
                    name: 'Atendimento Omnichannel',
                    key: 'attendance',
                    desc: 'Caixa de entrada unificada para WhatsApp e Instagram',
                    path: '/atendimento',
                  },
                  {
                    name: 'Inteligência Artificial (IA)',
                    key: 'ai',
                    desc: 'Agentes autônomos e respostas com IA',
                    path: '/ia',
                  },
                  {
                    name: 'CRM de Vendas',
                    key: 'crm',
                    desc: 'Funis de conversão e gestão de oportunidades',
                    path: '/crm',
                  },
                  {
                    name: 'Automações & Fluxos',
                    key: 'automations',
                    desc: 'Gatilhos n8n, réguas de mensagem e disparos',
                    path: '/automacoes',
                  },
                  {
                    name: 'Pedidos & Vendas',
                    key: 'sales_orders',
                    desc: 'Catálogo de suplementos, pedidos e pagamentos',
                    path: '/pedidos',
                  },
                  {
                    name: 'Redes Sociais & Anúncios',
                    key: 'social_media',
                    desc: 'Atribuição de campanhas e comentários',
                    path: '/redes-sociais',
                  },
                ].map((item) => {
                  const isEnabled = availableModules.includes(item.key as any)
                  return (
                    <div
                      key={item.key}
                      className={`p-3.5 rounded-lg border transition-all ${
                        isEnabled
                          ? 'border-border bg-card hover:border-primary/40'
                          : 'border-border/40 bg-muted/20 opacity-70'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-medium text-xs text-foreground">{item.name}</span>
                        {isEnabled ? (
                          <Badge
                            variant="outline"
                            className="text-[10px] text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                          >
                            Liberado
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="text-[10px]">
                            Não incluso
                          </Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground line-clamp-1 mb-2.5">
                        {item.desc}
                      </p>
                      {isEnabled ? (
                        <Link
                          to={item.path}
                          className="text-[11px] font-medium text-primary hover:underline flex items-center gap-1"
                        >
                          Acessar módulo
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      ) : (
                        <span className="text-[11px] text-muted-foreground italic">
                          Bloqueado pelo plano
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>

          {/* Integration Status Quick View */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base font-semibold">Canais & Conectores</CardTitle>
                  <CardDescription className="text-xs">
                    Estrutura da central de integrações oficiais da empresa
                  </CardDescription>
                </div>
                <Button asChild variant="outline" size="sm" className="text-xs h-8">
                  <Link to="/integracoes">Ver Conexões</Link>
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="divide-y divide-border/60">
                {integrations.slice(0, 4).map((integ) => (
                  <div key={integ.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-2 rounded-full bg-amber-500" />
                      <span className="font-medium">{integ.name}</span>
                    </div>
                    <Badge
                      variant="outline"
                      className="text-[10px] text-amber-600 dark:text-amber-400 border-amber-500/30"
                    >
                      Não configurado
                    </Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column (1 span): Active Company Details & Quick Actions */}
        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold">Identidade e Dados</CardTitle>
              <CardDescription className="text-xs">
                Informações da empresa selecionada
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3.5 text-xs">
              <div className="flex items-center justify-between py-1 border-b border-border/60">
                <span className="text-muted-foreground">Razão Social</span>
                <span className="font-medium truncate max-w-[180px] text-right">
                  {activeCompany?.legalName || activeCompany?.name}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-border/60">
                <span className="text-muted-foreground">CNPJ</span>
                <span className="font-mono font-medium">
                  {activeCompany?.cnpj || 'Não informado'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-border/60">
                <span className="text-muted-foreground">E-mail</span>
                <span className="font-medium">{activeCompany?.email}</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-border/60">
                <span className="text-muted-foreground">Telefone</span>
                <span className="font-medium">{activeCompany?.phone}</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-border/60">
                <span className="text-muted-foreground">Fuso Horário</span>
                <span className="font-medium">{activeCompany?.timezone}</span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span className="text-muted-foreground">Cor da Marca</span>
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-3.5 w-3.5 rounded-full border border-border"
                    style={{ backgroundColor: primaryCompanyColor }}
                  />
                  <span className="font-mono font-medium">{primaryCompanyColor}</span>
                </div>
              </div>

              <Button asChild className="w-full mt-2" variant="outline" size="sm">
                <Link to="/configuracoes">
                  <Sliders className="mr-1.5 h-3.5 w-3.5" />
                  Editar Dados e Cores
                </Link>
              </Button>
            </CardContent>
          </Card>

          {/* Filiais card */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-semibold">Unidades / Filiais</CardTitle>
                <Badge variant="secondary" className="text-[10px]">
                  {companyBranches.length}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {companyBranches.map((b) => (
                <div
                  key={b.id}
                  className="p-2.5 rounded-md border border-border/60 flex items-center justify-between"
                >
                  <div className="flex flex-col">
                    <span className="font-medium flex items-center gap-1.5">
                      {b.name}
                      {b.isHeadquarter && (
                        <Badge
                          variant="outline"
                          className="text-[9px] px-1 py-0 border-primary/30 text-primary"
                        >
                          Matriz
                        </Badge>
                      )}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {b.city} - {b.state}
                    </span>
                  </div>
                  <Badge variant={b.active ? 'outline' : 'secondary'} className="text-[10px]">
                    {b.active ? 'Ativa' : 'Inativa'}
                  </Badge>
                </div>
              ))}

              <Button asChild variant="ghost" size="sm" className="w-full text-xs text-primary">
                <Link to="/empresas">Gerenciar Unidades</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
