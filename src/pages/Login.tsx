import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ShieldCheck,
  Building2,
  Lock,
  Mail,
  Eye,
  EyeOff,
  Sparkles,
  ArrowRight,
  Info,
} from 'lucide-react'
import { useApp } from '@/context/AppContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import { ThemeToggle } from '@/components/ThemeToggle'

export default function Login() {
  const { login, users, companies } = useApp()
  const navigate = useNavigate()

  const [email, setEmail] = useState('admin@mestreafiliado.com')
  const [password, setPassword] = useState('demo')
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)

    const res = login(email, password)
    setIsSubmitting(false)

    if (res.success) {
      toast.success('Login realizado com sucesso! Bem-vindo ao Mestre Afiliado.')
      navigate('/dashboard')
    } else {
      toast.error(res.message || 'Erro ao realizar login.')
    }
  }

  const handleQuickLogin = (demoEmail: string) => {
    setEmail(demoEmail)
    setPassword('demo')
    const res = login(demoEmail, 'demo')
    if (res.success) {
      toast.success(`Acesso rápido autenticado como: ${demoEmail}`)
      navigate('/dashboard')
    } else {
      toast.error(res.message)
    }
  }

  return (
    <div className="min-h-dvh flex flex-col justify-between bg-muted/20 relative">
      {/* Top right theme switch */}
      <div className="absolute top-4 right-4 z-10">
        <ThemeToggle />
      </div>

      <div className="flex-1 flex items-center justify-center p-4 sm:p-6 lg:p-8">
        <div className="w-full max-w-5xl grid lg:grid-cols-2 gap-8 items-center">
          {/* Left Hero side */}
          <div className="space-y-6 text-left hidden lg:block">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-3.5 py-1.5 text-xs font-medium text-primary">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Plataforma SaaS Multiempresa v1.0</span>
            </div>

            <div className="space-y-2">
              <h1 className="text-3xl lg:text-4xl font-extrabold tracking-tight text-foreground">
                Mestre Afiliado
              </h1>
              <p className="text-muted-foreground text-sm lg:text-base leading-relaxed">
                Gestão centralizada de vendas, CRM com IA, canais oficiais de atendimento,
                automações e marketing para redes e distribuidoras.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="p-3.5 rounded-lg border border-border bg-card shadow-2xs">
                <p className="text-xs font-medium text-muted-foreground">Isolamento Completo</p>
                <p className="text-sm font-semibold mt-1">Multiempresa & Filiais</p>
              </div>
              <div className="p-3.5 rounded-lg border border-border bg-card shadow-2xs">
                <p className="text-xs font-medium text-muted-foreground">Base Inicial Pronta</p>
                <p className="text-sm font-semibold mt-1">Crystal Life Cadastrada</p>
              </div>
              <div className="p-3.5 rounded-lg border border-border bg-card shadow-2xs">
                <p className="text-xs font-medium text-muted-foreground">Controle Granular</p>
                <p className="text-sm font-semibold mt-1">Perfis por Setor / Ação</p>
              </div>
              <div className="p-3.5 rounded-lg border border-border bg-card shadow-2xs">
                <p className="text-xs font-medium text-muted-foreground">Monetização</p>
                <p className="text-sm font-semibold mt-1">Planos & Módulos Ativos</p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-muted-foreground pt-2">
              <Info className="h-4 w-4 text-primary shrink-0" />
              <span>Ambiente autônomo com persistência local no navegador (localStorage).</span>
            </div>
          </div>

          {/* Right Login card */}
          <div className="w-full max-w-md mx-auto">
            <Card className="border-border shadow-lg">
              <CardHeader className="space-y-1 text-center">
                <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground font-bold text-xl shadow-xs">
                  M
                </div>
                <CardTitle className="text-xl font-bold">Acessar plataforma</CardTitle>
                <CardDescription>
                  Informe suas credenciais para entrar na sua empresa
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                  <div className="space-y-2">
                    <Label htmlFor="login-email">E-mail de acesso</Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="login-email"
                        type="email"
                        placeholder="seu.email@empresa.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        autoComplete="username"
                        className="pl-9"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="login-password">Senha</Label>
                      <span className="text-[11px] text-muted-foreground">Senha demo: demo</span>
                    </div>
                    <div className="relative">
                      <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        placeholder="••••••••"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        autoComplete="current-password"
                        className="pl-9 pr-9"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-0 top-0 h-9 w-9 text-muted-foreground hover:text-foreground"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? 'Ocultar senha' : 'Exibir senha'}
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  </div>

                  <Button type="submit" className="w-full" disabled={isSubmitting}>
                    {isSubmitting ? 'Verificando...' : 'Entrar na Plataforma'}
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </form>

                {/* Quick login options for ease of testing */}
                <div className="pt-4 border-t border-border">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                      Acesso Rápido de Teste (Demo)
                    </span>
                    <Badge variant="outline" className="text-[10px]">
                      1 clique
                    </Badge>
                  </div>

                  <p className="text-[11px] text-muted-foreground mb-3">
                    Selecione um perfil de exemplo para testar permissões e isolamento:
                  </p>

                  <div className="space-y-1.5">
                    {users.map((u) => {
                      const userCompany = companies.find((c) => c.id === u.companyId)
                      const isSuper = u.role === 'superadmin'

                      return (
                        <button
                          key={u.id}
                          type="button"
                          aria-label={`Entrar como ${u.name} (${u.email})`}
                          onClick={() => handleQuickLogin(u.email)}
                          className="w-full flex items-center justify-between p-2 rounded-md border border-border/70 hover:border-primary/50 hover:bg-muted/40 transition-all text-left text-xs group"
                        >
                          <div className="flex flex-col truncate pr-2">
                            <span className="font-medium text-foreground group-hover:text-primary transition-colors">
                              {u.name}
                            </span>
                            <span className="text-[10px] text-muted-foreground truncate">
                              {u.email}
                            </span>
                          </div>
                          <div className="shrink-0 flex flex-col items-end gap-0.5">
                            <Badge
                              variant={isSuper ? 'default' : 'secondary'}
                              className="text-[9px] px-1.5 py-0 h-4"
                            >
                              {isSuper ? 'Superadmin' : userCompany?.name || 'Empresa'}
                            </Badge>
                            <span className="text-[9px] text-muted-foreground capitalize">
                              {u.role.replace('_', ' ')}
                            </span>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="p-4 text-center text-xs text-muted-foreground border-t border-border bg-background">
        Mestre Afiliado &copy; {new Date().getFullYear()} — Plataforma SaaS Multiempresa. Todos os
        direitos reservados.
      </footer>
    </div>
  )
}
