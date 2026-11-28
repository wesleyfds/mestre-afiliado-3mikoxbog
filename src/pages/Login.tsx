import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Lock,
  Mail,
  Eye,
  EyeOff,
  Sparkles,
  ArrowRight,
  Info,
  KeyRound,
  ArrowLeft,
} from 'lucide-react'
import { useApp } from '@/context/AppContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { toast } from 'sonner'
import { ThemeToggle } from '@/components/ThemeToggle'

type Mode = 'login' | 'forgot' | 'reset'

export default function Login() {
  const { login, requestPasswordReset, validateResetToken, resetPassword } = useApp()
  const navigate = useNavigate()

  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  // fluxo de redefinição
  const [resetToken, setResetToken] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      await login(email, password)
      toast.success('Login realizado com sucesso! Bem-vindo ao Mestre Afiliado.')
      navigate('/dashboard')
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'E-mail ou senha inválidos. Verifique e tente novamente.'
      toast.error(msg)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      const res = await requestPasswordReset(email)
      if (res.emailSent) {
        toast.success('Enviamos um token de redefinição para o seu e-mail.')
      } else if (res.error) {
        toast.warning(
          'Solicitação registrada, mas o envio de e-mail falhou no servidor. Contate o suporte.',
        )
      } else {
        // resposta neutra: não revela se o e-mail existe
        toast.info('Se este e-mail estiver cadastrado, você receberá um token em instantes.')
      }
      setMode('reset')
    } catch {
      toast.error('Não foi possível solicitar a redefinição agora. Tente novamente.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newPassword.length < 8) {
      toast.error('A nova senha deve ter no mínimo 8 caracteres.')
      return
    }
    if (newPassword !== confirmPassword) {
      toast.error('As senhas não coincidem.')
      return
    }
    setIsSubmitting(true)
    try {
      await validateResetToken(email, resetToken)
    } catch {
      toast.error('Token inválido ou expirado. Solicite um novo.')
      setIsSubmitting(false)
      return
    }
    try {
      await resetPassword(email, resetToken, newPassword)
      toast.success('Senha redefinida com sucesso! Faça login com a nova senha.')
      setMode('login')
      setPassword('')
      setResetToken('')
      setNewPassword('')
      setConfirmPassword('')
    } catch {
      toast.error('Token inválido ou expirado. Solicite um novo.')
    } finally {
      setIsSubmitting(false)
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
                <p className="text-xs font-medium text-muted-foreground">Persistência Real</p>
                <p className="text-sm font-semibold mt-1">Banco de dados no servidor</p>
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
              <span>
                Dados sincronizados entre dispositivos via servidor seguro, com auditoria de
                operações.
              </span>
            </div>
          </div>

          {/* Right Login card */}
          <div className="w-full max-w-md mx-auto">
            <Card className="border-border shadow-lg">
              <CardHeader className="space-y-1 text-center">
                <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground font-bold text-xl shadow-xs">
                  M
                </div>
                {mode === 'login' && (
                  <>
                    <CardTitle className="text-xl font-bold">Acessar plataforma</CardTitle>
                    <CardDescription>
                      Informe suas credenciais para entrar na sua empresa
                    </CardDescription>
                  </>
                )}
                {mode === 'forgot' && (
                  <>
                    <CardTitle className="text-xl font-bold">Recuperar senha</CardTitle>
                    <CardDescription>
                      Informe seu e-mail cadastrado para receber um token de redefinição
                    </CardDescription>
                  </>
                )}
                {mode === 'reset' && (
                  <>
                    <CardTitle className="text-xl font-bold">Redefinir senha</CardTitle>
                    <CardDescription>
                      Digite o token recebido por e-mail e a nova senha
                    </CardDescription>
                  </>
                )}
              </CardHeader>

              <CardContent className="space-y-4">
                {mode === 'login' && (
                  <form onSubmit={handleLogin} className="space-y-4" noValidate>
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
                        <button
                          type="button"
                          className="text-[11px] text-primary hover:underline"
                          onClick={() => setMode('forgot')}
                        >
                          Esqueci minha senha
                        </button>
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
                )}

                {mode === 'forgot' && (
                  <form onSubmit={handleForgot} className="space-y-4" noValidate>
                    <div className="space-y-2">
                      <Label htmlFor="forgot-email">E-mail cadastrado</Label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                        <Input
                          id="forgot-email"
                          type="email"
                          placeholder="seu.email@empresa.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          required
                          autoComplete="email"
                          className="pl-9"
                        />
                      </div>
                    </div>

                    <Button type="submit" className="w-full" disabled={isSubmitting}>
                      {isSubmitting ? 'Enviando...' : 'Enviar token por e-mail'}
                      <KeyRound className="ml-2 h-4 w-4" />
                    </Button>

                    <Button
                      type="button"
                      variant="ghost"
                      className="w-full"
                      onClick={() => setMode('login')}
                    >
                      <ArrowLeft className="mr-2 h-4 w-4" />
                      Voltar para o login
                    </Button>
                  </form>
                )}

                {mode === 'reset' && (
                  <form onSubmit={handleReset} className="space-y-4" noValidate>
                    <div className="space-y-2">
                      <Label htmlFor="reset-token">Token recebido por e-mail</Label>
                      <Input
                        id="reset-token"
                        type="text"
                        inputMode="numeric"
                        placeholder="Cole aqui o token"
                        value={resetToken}
                        onChange={(e) => setResetToken(e.target.value)}
                        required
                        autoComplete="one-time-code"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="reset-password">Nova senha</Label>
                      <Input
                        id="reset-password"
                        type={showPassword ? 'text' : 'password'}
                        placeholder="Mínimo de 8 caracteres"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        required
                        minLength={8}
                        autoComplete="new-password"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="reset-confirm">Confirmar nova senha</Label>
                      <Input
                        id="reset-confirm"
                        type={showPassword ? 'text' : 'password'}
                        placeholder="Repita a nova senha"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                        minLength={8}
                        autoComplete="new-password"
                      />
                    </div>

                    <Button type="submit" className="w-full" disabled={isSubmitting}>
                      {isSubmitting ? 'Redefinindo...' : 'Redefinir senha'}
                    </Button>

                    <Button
                      type="button"
                      variant="ghost"
                      className="w-full"
                      onClick={() => setMode('login')}
                    >
                      <ArrowLeft className="mr-2 h-4 w-4" />
                      Voltar para o login
                    </Button>
                  </form>
                )}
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
