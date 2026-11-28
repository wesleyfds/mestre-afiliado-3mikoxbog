import React, { useState } from 'react'
import {
  Building2,
  Plus,
  Edit2,
  Power,
  MapPin,
  Building,
  CheckCircle2,
  XCircle,
  ExternalLink,
  Shield,
  Trash2,
  ChevronRight,
  Layers,
  Sparkles,
} from 'lucide-react'
import { useApp } from '@/context/AppContext'
import { Company, Branch } from '@/types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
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
import { formatCNPJ, formatPhoneBR, formatDateBR } from '@/lib/formatters'
import { isSuperadmin } from '@/services/permissions'

export default function Companies() {
  const {
    currentUser,
    companies,
    branches,
    plans,
    createCompany,
    updateCompany,
    createBranch,
    updateBranch,
    deleteBranch,
  } = useApp()

  const activeCompany = companies[0] ?? null
  const isSuperAdmin = isSuperadmin(currentUser)
  const setCompanyStatus = (companyId: string, status: 'active' | 'inactive' | 'trial') => {
    updateCompany(companyId, { status }).catch(() =>
      toast.error('Não foi possível atualizar o status da empresa.'),
    )
  }
  const switchActiveCompany = (_companyId: string) => {
    // O contexto atual é monocompany: a empresa ativa é a primeira da lista.
    toast.info('A empresa ativa é definida pelo vínculo do seu usuário.')
  }

  // Company Modal State
  const [isCompanyModalOpen, setIsCompanyModalOpen] = useState(false)
  const [editingCompany, setEditingCompany] = useState<Company | null>(null)
  const [companyForm, setCompanyForm] = useState({
    name: '',
    legalName: '',
    cnpj: '',
    email: '',
    phone: '',
    status: 'active' as 'active' | 'inactive' | 'trial',
    planId: 'plan_pro',
    primaryColor: '#0284c7',
    accentColor: '#0ea5e9',
    slogan: '',
    logoUrl: '',
  })

  // Branch Modal State
  const [isBranchModalOpen, setIsBranchModalOpen] = useState(false)
  const [selectedCompanyForBranches, setSelectedCompanyForBranches] = useState<Company | null>(null)
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null)
  const [branchForm, setBranchForm] = useState({
    name: '',
    code: '',
    city: '',
    state: 'SP',
    address: '',
    phone: '',
    isHeadquarter: false,
    active: true,
  })

  // Open Create/Edit Company
  const handleOpenCompanyModal = (company?: Company) => {
    if (company) {
      setEditingCompany(company)
      setCompanyForm({
        name: company.name,
        legalName: company.legalName || '',
        cnpj: company.cnpj || '',
        email: company.email,
        phone: company.phone || '',
        status: company.status,
        planId: company.planId,
        primaryColor: company.branding.primaryColor,
        accentColor: company.branding.accentColor,
        slogan: company.branding.slogan || '',
        logoUrl: company.branding.logoUrl || '',
      })
    } else {
      setEditingCompany(null)
      setCompanyForm({
        name: '',
        legalName: '',
        cnpj: '',
        email: '',
        phone: '',
        status: 'active',
        planId: 'plan_pro',
        primaryColor: '#0284c7',
        accentColor: '#0ea5e9',
        slogan: '',
        logoUrl: '',
      })
    }
    setIsCompanyModalOpen(true)
  }

  const handleSaveCompany = (e: React.FormEvent) => {
    e.preventDefault()
    if (!companyForm.name.trim()) {
      toast.error('Informe o nome da empresa')
      return
    }

    if (editingCompany) {
      updateCompany(editingCompany.id, {
        name: companyForm.name,
        legalName: companyForm.legalName,
        cnpj: companyForm.cnpj,
        email: companyForm.email,
        phone: companyForm.phone,
        status: companyForm.status,
        planId: companyForm.planId,
        branding: {
          ...editingCompany.branding,
          primaryColor: companyForm.primaryColor,
          accentColor: companyForm.accentColor,
          slogan: companyForm.slogan,
          logoUrl: companyForm.logoUrl,
        },
      })
      toast.success(`Empresa ${companyForm.name} atualizada com sucesso!`)
    } else {
      createCompany({
        name: companyForm.name,
        legalName: companyForm.legalName,
        cnpj: companyForm.cnpj,
        email: companyForm.email,
        phone: companyForm.phone,
        status: companyForm.status,
        planId: companyForm.planId,
        branding: {
          primaryColor: companyForm.primaryColor,
          accentColor: companyForm.accentColor,
          slogan: companyForm.slogan,
          logoUrl: companyForm.logoUrl || 'https://img.usecurling.com/i?q=building&color=azure',
        },
        timezone: 'America/Sao_Paulo',
        currency: 'BRL',
        dateFormat: 'DD/MM/YYYY',
      }).catch(() => toast.error('Não foi possível cadastrar a empresa.'))
      toast.success(`Empresa ${companyForm.name} cadastrada com matriz inicial!`)
    }

    setIsCompanyModalOpen(false)
  }

  // Branch Modal Handlers
  const handleOpenBranchManagement = (company: Company) => {
    setSelectedCompanyForBranches(company)
    setIsBranchModalOpen(true)
  }

  const handleOpenBranchForm = (branch?: Branch) => {
    if (branch) {
      setEditingBranch(branch)
      setBranchForm({
        name: branch.name,
        code: branch.code,
        city: branch.city,
        state: branch.state,
        address: branch.address || '',
        phone: branch.phone || '',
        isHeadquarter: branch.isHeadquarter,
        active: branch.active,
      })
    } else {
      setEditingBranch(null)
      const count = branches.filter((b) => b.companyId === selectedCompanyForBranches?.id).length
      setBranchForm({
        name: '',
        code: `FIL-0${count + 1}`,
        city: '',
        state: 'SP',
        address: '',
        phone: '',
        isHeadquarter: false,
        active: true,
      })
    }
  }

  const handleSaveBranch = (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedCompanyForBranches) return
    if (!branchForm.name.trim()) {
      toast.error('Informe o nome da filial/unidade')
      return
    }

    if (editingBranch) {
      updateBranch(editingBranch.id, {
        ...branchForm,
      })
      toast.success('Filial atualizada!')
    } else {
      createBranch({
        companyId: selectedCompanyForBranches.id,
        ...branchForm,
      })
      toast.success('Nova filial adicionada!')
    }
    setEditingBranch(null)
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Building2 className="h-6 w-6 text-primary" />
            Empresas & Filiais
          </h1>
          <p className="text-sm text-muted-foreground">
            Cadastre, edite, ative e configure empresas independentes e suas unidades operacionais.
          </p>
        </div>

        {isSuperAdmin && (
          <Button onClick={() => handleOpenCompanyModal()} className="shrink-0">
            <Plus className="mr-1.5 h-4 w-4" />
            Nova Empresa
          </Button>
        )}
      </div>

      {/* Companies List */}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {companies.map((company) => {
          const companyPlan = plans.find((p) => p.id === company.planId)
          const compBranches = branches.filter((b) => b.companyId === company.id)
          const isSelected = activeCompany?.id === company.id

          return (
            <Card
              key={company.id}
              className={`relative overflow-hidden transition-all border ${
                isSelected ? 'ring-2 ring-primary/40 border-primary/50' : 'hover:border-border/80'
              }`}
            >
              {/* Brand Top bar */}
              <div
                className="h-1.5 w-full"
                style={{ backgroundColor: company.branding.primaryColor }}
              />

              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    {company.branding.logoUrl ? (
                      <img
                        src={company.branding.logoUrl}
                        alt=""
                        width={40}
                        height={40}
                        className="h-10 w-10 rounded-lg object-contain p-1 border border-border bg-white"
                      />
                    ) : (
                      <div
                        className="h-10 w-10 rounded-lg flex items-center justify-center font-bold text-white shadow-xs"
                        style={{ backgroundColor: company.branding.primaryColor }}
                      >
                        {company.name[0]}
                      </div>
                    )}
                    <div>
                      <CardTitle className="text-base font-semibold leading-tight">
                        {company.name}
                      </CardTitle>
                      <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">
                        {company.branding.slogan || company.legalName || 'Sem slogan cadastrado'}
                      </p>
                    </div>
                  </div>

                  <Badge
                    variant={company.status === 'active' ? 'outline' : 'secondary'}
                    className={`text-[10px] shrink-0 ${
                      company.status === 'active'
                        ? 'border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
                        : ''
                    }`}
                  >
                    {company.status === 'active'
                      ? 'Ativa'
                      : company.status === 'trial'
                        ? 'Em Teste'
                        : 'Inativa'}
                  </Badge>
                </div>
              </CardHeader>

              <CardContent className="space-y-3.5 text-xs">
                <div className="space-y-1.5 border-t border-border/60 pt-2.5">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Plano:</span>
                    <span className="font-semibold text-foreground">
                      {companyPlan?.name || 'Personalizado'}
                    </span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>CNPJ:</span>
                    <span className="font-mono text-foreground">
                      {company.cnpj || 'Não informado'}
                    </span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>E-mail:</span>
                    <span className="text-foreground truncate max-w-[170px]">{company.email}</span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>Filiais cadastradas:</span>
                    <span className="font-medium text-foreground">
                      {compBranches.length} unidade(s)
                    </span>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="pt-2 flex flex-col gap-2">
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1 text-xs h-8"
                      onClick={() => handleOpenBranchManagement(company)}
                    >
                      <MapPin className="mr-1 h-3.5 w-3.5" />
                      Filiais ({compBranches.length})
                    </Button>

                    <Button
                      variant="outline"
                      size="sm"
                      className="text-xs h-8 px-2.5"
                      onClick={() => handleOpenCompanyModal(company)}
                      aria-label={`Editar ${company.name}`}
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </Button>

                    {isSuperAdmin && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className={`text-xs h-8 px-2.5 ${
                          company.status === 'active' ? 'text-amber-600' : 'text-emerald-600'
                        }`}
                        onClick={() => {
                          const nextStatus = company.status === 'active' ? 'inactive' : 'active'
                          setCompanyStatus(company.id, nextStatus)
                          toast.success(
                            `Status de ${company.name} alterado para ${
                              nextStatus === 'active' ? 'Ativo' : 'Inativo'
                            }`,
                          )
                        }}
                        aria-label={
                          company.status === 'active'
                            ? `Desativar empresa ${company.name}`
                            : `Ativar empresa ${company.name}`
                        }
                      >
                        <Power className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>

                  {isSuperAdmin && !isSelected && (
                    <Button
                      variant="secondary"
                      size="sm"
                      className="w-full text-xs h-8"
                      onClick={() => {
                        switchActiveCompany(company.id)
                      }}
                    >
                      Visualizar Painel Desta Empresa
                    </Button>
                  )}
                  {isSelected && (
                    <div className="text-center text-[11px] font-medium text-primary py-1">
                      Empresa atualmente selecionada
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Modal Cadastrar/Editar Empresa */}
      <Dialog open={isCompanyModalOpen} onOpenChange={setIsCompanyModalOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingCompany ? 'Editar Empresa' : 'Cadastrar Nova Empresa'}
            </DialogTitle>
            <DialogDescription>
              Preencha os dados cadastrais, situação e plano da empresa no sistema.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveCompany} className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5 col-span-2 sm:col-span-1">
                <Label htmlFor="comp-name">Nome Fantasia *</Label>
                <Input
                  id="comp-name"
                  placeholder="Ex: Crystal Life"
                  value={companyForm.name}
                  onChange={(e) => setCompanyForm({ ...companyForm, name: e.target.value })}
                  required
                />
              </div>

              <div className="space-y-1.5 col-span-2 sm:col-span-1">
                <Label htmlFor="comp-legal">Razão Social</Label>
                <Input
                  id="comp-legal"
                  placeholder="Ex: Crystal Life Suplementos Ltda"
                  value={companyForm.legalName}
                  onChange={(e) => setCompanyForm({ ...companyForm, legalName: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="comp-cnpj">CNPJ</Label>
                <Input
                  id="comp-cnpj"
                  placeholder="00.000.000/0000-00"
                  value={companyForm.cnpj}
                  onChange={(e) =>
                    setCompanyForm({ ...companyForm, cnpj: formatCNPJ(e.target.value) })
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="comp-phone">Telefone / WhatsApp</Label>
                <Input
                  id="comp-phone"
                  placeholder="(11) 90000-0000"
                  value={companyForm.phone}
                  onChange={(e) =>
                    setCompanyForm({ ...companyForm, phone: formatPhoneBR(e.target.value) })
                  }
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="comp-email">E-mail Principal *</Label>
              <Input
                id="comp-email"
                type="email"
                placeholder="contato@empresa.com.br"
                value={companyForm.email}
                onChange={(e) => setCompanyForm({ ...companyForm, email: e.target.value })}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="comp-plan">Plano de Assinatura</Label>
                <Select
                  value={companyForm.planId}
                  onValueChange={(val) => setCompanyForm({ ...companyForm, planId: val })}
                >
                  <SelectTrigger id="comp-plan">
                    <SelectValue placeholder="Selecione o plano" />
                  </SelectTrigger>
                  <SelectContent>
                    {plans.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="comp-status">Situação</Label>
                <Select
                  value={companyForm.status}
                  onValueChange={(val: any) => setCompanyForm({ ...companyForm, status: val })}
                >
                  <SelectTrigger id="comp-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Ativa</SelectItem>
                    <SelectItem value="trial">Em Teste (Trial)</SelectItem>
                    <SelectItem value="inactive">Inativa / Suspensa</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="comp-slogan">Slogan ou Descrição Curta</Label>
              <Input
                id="comp-slogan"
                placeholder="Ex: Distribuidora de Vitaminas e Suplementos"
                value={companyForm.slogan}
                onChange={(e) => setCompanyForm({ ...companyForm, slogan: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="comp-color">Cor Primária (Hexadecimal)</Label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    id="comp-color"
                    value={companyForm.primaryColor}
                    onChange={(e) =>
                      setCompanyForm({ ...companyForm, primaryColor: e.target.value })
                    }
                    className="h-9 w-12 rounded cursor-pointer border border-border p-1"
                  />
                  <Input
                    value={companyForm.primaryColor}
                    onChange={(e) =>
                      setCompanyForm({ ...companyForm, primaryColor: e.target.value })
                    }
                    className="font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="comp-logo">URL do Logotipo</Label>
                <Input
                  id="comp-logo"
                  placeholder="https://..."
                  value={companyForm.logoUrl}
                  onChange={(e) => setCompanyForm({ ...companyForm, logoUrl: e.target.value })}
                />
              </div>
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setIsCompanyModalOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit">Salvar Empresa</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Gerenciamento de Filiais */}
      <Dialog open={isBranchModalOpen} onOpenChange={setIsBranchModalOpen}>
        <DialogContent className="max-w-xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MapPin className="h-5 w-5 text-primary" />
              Filiais e Unidades: {selectedCompanyForBranches?.name}
            </DialogTitle>
            <DialogDescription>
              Cadastre matriz, filiais e centros de distribuição vinculados a esta empresa.
            </DialogDescription>
          </DialogHeader>

          {/* New branch form inside dialog */}
          <div className="space-y-4 pt-2">
            <div className="flex items-center justify-between border-b pb-2">
              <span className="font-semibold text-xs">
                {editingBranch ? 'Editando Filial' : 'Adicionar Nova Filial'}
              </span>
              {editingBranch && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs h-7"
                  onClick={() => setEditingBranch(null)}
                >
                  Cancelar Edição
                </Button>
              )}
            </div>

            <form
              onSubmit={handleSaveBranch}
              className="grid grid-cols-2 gap-3 text-xs bg-muted/30 p-3 rounded-lg border"
            >
              <div className="space-y-1 col-span-2 sm:col-span-1">
                <Label htmlFor="branch-name">Nome da Filial *</Label>
                <Input
                  id="branch-name"
                  placeholder="Ex: Filial Campinas"
                  value={branchForm.name}
                  onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })}
                  required
                />
              </div>

              <div className="space-y-1 col-span-2 sm:col-span-1">
                <Label htmlFor="branch-code">Código Identificador</Label>
                <Input
                  id="branch-code"
                  placeholder="Ex: FIL-01"
                  value={branchForm.code}
                  onChange={(e) => setBranchForm({ ...branchForm, code: e.target.value })}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="branch-city">Cidade *</Label>
                <Input
                  id="branch-city"
                  placeholder="Ex: Campinas"
                  value={branchForm.city}
                  onChange={(e) => setBranchForm({ ...branchForm, city: e.target.value })}
                  required
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="branch-state">UF</Label>
                <Input
                  id="branch-state"
                  placeholder="SP"
                  maxLength={2}
                  value={branchForm.state}
                  onChange={(e) =>
                    setBranchForm({ ...branchForm, state: e.target.value.toUpperCase() })
                  }
                />
              </div>

              <div className="space-y-1 col-span-2">
                <Label htmlFor="branch-addr">Endereço Completo</Label>
                <Input
                  id="branch-addr"
                  placeholder="Ex: Av. das Américas, 500"
                  value={branchForm.address}
                  onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })}
                />
              </div>

              <div className="col-span-2 flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={branchForm.isHeadquarter}
                    onChange={(e) =>
                      setBranchForm({ ...branchForm, isHeadquarter: e.target.checked })
                    }
                    className="rounded border-border"
                  />
                  <span>Definir como Matriz Principal</span>
                </label>

                <Button type="submit" size="sm">
                  {editingBranch ? 'Atualizar Filial' : 'Adicionar Filial'}
                </Button>
              </div>
            </form>

            {/* Existing branches list */}
            <div className="space-y-2 pt-2">
              <span className="text-xs font-semibold block">Filiais Cadastradas:</span>
              {branches
                .filter((b) => b.companyId === selectedCompanyForBranches?.id)
                .map((branch) => (
                  <div
                    key={branch.id}
                    className="p-2.5 rounded-md border border-border/80 flex items-center justify-between text-xs bg-card"
                  >
                    <div>
                      <div className="font-medium flex items-center gap-1.5">
                        {branch.name}
                        {branch.isHeadquarter && (
                          <Badge
                            variant="outline"
                            className="text-[9px] px-1 py-0 text-primary border-primary/30"
                          >
                            Matriz
                          </Badge>
                        )}
                        <span className="text-[11px] text-muted-foreground font-mono">
                          ({branch.code})
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {branch.city}/{branch.state} {branch.address ? `• ${branch.address}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => handleOpenBranchForm(branch)}
                        aria-label={`Editar ${branch.name}`}
                      >
                        <Edit2 className="h-3 w-3" />
                      </Button>
                      {!branch.isHeadquarter && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-destructive hover:text-destructive"
                          onClick={() => {
                            if (window.confirm(`Deseja excluir a filial ${branch.name}?`)) {
                              deleteBranch(branch.id)
                              toast.success('Filial removida.')
                            }
                          }}
                          aria-label={`Excluir ${branch.name}`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsBranchModalOpen(false)}>
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
