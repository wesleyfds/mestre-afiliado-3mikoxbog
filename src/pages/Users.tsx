import React, { useState } from 'react'
import {
  Users2,
  Plus,
  Shield,
  ShieldCheck,
  Building,
  Edit2,
  Trash2,
  Power,
  FolderTree,
  Check,
  CheckCheck,
} from 'lucide-react'
import { useApp } from '@/context/AppContext'
import { AppUser, UserProfile, Department, SystemRole, ModuleKey } from '@/types'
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
import { formatPhoneBR } from '@/lib/formatters'
import { isSuperadmin } from '@/services/permissions'

export default function UsersAndPermissions() {
  const {
    users,
    profiles,
    departments,
    branches,
    companies,
    currentUser,
    createUser,
    updateUser,
    createDepartment,
    deleteDepartment,
    createProfile,
    updateProfile,
  } = useApp()

  const activeCompany =
    companies.find((c) => c.id === currentUser?.companyId) || companies[0] || null
  const isSuperAdmin = isSuperadmin(currentUser)

  // Filter users by active company if not platform superadmin
  const visibleUsers = users.filter((u) => {
    if (isSuperAdmin) return true
    return u.companyId === activeCompany?.id
  })

  const visibleDepartments = departments.filter((d) => {
    if (isSuperAdmin) return true
    return d.companyId === activeCompany?.id
  })

  // User modal state
  const [isUserModalOpen, setIsUserModalOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<AppUser | null>(null)
  const [userForm, setUserForm] = useState({
    name: '',
    email: '',
    password: 'demo',
    companyId: activeCompany?.id || '',
    branchId: '',
    departmentId: '',
    role: 'attendant' as SystemRole,
    profileId: 'prof_attendant',
    phone: '',
    active: true,
  })

  // Department modal state
  const [isDeptModalOpen, setIsDeptModalOpen] = useState(false)
  const [deptForm, setDeptForm] = useState({
    name: '',
    description: '',
    companyId: activeCompany?.id || '',
  })

  // Profile permissions modal state
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false)
  const [selectedProfile, setSelectedProfile] = useState<UserProfile | null>(null)

  const handleOpenUserModal = (user?: AppUser) => {
    if (user) {
      setEditingUser(user)
      setUserForm({
        name: user.name,
        email: user.email,
        password: user.password || 'demo',
        companyId: user.companyId || activeCompany?.id || '',
        branchId: user.branchId || '',
        departmentId: user.departmentId || '',
        role: user.role,
        profileId: user.profileId,
        phone: user.phone || '',
        active: user.active,
      })
    } else {
      setEditingUser(null)
      setUserForm({
        name: '',
        email: '',
        password: 'demo',
        companyId: activeCompany?.id || '',
        branchId: branches.find((b) => b.companyId === activeCompany?.id)?.id || '',
        departmentId: departments.find((d) => d.companyId === activeCompany?.id)?.id || '',
        role: 'attendant',
        profileId: 'prof_attendant',
        phone: '',
        active: true,
      })
    }
    setIsUserModalOpen(true)
  }

  const handleSaveUser = (e: React.FormEvent) => {
    e.preventDefault()
    if (!userForm.name.trim() || !userForm.email.trim()) {
      toast.error('Preencha nome e e-mail do usuário.')
      return
    }

    if (editingUser) {
      updateUser(editingUser.id, {
        name: userForm.name,
        email: userForm.email,
        password: userForm.password,
        companyId: userForm.role === 'superadmin' ? null : userForm.companyId,
        branchId: userForm.branchId || null,
        departmentId: userForm.departmentId || null,
        role: userForm.role,
        profileId: userForm.profileId,
        phone: userForm.phone,
        active: userForm.active,
      })
      toast.success(`Usuário ${userForm.name} atualizado!`)
    } else {
      createUser({
        name: userForm.name,
        email: userForm.email,
        password: userForm.password || 'demo',
        companyId: userForm.role === 'superadmin' ? null : userForm.companyId,
        branchId: userForm.branchId || null,
        departmentId: userForm.departmentId || null,
        role: userForm.role,
        profileId: userForm.profileId,
        phone: userForm.phone,
        active: userForm.active,
        avatarUrl: `https://img.usecurling.com/ppl/thumbnail?gender=male&seed=${Date.now() % 500}`,
      })
      toast.success(`Usuário ${userForm.name} cadastrado com sucesso!`)
    }

    setIsUserModalOpen(false)
  }

  const handleSaveDepartment = (e: React.FormEvent) => {
    e.preventDefault()
    if (!deptForm.name.trim()) {
      toast.error('Informe o nome do departamento.')
      return
    }
    createDepartment({
      companyId: deptForm.companyId || activeCompany?.id || 'comp_crystallife',
      name: deptForm.name,
      description: deptForm.description,
      active: true,
    })
    toast.success(`Departamento "${deptForm.name}" cadastrado!`)
    setDeptForm({ name: '', description: '', companyId: activeCompany?.id || '' })
    setIsDeptModalOpen(false)
  }

  const handleOpenProfilePermissions = (profile: UserProfile) => {
    setSelectedProfile(JSON.parse(JSON.stringify(profile)))
    setIsProfileModalOpen(true)
  }

  const handleTogglePermission = (
    moduleKey: ModuleKey,
    field: 'canView' | 'canCreate' | 'canEdit' | 'canDelete' | 'canAdmin',
  ) => {
    if (!selectedProfile) return
    const updatedPermissions = selectedProfile.permissions.map((p) => {
      if (p.module === moduleKey) {
        return { ...p, [field]: !p[field] }
      }
      return p
    })
    setSelectedProfile({
      ...selectedProfile,
      permissions: updatedPermissions,
    })
  }

  const handleSaveProfilePermissions = () => {
    if (!selectedProfile) return
    updateProfile(selectedProfile.id, {
      permissions: selectedProfile.permissions,
    })
    toast.success(`Permissões do perfil "${selectedProfile.name}" salvas!`)
    setIsProfileModalOpen(false)
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Users2 className="h-6 w-6 text-primary" />
            Usuários, Perfis & Permissões
          </h1>
          <p className="text-sm text-muted-foreground">
            Gerencie os colaboradores da empresa, seus departamentos e as permissões de acesso por
            módulo e ação.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button variant="outline" onClick={() => setIsDeptModalOpen(true)}>
            <FolderTree className="mr-1.5 h-4 w-4" />
            Novo Departamento
          </Button>
          <Button onClick={() => handleOpenUserModal()}>
            <Plus className="mr-1.5 h-4 w-4" />
            Novo Usuário
          </Button>
        </div>
      </div>

      <Tabs defaultValue="users" className="space-y-4">
        <TabsList>
          <TabsTrigger value="users" className="flex items-center gap-1.5">
            <Users2 className="h-4 w-4" />
            Usuários ({visibleUsers.length})
          </TabsTrigger>
          <TabsTrigger value="profiles" className="flex items-center gap-1.5">
            <Shield className="h-4 w-4" />
            Perfis & Permissões ({profiles.length})
          </TabsTrigger>
          <TabsTrigger value="departments" className="flex items-center gap-1.5">
            <FolderTree className="h-4 w-4" />
            Departamentos & Setores ({visibleDepartments.length})
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Users */}
        <TabsContent value="users" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Equipe e Colaboradores</CardTitle>
              <CardDescription className="text-xs">
                {isSuperAdmin
                  ? 'Exibindo todos os usuários cadastrados na plataforma'
                  : `Colaboradores com acesso à empresa ${activeCompany?.name}`}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <caption className="sr-only">Tabela de Usuários e Permissões</caption>
                  <thead className="text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border">
                    <tr>
                      <th scope="col" className="py-2.5 px-3">
                        Colaborador
                      </th>
                      <th scope="col" className="py-2.5 px-3">
                        E-mail
                      </th>
                      <th scope="col" className="py-2.5 px-3">
                        Empresa / Unidade
                      </th>
                      <th scope="col" className="py-2.5 px-3">
                        Departamento
                      </th>
                      <th scope="col" className="py-2.5 px-3">
                        Perfil
                      </th>
                      <th scope="col" className="py-2.5 px-3">
                        Situação
                      </th>
                      <th scope="col" className="py-2.5 px-3 text-right">
                        Ações
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {visibleUsers.map((u) => {
                      const userCompany = companies.find((c) => c.id === u.companyId)
                      const userBranch = branches.find((b) => b.id === u.branchId)
                      const userDept = departments.find((d) => d.id === u.departmentId)
                      const userProfile = profiles.find((p) => p.id === u.profileId)

                      return (
                        <tr key={u.id} className="hover:bg-muted/30">
                          <td className="py-2.5 px-3 font-medium text-foreground whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span className="h-6 w-6 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-[10px]">
                                {u.name[0]}
                              </span>
                              <span>{u.name}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-muted-foreground font-mono">{u.email}</td>
                          <td className="py-2.5 px-3">
                            <div className="flex flex-col">
                              <span className="font-medium text-foreground">
                                {u.role === 'superadmin'
                                  ? 'Plataforma Geral'
                                  : userCompany?.name || '-'}
                              </span>
                              {userBranch && (
                                <span className="text-[10px] text-muted-foreground">
                                  {userBranch.name}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-muted-foreground">
                            {userDept?.name || 'Geral'}
                          </td>
                          <td className="py-2.5 px-3">
                            <Badge variant="outline" className="text-[10px] font-normal">
                              {userProfile?.name || u.role}
                            </Badge>
                          </td>
                          <td className="py-2.5 px-3">
                            <Badge
                              variant={u.active ? 'outline' : 'secondary'}
                              className={`text-[10px] ${
                                u.active
                                  ? 'border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
                                  : ''
                              }`}
                            >
                              {u.active ? 'Ativo' : 'Inativo'}
                            </Badge>
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                onClick={() => handleOpenUserModal(u)}
                                aria-label={`Editar ${u.name}`}
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className={`h-7 w-7 ${u.active ? 'text-amber-600' : 'text-emerald-600'}`}
                                onClick={() => {
                                  updateUser(u.id, { active: !u.active })
                                    .then(() =>
                                      toast.success(
                                        `Usuário ${u.name} ${u.active ? 'desativado' : 'ativado'}`,
                                      ),
                                    )
                                    .catch(() =>
                                      toast.error(
                                        `Não foi possível alterar o status de ${u.name}.`,
                                      ),
                                    )
                                }}
                                aria-label={u.active ? `Desativar ${u.name}` : `Ativar ${u.name}`}
                              >
                                <Power className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Profiles & Permissions */}
        <TabsContent value="profiles" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {profiles.map((prof) => (
              <Card key={prof.id} className="border-border">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between">
                    <CardTitle className="text-base font-semibold">{prof.name}</CardTitle>
                    {prof.isSystemDefault && (
                      <Badge variant="secondary" className="text-[10px]">
                        Padrão do Sistema
                      </Badge>
                    )}
                  </div>
                  <CardDescription className="text-xs">{prof.description}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="p-2.5 rounded-md bg-muted/40 text-[11px] space-y-1">
                    <p className="font-semibold text-foreground">Acessos configurados:</p>
                    <p className="text-muted-foreground">
                      {prof.role === 'superadmin'
                        ? 'Controle irrestrito a todos os módulos e ações'
                        : `${prof.permissions.filter((p) => p.canView).length} módulos visualizáveis, ${
                            prof.permissions.filter((p) => p.canEdit).length
                          } com permissão de edição.`}
                    </p>
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full text-xs"
                    onClick={() => handleOpenProfilePermissions(prof)}
                  >
                    <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
                    Gerenciar Matriz de Permissões
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* Tab 3: Departments */}
        <TabsContent value="departments" className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleDepartments.map((dept) => {
              const deptUsers = users.filter((u) => u.departmentId === dept.id)
              const deptCompany = companies.find((c) => c.id === dept.companyId)

              return (
                <Card key={dept.id} className="border-border">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-sm font-semibold">{dept.name}</CardTitle>
                      <Badge variant="outline" className="text-[10px]">
                        {deptUsers.length} membros
                      </Badge>
                    </div>
                    <CardDescription className="text-xs">
                      {dept.description || 'Sem descrição cadastrada'}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs">
                    <div className="text-[11px] text-muted-foreground flex justify-between border-t border-border/60 pt-2">
                      <span>Empresa:</span>
                      <span className="font-medium text-foreground">
                        {deptCompany?.name || '-'}
                      </span>
                    </div>

                    <div className="flex items-center justify-end">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive h-7 text-xs px-2"
                        onClick={() => {
                          if (window.confirm(`Deseja remover o departamento ${dept.name}?`)) {
                            deleteDepartment(dept.id)
                            toast.success('Departamento removido.')
                          }
                        }}
                      >
                        <Trash2 className="mr-1 h-3 w-3" />
                        Remover
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </TabsContent>
      </Tabs>

      {/* Modal Cadastrar / Editar Usuário */}
      <Dialog open={isUserModalOpen} onOpenChange={setIsUserModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingUser ? 'Editar Usuário' : 'Cadastrar Novo Usuário'}</DialogTitle>
            <DialogDescription>
              Vincule o colaborador à empresa, defina o departamento e selecione seu nível de
              acesso.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveUser} className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5 col-span-2 sm:col-span-1">
                <Label htmlFor="u-name">Nome Completo *</Label>
                <Input
                  id="u-name"
                  placeholder="Nome do colaborador"
                  value={userForm.name}
                  onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
                  required
                />
              </div>

              <div className="space-y-1.5 col-span-2 sm:col-span-1">
                <Label htmlFor="u-email">E-mail de Acesso *</Label>
                <Input
                  id="u-email"
                  type="email"
                  placeholder="colaborador@empresa.com"
                  value={userForm.email}
                  onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="u-password">Senha de Demonstração</Label>
                <Input
                  id="u-password"
                  placeholder="demo"
                  value={userForm.password}
                  onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="u-phone">Telefone / WhatsApp</Label>
                <Input
                  id="u-phone"
                  placeholder="(11) 90000-0000"
                  value={userForm.phone}
                  onChange={(e) =>
                    setUserForm({ ...userForm, phone: formatPhoneBR(e.target.value) })
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="u-company">Empresa Vinculada</Label>
                <Select
                  value={userForm.companyId}
                  onValueChange={(val) => setUserForm({ ...userForm, companyId: val })}
                  disabled={userForm.role === 'superadmin'}
                >
                  <SelectTrigger id="u-company">
                    <SelectValue placeholder="Selecione a empresa" />
                  </SelectTrigger>
                  <SelectContent>
                    {companies.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="u-branch">Filial / Unidade</Label>
                <Select
                  value={userForm.branchId}
                  onValueChange={(val) => setUserForm({ ...userForm, branchId: val })}
                  disabled={userForm.role === 'superadmin'}
                >
                  <SelectTrigger id="u-branch">
                    <SelectValue placeholder="Matriz ou Filial" />
                  </SelectTrigger>
                  <SelectContent>
                    {branches
                      .filter((b) => b.companyId === userForm.companyId)
                      .map((b) => (
                        <SelectItem key={b.id} value={b.id}>
                          {b.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="u-dept">Departamento / Setor</Label>
                <Select
                  value={userForm.departmentId}
                  onValueChange={(val) => setUserForm({ ...userForm, departmentId: val })}
                >
                  <SelectTrigger id="u-dept">
                    <SelectValue placeholder="Selecione o setor" />
                  </SelectTrigger>
                  <SelectContent>
                    {departments
                      .filter((d) => d.companyId === userForm.companyId)
                      .map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="u-profile">Perfil de Acesso</Label>
                <Select
                  value={userForm.profileId}
                  onValueChange={(val) => {
                    const prof = profiles.find((p) => p.id === val)
                    setUserForm({
                      ...userForm,
                      profileId: val,
                      role: prof?.role || 'attendant',
                    })
                  }}
                >
                  <SelectTrigger id="u-profile">
                    <SelectValue placeholder="Selecione o perfil" />
                  </SelectTrigger>
                  <SelectContent>
                    {profiles.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setIsUserModalOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit">Salvar Usuário</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Novo Departamento */}
      <Dialog open={isDeptModalOpen} onOpenChange={setIsDeptModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Novo Departamento</DialogTitle>
            <DialogDescription>
              Crie um novo setor de atendimento ou departamento operacional para sua empresa.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveDepartment} className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <Label htmlFor="dept-name">Nome do Departamento *</Label>
              <Input
                id="dept-name"
                placeholder="Ex: Suporte Nível 2 / Pós-Venda"
                value={deptForm.name}
                onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dept-desc">Descrição / Atribuição</Label>
              <Input
                id="dept-desc"
                placeholder="Ex: Atendimento especializado a pedidos de suplementos"
                value={deptForm.description}
                onChange={(e) => setDeptForm({ ...deptForm, description: e.target.value })}
              />
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setIsDeptModalOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit">Criar Departamento</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Matriz de Permissões */}
      <Dialog open={isProfileModalOpen} onOpenChange={setIsProfileModalOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" />
              Matriz de Permissões: {selectedProfile?.name}
            </DialogTitle>
            <DialogDescription>
              Configure granularmente o que usuários com este perfil podem visualizar, criar,
              editar, excluir e administrar.
            </DialogDescription>
          </DialogHeader>

          {selectedProfile && (
            <div className="space-y-4 pt-2">
              <div className="overflow-x-auto border rounded-lg">
                <table className="w-full text-xs text-left">
                  <caption className="sr-only">Matriz de Permissões do Perfil</caption>
                  <thead className="bg-muted/40 text-[11px] uppercase tracking-wider text-muted-foreground border-b">
                    <tr>
                      <th scope="col" className="p-2.5">
                        Módulo
                      </th>
                      <th scope="col" className="p-2.5 text-center">
                        Visualizar
                      </th>
                      <th scope="col" className="p-2.5 text-center">
                        Criar
                      </th>
                      <th scope="col" className="p-2.5 text-center">
                        Editar
                      </th>
                      <th scope="col" className="p-2.5 text-center">
                        Excluir
                      </th>
                      <th scope="col" className="p-2.5 text-center">
                        Administrar
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {MODULE_DEFINITIONS.map((mod) => {
                      const perm = selectedProfile.permissions.find(
                        (p) => p.module === mod.key,
                      ) || {
                        module: mod.key,
                        canView: false,
                        canCreate: false,
                        canEdit: false,
                        canDelete: false,
                        canAdmin: false,
                      }

                      return (
                        <tr key={mod.key} className="hover:bg-muted/20">
                          <td className="p-2.5 font-medium text-foreground">
                            <div>{mod.name}</div>
                            <span className="text-[10px] text-muted-foreground">
                              {mod.category}
                            </span>
                          </td>
                          <td className="p-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={perm.canView}
                              onChange={() => handleTogglePermission(mod.key, 'canView')}
                              className="rounded border-border"
                              aria-label={`Permitir visualização em ${mod.name}`}
                            />
                          </td>
                          <td className="p-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={perm.canCreate}
                              onChange={() => handleTogglePermission(mod.key, 'canCreate')}
                              className="rounded border-border"
                              aria-label={`Permitir criação em ${mod.name}`}
                            />
                          </td>
                          <td className="p-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={perm.canEdit}
                              onChange={() => handleTogglePermission(mod.key, 'canEdit')}
                              className="rounded border-border"
                              aria-label={`Permitir edição em ${mod.name}`}
                            />
                          </td>
                          <td className="p-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={perm.canDelete}
                              onChange={() => handleTogglePermission(mod.key, 'canDelete')}
                              className="rounded border-border"
                              aria-label={`Permitir exclusão em ${mod.name}`}
                            />
                          </td>
                          <td className="p-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={perm.canAdmin}
                              onChange={() => handleTogglePermission(mod.key, 'canAdmin')}
                              className="rounded border-border"
                              aria-label={`Permitir administração em ${mod.name}`}
                            />
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              <DialogFooter className="pt-2">
                <Button variant="outline" onClick={() => setIsProfileModalOpen(false)}>
                  Cancelar
                </Button>
                <Button onClick={handleSaveProfilePermissions}>Salvar Permissões</Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
