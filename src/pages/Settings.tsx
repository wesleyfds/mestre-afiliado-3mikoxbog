import React, { useState, useEffect } from 'react'
import {
  Sliders,
  Palette,
  Building,
  Clock,
  Coins,
  Check,
  Save,
  RotateCcw,
  Sparkles,
  Info,
  Layers,
  Image as ImageIcon,
} from 'lucide-react'
import { useApp } from '@/context/AppContext'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { toast } from 'sonner'
import { formatCNPJ, formatPhoneBR } from '@/lib/formatters'

// Pre-curated elegant palette presets
const PRESET_COLORS = [
  { name: 'Azul Crystal', primary: '#0284c7', accent: '#0ea5e9' },
  { name: 'Esmeralda Saúde', primary: '#10b981', accent: '#059669' },
  { name: 'Índigo Corporativo', primary: '#6366f1', accent: '#4f46e5' },
  { name: 'Violeta IA', primary: '#8b5cf6', accent: '#7c3aed' },
  { name: 'Laranja Vital', primary: '#f97316', accent: '#ea580c' },
  { name: 'Grafite Moderno', primary: '#475569', accent: '#334155' },
]

export default function Settings() {
  const { companies, currentUser, updateCompany } = useApp()

  const activeCompany =
    companies.find((c) => c.id === currentUser?.companyId) || companies[0] || null

  // Form states initialized with activeCompany
  const [formData, setFormData] = useState({
    name: activeCompany?.name || '',
    legalName: activeCompany?.legalName || '',
    cnpj: activeCompany?.cnpj || '',
    email: activeCompany?.email || '',
    phone: activeCompany?.phone || '',
    slogan: activeCompany?.branding?.slogan || '',
    logoUrl: activeCompany?.branding?.logoUrl || '',
    primaryColor: activeCompany?.branding?.primaryColor || '#0284c7',
    accentColor: activeCompany?.branding?.accentColor || '#0ea5e9',
    timezone: activeCompany?.timezone || 'America/Sao_Paulo',
    currency: activeCompany?.currency || 'BRL',
    dateFormat: activeCompany?.dateFormat || 'DD/MM/YYYY',
  })

  // Sync state if activeCompany changes
  useEffect(() => {
    if (activeCompany) {
      setFormData({
        name: activeCompany.name,
        legalName: activeCompany.legalName || '',
        cnpj: activeCompany.cnpj || '',
        email: activeCompany.email,
        phone: activeCompany.phone || '',
        slogan: activeCompany.branding?.slogan || '',
        logoUrl: activeCompany.branding?.logoUrl || '',
        primaryColor: activeCompany.branding?.primaryColor || '#0284c7',
        accentColor: activeCompany.branding?.accentColor || '#0ea5e9',
        timezone: activeCompany.timezone || 'America/Sao_Paulo',
        currency: activeCompany.currency || 'BRL',
        dateFormat: activeCompany.dateFormat || 'DD/MM/YYYY',
      })
    }
  }, [activeCompany])

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeCompany) return

    updateCompany(activeCompany.id, {
      name: formData.name,
      legalName: formData.legalName,
      cnpj: formData.cnpj,
      email: formData.email,
      phone: formData.phone,
      timezone: formData.timezone,
      currency: formData.currency,
      dateFormat: formData.dateFormat,
      branding: {
        ...activeCompany.branding,
        primaryColor: formData.primaryColor,
        accentColor: formData.accentColor,
        slogan: formData.slogan,
        logoUrl: formData.logoUrl,
      },
    })

    toast.success('Configurações e identidade visual salvas! Interface atualizada.')
  }

  const handleApplyPreset = (primary: string, accent: string) => {
    setFormData((prev) => ({
      ...prev,
      primaryColor: primary,
      accentColor: accent,
    }))
    // Live feedback in style tag
    document.documentElement.style.setProperty('--company-primary', primary)
    toast.success('Paleta de cores aplicada para pré-visualização!')
  }

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
          <Sliders className="h-6 w-6 text-primary" />
          Central de Configurações da Empresa
        </h1>
        <p className="text-sm text-muted-foreground">
          Personalize a identidade visual (logotipo e cores refletidas em toda a interface), dados
          cadastrais e formatos brasileiros da sua empresa.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Visual Identity Section */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Palette className="h-5 w-5 text-primary" />
              <div>
                <CardTitle className="text-base">Identidade Visual & Branding</CardTitle>
                <CardDescription className="text-xs">
                  A cor primária selecionada aqui é refletida no menu lateral, detalhes da interface
                  e cabeçalho.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-5 text-xs">
            {/* Live Preview Box */}
            <div className="p-4 rounded-xl border border-border bg-card shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                {formData.logoUrl ? (
                  <img
                    src={formData.logoUrl}
                    alt=""
                    width={48}
                    height={48}
                    className="h-12 w-12 rounded-lg object-contain p-1 border border-border bg-white shadow-2xs"
                  />
                ) : (
                  <div
                    className="h-12 w-12 rounded-lg flex items-center justify-center font-bold text-white text-lg shadow-2xs"
                    style={{ backgroundColor: formData.primaryColor }}
                  >
                    {formData.name[0] || 'C'}
                  </div>
                )}
                <div>
                  <span className="font-bold text-sm text-foreground block">
                    {formData.name || 'Nome da Empresa'}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {formData.slogan || 'Slogan ou subtítulo da sua marca'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  className="text-xs h-8 text-white font-medium"
                  style={{ backgroundColor: formData.primaryColor }}
                >
                  Botão com Cor da Marca
                </Button>
                <Badge
                  variant="outline"
                  className="text-xs font-semibold"
                  style={{ borderColor: formData.primaryColor, color: formData.primaryColor }}
                >
                  Destaque Ativo
                </Badge>
              </div>
            </div>

            {/* Logo URL Input */}
            <div className="space-y-1.5">
              <Label htmlFor="cfg-logo">URL do Logotipo (PNG / SVG / JPG)</Label>
              <div className="flex gap-2">
                <Input
                  id="cfg-logo"
                  placeholder="https://exemplo.com/logo.png"
                  value={formData.logoUrl}
                  onChange={(e) => setFormData({ ...formData, logoUrl: e.target.value })}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setFormData({
                      ...formData,
                      logoUrl: 'https://img.usecurling.com/i?q=capsule&color=azure',
                    })
                  }
                >
                  Logo Exemplo Crystal
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Dica: logos com fundo transparente (PNG ou SVG) adaptam-se melhor aos modos claro e
                escuro.
              </p>
            </div>

            {/* Slogan */}
            <div className="space-y-1.5">
              <Label htmlFor="cfg-slogan">Slogan da Empresa</Label>
              <Input
                id="cfg-slogan"
                placeholder="Ex: Distribuidora Premium de Suplementos e Vitaminas"
                value={formData.slogan}
                onChange={(e) => setFormData({ ...formData, slogan: e.target.value })}
              />
            </div>

            {/* Color Picker & Presets */}
            <div className="space-y-3 pt-2 border-t">
              <Label className="block">Paleta de Cores da Marca:</Label>

              <div className="flex flex-wrap gap-2">
                {PRESET_COLORS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => handleApplyPreset(preset.primary, preset.accent)}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-border/80 hover:bg-muted/40 text-xs transition-colors"
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full shrink-0"
                      style={{ backgroundColor: preset.primary }}
                    />
                    <span>{preset.name}</span>
                    {formData.primaryColor === preset.primary && (
                      <Check className="h-3 w-3 text-primary ml-1" />
                    )}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cfg-primary-color">Cor Primária (Hexadecimal)</Label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      id="cfg-primary-color"
                      value={formData.primaryColor}
                      onChange={(e) => {
                        setFormData({ ...formData, primaryColor: e.target.value })
                        document.documentElement.style.setProperty(
                          '--company-primary',
                          e.target.value,
                        )
                      }}
                      className="h-9 w-12 rounded cursor-pointer border border-border p-1"
                    />
                    <Input
                      value={formData.primaryColor}
                      onChange={(e) => {
                        setFormData({ ...formData, primaryColor: e.target.value })
                        document.documentElement.style.setProperty(
                          '--company-primary',
                          e.target.value,
                        )
                      }}
                      className="font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cfg-accent-color">Cor de Destaque Secundária</Label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      id="cfg-accent-color"
                      value={formData.accentColor}
                      onChange={(e) => setFormData({ ...formData, accentColor: e.target.value })}
                      className="h-9 w-12 rounded cursor-pointer border border-border p-1"
                    />
                    <Input
                      value={formData.accentColor}
                      onChange={(e) => setFormData({ ...formData, accentColor: e.target.value })}
                      className="font-mono"
                    />
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Company Registration Data */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Building className="h-5 w-5 text-primary" />
              <div>
                <CardTitle className="text-base">Dados Cadastrais da Empresa</CardTitle>
                <CardDescription className="text-xs">
                  Informações fiscais e de contato da organização.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="cfg-name">Nome Fantasia *</Label>
                <Input
                  id="cfg-name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cfg-legal">Razão Social</Label>
                <Input
                  id="cfg-legal"
                  value={formData.legalName}
                  onChange={(e) => setFormData({ ...formData, legalName: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="cfg-cnpj">CNPJ</Label>
                <Input
                  id="cfg-cnpj"
                  value={formData.cnpj}
                  onChange={(e) => setFormData({ ...formData, cnpj: formatCNPJ(e.target.value) })}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cfg-phone">Telefone Principal</Label>
                <Input
                  id="cfg-phone"
                  value={formData.phone}
                  onChange={(e) =>
                    setFormData({ ...formData, phone: formatPhoneBR(e.target.value) })
                  }
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cfg-email">E-mail Comercial de Contato</Label>
              <Input
                id="cfg-email"
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                required
              />
            </div>
          </CardContent>
        </Card>

        {/* Regional & Brazilian Standards Formats */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-primary" />
              <div>
                <CardTitle className="text-base">Formatos e Localização (Brasil)</CardTitle>
                <CardDescription className="text-xs">
                  Padronização de fuso horário, moeda e formato de datas.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="grid sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="cfg-tz">Fuso Horário</Label>
                <Select
                  value={formData.timezone}
                  onValueChange={(val) => setFormData({ ...formData, timezone: val })}
                >
                  <SelectTrigger id="cfg-tz">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="America/Sao_Paulo">Brasília (GMT-3)</SelectItem>
                    <SelectItem value="America/Manaus">Manaus (GMT-4)</SelectItem>
                    <SelectItem value="America/Cuiaba">Cuiabá (GMT-4)</SelectItem>
                    <SelectItem value="America/Rio_Branco">Rio Branco (GMT-5)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cfg-curr">Moeda Padrão</Label>
                <Select
                  value={formData.currency}
                  onValueChange={(val) => setFormData({ ...formData, currency: val })}
                >
                  <SelectTrigger id="cfg-curr">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="BRL">Real Brasileiro (R$)</SelectItem>
                    <SelectItem value="USD">Dólar Americano ($)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cfg-date">Formato de Data</Label>
                <Select
                  value={formData.dateFormat}
                  onValueChange={(val) => setFormData({ ...formData, dateFormat: val })}
                >
                  <SelectTrigger id="cfg-date">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="DD/MM/YYYY">DD/MM/AAAA (Padrão BR)</SelectItem>
                    <SelectItem value="YYYY-MM-DD">AAAA-MM-DD (ISO)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-muted/40 border border-border text-[11px] text-muted-foreground flex items-center gap-2">
              <Info className="h-4 w-4 text-primary shrink-0" />
              <span>
                Todos os relatórios, pedidos de vendas e históricos de conversas utilizam o padrão
                monetário de Real (R$), fuso horário de Brasília e datas em DD/MM/AAAA.
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Submit */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <Button type="submit" size="default" className="px-6 font-semibold">
            <Save className="mr-2 h-4 w-4" />
            Salvar Todas as Configurações
          </Button>
        </div>
      </form>
    </div>
  )
}
