import React, { useState } from 'react'
import {
  Network,
  MessageSquare,
  Bot,
  Mail,
  Calendar,
  HardDrive,
  BarChart,
  Workflow,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  ShieldAlert,
  Clock,
  KeyRound,
  Unplug,
  RefreshCw,
  Search,
  Info,
} from 'lucide-react'
import { useApp } from '@/context/AppContext'
import { IntegrationItem } from '@/types'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'

// Rotas de configuração por módulo: os módulos ainda não construídos abrem
// o modal honesto "este módulo ainda não tem configuração".
const MODULE_CONFIG_ROUTES: Record<string, string> = {
  whatsapp_cloud: '/atendimento',
  hest: '/atendimento',
  openai: '/ia',
  n8n: '/automacoes',
  instagram: '/redes-sociais',
  facebook: '/redes-sociais',
  gmail: '/integracoes',
  google_calendar: '/integracoes',
  google_drive: '/integracoes',
  meta_ads: '/trafego-pago',
  google_ads: '/trafego-pago',
}

export default function Integrations() {
  const { integrations, companies, currentUser, updateIntegrationCredentials } = useApp()
  const navigate = useNavigate()

  const activeCompany =
    companies.find((c) => c.id === currentUser?.companyId) || companies[0] || null

  const [searchFilter, setSearchFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')

  // Details / Config modal state
  const [selectedInteg, setSelectedInteg] = useState<IntegrationItem | null>(null)
  const [isModalOpen, setIsModalOpen] = useState(false)

  const filteredIntegrations = integrations.filter((item) => {
    const matchesSearch =
      item.name.toLowerCase().includes(searchFilter.toLowerCase()) ||
      item.description.toLowerCase().includes(searchFilter.toLowerCase())
    const matchesCategory = categoryFilter === 'all' || item.category === categoryFilter
    return matchesSearch && matchesCategory
  })

  const handleOpenConfig = (item: IntegrationItem) => {
    // Cada módulo abre a SUA configuração; os que ainda não têm tela própria
    // recebem o modal honesto "este módulo ainda não tem configuração".
    const route = MODULE_CONFIG_ROUTES[item.provider]
    if (route && route !== '/integracoes') {
      navigate(route)
      return
    }
    setSelectedInteg(item)
    setIsModalOpen(true)
  }

  const handleTestConnection = (item: IntegrationItem) => {
    // Strictly follow rule: do NOT fake working connection; state clearly that credentials are not configured
    toast.error(
      `Conexão não estabelecida com ${item.name}: Nenhuma credencial oficial informada e módulo em desenvolvimento.`,
      { duration: 4000 },
    )
  }

  const handleDisconnect = (item: IntegrationItem) => {
    // Limpa as credenciais do registro e reflete o novo estado no card.
    updateIntegrationCredentials(item.id, {}).catch(() =>
      toast.error(`Não foi possível desconectar o canal ${item.name}.`),
    )
    toast.info(`Canal ${item.name} desconectado.`)
    setIsModalOpen(false)
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Network className="h-6 w-6 text-primary" />
            Central Única de Integrações
          </h1>
          <p className="text-sm text-muted-foreground">
            Conexões oficiais de mensageria, IA, automações em nuvem e plataformas de anúncios para
            a empresa <span className="font-semibold text-foreground">{activeCompany?.name}</span>.
          </p>
        </div>
      </div>

      {/* Compliance / Status Alert Banner */}
      <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/5 text-amber-900 dark:text-amber-200 flex items-start gap-3 text-xs leading-relaxed">
        <ShieldAlert className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold">Transparência de Conectores Externos</p>
          <p className="text-muted-foreground mt-0.5">
            Conforme a diretriz de conformidade da plataforma Mestre Afiliado, nenhuma integração é
            simulada como funcional nesta etapa inicial. Todos os canais estão listados com o status
            real de <strong>"Não configurado"</strong> ou <strong>"Em desenvolvimento"</strong>{' '}
            aguardando as chaves de API e webhooks oficiais de produção.
          </p>
        </div>
      </div>

      {/* Search and Category Filters */}
      <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar integração ou conector..."
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            className="pl-8 text-xs h-9"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
          {[
            { id: 'all', label: 'Todas' },
            { id: 'mensageria', label: 'Mensageria & Redes' },
            { id: 'ia_automacao', label: 'IA & Automação' },
            { id: 'produtividade', label: 'Google & E-mail' },
            { id: 'anuncios', label: 'Tráfego Pago' },
          ].map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                categoryFilter === cat.id
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Integrations Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {filteredIntegrations.map((integ) => {
          return (
            <Card
              key={integ.id}
              className="flex flex-col justify-between border-border hover:border-border/80 transition-all"
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <CardTitle className="text-sm font-semibold">{integ.name}</CardTitle>
                    <Badge variant="outline" className="text-[10px] capitalize">
                      {integ.category.replace('_', ' & ')}
                    </Badge>
                  </div>

                  <Badge
                    variant="outline"
                    className="text-[10px] shrink-0 border-amber-500/40 text-amber-600 dark:text-amber-400 bg-amber-500/10"
                  >
                    {integ.status === 'in_development' ? 'Em Desenvolvimento' : 'Não Configurado'}
                  </Badge>
                </div>

                <CardDescription className="text-xs pt-1.5 line-clamp-2 min-h-[36px]">
                  {integ.description}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-3.5 text-xs pt-0">
                <div className="space-y-1.5 border-t border-border/60 pt-2.5 text-[11px]">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Credenciais:</span>
                    <span className="font-medium text-amber-600 dark:text-amber-400">
                      {integ.credentialsConfigured ? 'Configurado' : 'Vazio / Não configurado'}
                    </span>
                  </div>

                  <div className="flex justify-between text-muted-foreground">
                    <span>Última sincronização:</span>
                    <span>{integ.lastSyncAt || 'Nunca conectou'}</span>
                  </div>

                  {integ.notes && (
                    <p className="text-[10px] text-muted-foreground italic line-clamp-1">
                      Obs: {integ.notes}
                    </p>
                  )}
                </div>

                {/* Actions */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-xs h-8"
                    onClick={() => handleTestConnection(integ)}
                  >
                    <RefreshCw className="mr-1.5 h-3 w-3" />
                    Testar Conexão
                  </Button>

                  <Button
                    variant="default"
                    size="sm"
                    className="text-xs h-8"
                    onClick={() => handleOpenConfig(integ)}
                  >
                    <KeyRound className="mr-1.5 h-3 w-3" />
                    Configurar
                  </Button>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Modal Detalhes e Configuração de Conector */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Network className="h-5 w-5 text-primary" />
              {selectedInteg?.name}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Configurações de chaves de API, webhook e parâmetros de autenticação oficial.
            </DialogDescription>
          </DialogHeader>

          {selectedInteg && (
            <div className="space-y-4 text-xs pt-1">
              <div className="p-3 rounded-lg bg-muted/40 border space-y-1.5">
                <div className="flex justify-between font-medium">
                  <span>Situação do Conector:</span>
                  <Badge
                    variant="outline"
                    className="text-[10px] border-amber-500/40 text-amber-600 dark:text-amber-400"
                  >
                    {selectedInteg.status === 'in_development'
                      ? 'Em Desenvolvimento'
                      : 'Não Configurado'}
                  </Badge>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>Resumo de Credenciais:</span>
                  <span className="text-foreground">
                    {selectedInteg.credentialsSummary || 'Inexistente'}
                  </span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>Última tentativa:</span>
                  <span>Nunca conectado</span>
                </div>
              </div>

              <div className="p-3 rounded-lg border border-border bg-card text-[11px] text-muted-foreground space-y-1.5">
                <p className="font-semibold text-foreground flex items-center gap-1.5">
                  <Info className="h-3.5 w-3.5 text-primary" />
                  Módulo sem configuração própria
                </p>
                <p>
                  Este módulo ainda não tem configuração: quando a tela do módulo for construída, o
                  botão "Configurar" abrirá a configuração específica dele (chaves de API, webhook,
                  parâmetros de autenticação) em vez deste aviso.
                </p>
              </div>

              <DialogFooter className="flex flex-col sm:flex-row gap-2 pt-2">
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  className="w-full sm:w-auto"
                  onClick={() => handleDisconnect(selectedInteg)}
                >
                  <Unplug className="mr-1.5 h-3.5 w-3.5" />
                  Desconectar
                </Button>
>>>>>>>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleTestConnection(selectedInteg)}
                >
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                  Testar Conexão
                </Button>
                <Button type="button" size="sm" onClick={() => setIsModalOpen(false)}>
                  Fechar
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
