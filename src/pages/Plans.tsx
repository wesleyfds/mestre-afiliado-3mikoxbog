import React, { useState } from 'react'
import {
  Package,
  Plus,
  Check,
  CheckCircle2,
  XCircle,
  Edit2,
  Building2,
  Layers,
  Sparkles,
  ToggleLeft,
  ToggleRight,
  Shield,
  Zap,
} from 'lucide-react'
import { useApp } from '@/context/AppContext'
import { Plan, ModuleKey, Company } from '@/types'
import { MODULE_DEFINITIONS } from '@/data/initialData'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { toast } from 'sonner'
import { formatCurrencyBRL } from '@/lib/formatters'
import { isSuperadmin } from '@/services/permissions'

export default function PlansAndModules() {
  const { plans, companies, currentUser, createPlan, updatePlan, updateCompany } = useApp()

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

  // Selected company to configure modules
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>(
    activeCompany?.id || companies[0]?.id || 'comp_crystallife',
  )

  const targetCompany =
    companies.find((c) => c.id === selectedCompanyId) || activeCompany || companies[0]
  const targetCompanyModules = targetCompany ? getAvailableModulesForCompany(targetCompany) : []

  // Plan modal
  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false)
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null)
  const [planForm, setPlanForm] = useState({
    name: '',
    description: '',
    priceMonthly: 297,
    maxUsers: 5,
    maxBranches: 2,
    enabledModules: ['dashboard', 'attendance', 'crm', 'settings'] as ModuleKey[],
    isPopular: false,
    active: true,
  })

  // Commercial modules list
  const commercialModules = MODULE_DEFINITIONS.filter((m) => m.commercial)

  const handleOpenPlanModal = (plan?: Plan) => {
    if (plan) {
      setEditingPlan(plan)
      setPlanForm({
        name: plan.name,
        description: plan.description,
        priceMonthly: plan.priceMonthly,
        maxUsers: plan.maxUsers,
        maxBranches: plan.maxBranches,
        enabledModules: [...plan.enabledModules],
        isPopular: !!plan.isPopular,
        active: plan.active,
      })
    } else {
      setEditingPlan(null)
      setPlanForm({
        name: '',
        description: '',
        priceMonthly: 297,
        maxUsers: 5,
        maxBranches: 2,
        enabledModules: ['dashboard', 'attendance', 'crm', 'settings'],
        isPopular: false,
        active: true,
      })
    }
    setIsPlanModalOpen(true)
  }

  const handleTogglePlanModule = (moduleKey: ModuleKey) => {
    setPlanForm((prev) => {
      const exists = prev.enabledModules.includes(moduleKey)
      return {
        ...prev,
        enabledModules: exists
          ? prev.enabledModules.filter((k) => k !== moduleKey)
          : [...prev.enabledModules, moduleKey],
      }
    })
  }

  const handleSavePlan = (e: React.FormEvent) => {
    e.preventDefault()
    if (!planForm.name.trim()) {
      toast.error('Informe o nome do plano de assinatura.')
      return
    }

    if (editingPlan) {
      updatePlan(editingPlan.id, {
        ...planForm,
      })
      toast.success(`Plano ${planForm.name} atualizado com sucesso!`)
    } else {
      createPlan({
        ...planForm,
      })
      toast.success(`Novo plano ${planForm.name} criado com sucesso!`)
    }

    setIsPlanModalOpen(false)
  }

  const handleToggleModuleForCompany = (moduleKey: ModuleKey, currentlyEnabled: boolean) => {
    if (!targetCompany) return
    // Persiste a lista customizada de módulos habilitados da empresa.
    const current = targetCompany.customEnabledModules ?? []
    const next = currentlyEnabled
      ? current.filter((k) => k !== moduleKey)
      : ([...current, moduleKey] as Company['customEnabledModules'])
    updateCompany(targetCompany.id, { customEnabledModules: next }).catch(() =>
      toast.error('Não foi possível atualizar os módulos da empresa.'),
    )
    toast.success(
      `Módulo "${MODULE_DEFINITIONS.find((m) => m.key === moduleKey)?.name}" ${
        !currentlyEnabled ? 'ativado' : 'desativado'
      } para ${targetCompany.name}!`,
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Package className="h-6 w-6 text-primary" />
            Planos & Ativação de Módulos
          </h1>
          <p className="text-sm text-muted-foreground">
            Configure pacotes de assinatura e libere ou bloqueie módulos comercializáveis
            individualmente por empresa.
          </p>
        </div>

        {isSuperAdmin && (
          <Button onClick={() => handleOpenPlanModal()}>
            <Plus className="mr-1.5 h-4 w-4" />
            Criar Novo Plano
          </Button>
        )}
      </div>

      <Tabs defaultValue="modules-by-company" className="space-y-4">
        <TabsList>
          <TabsTrigger value="modules-by-company" className="flex items-center gap-1.5">
            <Building2 className="h-4 w-4" />
            Módulos por Empresa
          </TabsTrigger>
          <TabsTrigger value="plans" className="flex items-center gap-1.5">
            <Package className="h-4 w-4" />
            Catálogo de Planos ({plans.length})
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Module Activation per Company */}
        <TabsContent value="modules-by-company" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">Módulos Habilitados por Empresa</CardTitle>
                  <CardDescription className="text-xs">
                    O menu principal de cada empresa exibe apenas os módulos liberados aqui.
                  </CardDescription>
                </div>

                {/* Company Switcher */}
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground font-medium whitespace-nowrap">
                    Selecionar Empresa:
                  </span>
                  <Select
                    value={selectedCompanyId}
                    onValueChange={(val) => setSelectedCompanyId(val)}
                  >
                    <SelectTrigger className="w-[200px] h-8 text-xs font-semibold">
                      <SelectValue placeholder="Escolha a empresa" />
                    </SelectTrigger>
                    <SelectContent>
                      {companies.map((c) => (
                        <SelectItem key={c.id} value={c.id} className="text-xs">
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              {/* Selected company summary */}
              <div className="p-3 rounded-lg bg-muted/40 border border-border/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2.5">
                  <div
                    className="h-3.5 w-3.5 rounded-full"
                    style={{ backgroundColor: targetCompany?.branding?.primaryColor || '#0284c7' }}
                  />
                  <div>
                    <span className="font-semibold text-foreground">{targetCompany?.name}</span>
                    <span className="text-muted-foreground ml-2">
                      (Plano:{' '}
                      <span className="font-medium text-foreground">
                        {plans.find((p) => p.id === targetCompany?.planId)?.name || 'Customizado'}
                      </span>
                      )
                    </span>
                  </div>
                </div>
                <Badge variant="outline" className="w-fit text-[11px]">
                  {targetCompanyModules.length} módulos liberados
                </Badge>
              </div>

              {/* Commercial Modules Toggle Grid */}
              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {commercialModules.map((mod) => {
                  const isEnabled = targetCompanyModules.includes(mod.key)

                  return (
                    <div
                      key={mod.key}
                      className={`p-4 rounded-xl border transition-all flex flex-col justify-between ${
                        isEnabled
                          ? 'border-primary/50 bg-primary/5 shadow-2xs'
                          : 'border-border bg-card opacity-80'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-xs text-foreground">{mod.name}</span>
                          <Badge
                            variant={isEnabled ? 'default' : 'secondary'}
                            className="text-[10px] px-1.5 py-0"
                          >
                            {isEnabled ? 'Liberado' : 'Bloqueado'}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-muted-foreground leading-relaxed">
                          {mod.description}
                        </p>
                      </div>

                      <div className="pt-3.5 mt-2 border-t border-border/60 flex items-center justify-between">
                        <span className="text-[11px] text-muted-foreground">
                          {isEnabled ? 'Visível no menu' : 'Oculto no menu'}
                        </span>
                        <Button
                          variant={isEnabled ? 'destructive' : 'default'}
                          size="sm"
                          className="h-7 text-xs px-2.5"
                          onClick={() => handleToggleModuleForCompany(mod.key, isEnabled)}
                        >
                          {isEnabled ? 'Desativar' : 'Liberar Módulo'}
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Subscription Plans */}
        <TabsContent value="plans" className="space-y-4">
          <div className="grid gap-6 md:grid-cols-3">
            {plans.map((plan) => {
              const activeCompaniesInPlan = companies.filter((c) => c.planId === plan.id).length

              return (
                <Card
                  key={plan.id}
                  className={`relative flex flex-col justify-between border ${
                    plan.isPopular ? 'border-primary shadow-md' : 'border-border'
                  }`}
                >
                  {plan.isPopular && (
                    <div className="absolute -top-2.5 left-1/2 -translate-x-1/2">
                      <Badge className="bg-primary text-primary-foreground text-[10px] font-semibold">
                        Mais Popular
                      </Badge>
                    </div>
                  )}

                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-lg font-bold">{plan.name}</CardTitle>
                      <Badge variant="outline" className="text-[10px]">
                        {activeCompaniesInPlan} empresa(s)
                      </Badge>
                    </div>
                    <CardDescription className="text-xs min-h-[32px]">
                      {plan.description}
                    </CardDescription>

                    <div className="pt-2">
                      <span className="text-2xl font-extrabold text-foreground">
                        {formatCurrencyBRL(plan.priceMonthly)}
                      </span>
                      <span className="text-xs text-muted-foreground"> /mês</span>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4 text-xs">
                    <div className="space-y-1.5 text-muted-foreground border-t border-border pt-3">
                      <div className="flex justify-between">
                        <span>Limite de Usuários:</span>
                        <span className="font-semibold text-foreground">Até {plan.maxUsers}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Filiais Permitidas:</span>
                        <span className="font-semibold text-foreground">
                          Até {plan.maxBranches}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="font-semibold text-foreground block">
                        Módulos Comercializáveis:
                      </span>
                      <div className="space-y-1">
                        {commercialModules.map((m) => {
                          const hasModule = plan.enabledModules.includes(m.key)
                          return (
                            <div
                              key={m.key}
                              className={`flex items-center gap-1.5 text-[11px] ${
                                hasModule
                                  ? 'text-foreground font-medium'
                                  : 'text-muted-foreground/60'
                              }`}
                            >
                              {hasModule ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                              ) : (
                                <XCircle className="h-3.5 w-3.5 text-muted-foreground/40 shrink-0" />
                              )}
                              <span>{m.name}</span>
                            </div>
                          )
                        })}
                      </div>
                    </div>

                    {isSuperAdmin && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full text-xs mt-2"
                        onClick={() => handleOpenPlanModal(plan)}
                      >
                        <Edit2 className="mr-1.5 h-3.5 w-3.5" />
                        Editar Plano
                      </Button>
                    )}
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </TabsContent>
      </Tabs>

      {/* Modal Criar/Editar Plano */}
      <Dialog open={isPlanModalOpen} onOpenChange={setIsPlanModalOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingPlan ? 'Editar Plano de Assinatura' : 'Criar Novo Plano'}
            </DialogTitle>
            <DialogDescription>
              Defina o nome, valor mensal e quais módulos estão incluídos por padrão no plano.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSavePlan} className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <Label htmlFor="plan-name">Nome do Plano *</Label>
              <Input
                id="plan-name"
                placeholder="Ex: Plano Escala Pro"
                value={planForm.name}
                onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="plan-desc">Descrição Comercial</Label>
              <Input
                id="plan-desc"
                placeholder="Ex: Ideal para distribuidoras em expansão"
                value={planForm.description}
                onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="plan-price">Mensalidade (R$)</Label>
                <Input
                  id="plan-price"
                  type="number"
                  min="0"
                  step="1"
                  value={planForm.priceMonthly}
                  onChange={(e) =>
                    setPlanForm({ ...planForm, priceMonthly: Number(e.target.value) })
                  }
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="plan-users">Máx Usuários</Label>
                <Input
                  id="plan-users"
                  type="number"
                  min="1"
                  value={planForm.maxUsers}
                  onChange={(e) => setPlanForm({ ...planForm, maxUsers: Number(e.target.value) })}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="plan-branches">Máx Filiais</Label>
                <Input
                  id="plan-branches"
                  type="number"
                  min="1"
                  value={planForm.maxBranches}
                  onChange={(e) =>
                    setPlanForm({ ...planForm, maxBranches: Number(e.target.value) })
                  }
                  required
                />
              </div>
            </div>

            {/* Modules Checkboxes */}
            <div className="space-y-2 pt-2 border-t">
              <Label className="block">Módulos Incluídos no Pacote:</Label>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {commercialModules.map((m) => {
                  const checked = planForm.enabledModules.includes(m.key)
                  return (
                    <label
                      key={m.key}
                      className="flex items-center gap-2 p-2 rounded border border-border/80 hover:bg-muted/40 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleTogglePlanModule(m.key)}
                        className="rounded border-border"
                      />
                      <span>{m.name}</span>
                    </label>
                  )
                })}
              </div>
            </div>

            <div className="pt-2 flex items-center gap-2">
              <label className="flex items-center gap-2 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={planForm.isPopular}
                  onChange={(e) => setPlanForm({ ...planForm, isPopular: e.target.checked })}
                  className="rounded border-border"
                />
                <span>Destacar como "Mais Popular"</span>
              </label>
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setIsPlanModalOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit">Salvar Plano</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
