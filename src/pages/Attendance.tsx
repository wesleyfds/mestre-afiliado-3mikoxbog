import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  Link2,
  Loader2,
  MessageCircle,
  Phone,
  Save,
} from 'lucide-react'
import { useApp } from '@/context/AppContext'
import { useActiveCompany } from '@/hooks/useActiveCompany'
import { useApiError } from '@/hooks/useApiError'
import pb from '@/lib/pocketbase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import ConversationsSection from '@/pages/attendance/ConversationsSection'

const SUGGESTED_VERIFY_TOKEN = 'crystal-webhook-2026'
const META_PANEL_URL =
  'https://developers.facebook.com/docs/whatsapp/cloud-api/get-started' as const

interface WhatsAppCredentials {
  accessToken: string
  phoneNumberId: string
  wabaId: string
  verifyToken: string
}

interface SavedCredentials {
  configured: boolean
  credentials: {
    accessTokenMasked: string
    phoneNumberId: string
    wabaId: string
    verifyToken: string
  } | null
  error?: string
}

interface TestResult {
  ok: boolean
  displayPhoneNumber?: string
  verifiedName?: string
  error?: string
}

const emptyCredentials: WhatsAppCredentials = {
  accessToken: '',
  phoneNumberId: '1524813077381022',
  wabaId: '1447869230325638',
  verifyToken: SUGGESTED_VERIFY_TOKEN,
}

export const AttendancePage: React.FC = () => {
  const { currentUser } = useApp()
  const { activeCompany } = useActiveCompany()
  const toUserMessage = useApiError()

  // Empresa em exibição (seletor do superadmin) — não a empresa do usuário logado.
  const companyId = activeCompany?.id || ''

  const [creds, setCreds] = useState<WhatsAppCredentials>(emptyCredentials)
  const [saved, setSaved] = useState<SavedCredentials | null>(null)
  const [savingCreds, setSavingCreds] = useState(false)
  const [loadingSaved, setLoadingSaved] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<TestResult | null>(null)

  // Recarrega as credenciais salvas (mascaradas) ao trocar de empresa.
  useEffect(() => {
    if (!companyId) {
      setSaved(null)
      return
    }
    let alive = true
    setLoadingSaved(true)
    pb.send(`/backend/v1/companies/${companyId}/integrations/whatsapp_cloud/credentials`, {
      method: 'GET',
    })
      .then((res: unknown) => {
        if (alive) setSaved(res as SavedCredentials)
      })
      .catch(() => {
        if (alive) setSaved({ configured: false, credentials: null })
      })
      .finally(() => {
        if (alive) setLoadingSaved(false)
      })
    return () => {
      alive = false
    }
  }, [companyId])

  const handleSaveCredentials = async () => {
    if (!companyId) {
      toast.error('Selecione uma empresa antes de salvar as credenciais.')
      return
    }
    if (!creds.accessToken.trim()) {
      toast.error('Cole o token de acesso da Meta antes de salvar.')
      return
    }
    setSavingCreds(true)
    try {
      // Upsert no servidor: cria a integração WhatsApp Cloud API da empresa se
      // ainda não existir; atualiza se já existir (sem duplicar).
      await pb.send(`/backend/v1/companies/${companyId}/integrations/whatsapp_cloud/credentials`, {
        method: 'POST',
        body: {
          credentials: {
            accessToken: creds.accessToken.trim(),
            phoneNumberId: creds.phoneNumberId.trim(),
            wabaId: creds.wabaId.trim(),
            verifyToken: creds.verifyToken.trim(),
          },
        },
      })
      // Relecte o estado salvo (mascarado) no formulário.
      let refreshed: SavedCredentials = { configured: false, credentials: null }
      try {
        refreshed = (await pb.send(
          `/backend/v1/companies/${companyId}/integrations/whatsapp_cloud/credentials`,
          { method: 'GET' },
        )) as SavedCredentials
        setSaved(refreshed)
      } catch {
        setSaved({ configured: true, credentials: null })
      }
      toast.success('Credenciais salvas e criptografadas no servidor (AES-256).')
    } catch (e) {
      toast.error(toUserMessage(e))
    } finally {
      setSavingCreds(false)
    }
  }

  const handleTestConnection = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      // Envia o token digitado quando o usuário colou um novo; quando o campo
      // está vazio (token salvo, mascarado), o servidor usa as credenciais salvas.
      const res = (await pb.send('/backend/v1/whatsapp/test-connection', {
        method: 'POST',
        body: {
          companyId,
          credentials: {
            accessToken: creds.accessToken.trim(),
            phoneNumberId: creds.phoneNumberId.trim(),
          },
        },
      })) as TestResult & { ok: boolean }
      if (res.ok) {
        setTestResult({ ok: true, ...res })
        toast.success('Conectado à Meta com sucesso.')
      } else {
        setTestResult({ ok: false, error: res.error || 'A Meta recusou a requisição.' })
        toast.error(res.error || 'A Meta recusou a requisição.')
      }
    } catch (e) {
      const msg = toUserMessage(e)
      setTestResult({ ok: false, error: msg })
      toast.error(msg)
    } finally {
      setTesting(false)
    }
  }

  const webhookUrl = companyId
    ? `https://mestre-afiliado-5ff53.shrd01.internal.goskip.dev/backend/v1/whatsapp/webhook/${companyId}`
    : ''

  const copyWebhookUrl = async () => {
    if (!webhookUrl) return
    try {
      await navigator.clipboard.writeText(webhookUrl)
      toast.success('URL do webhook copiada.')
    } catch {
      toast.error('Não foi possível copiar. Copie manualmente: ' + webhookUrl)
    }
  }

  if (!currentUser) return null

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <MessageCircle className="h-6 w-6 text-primary" />
            Atendimento
          </h1>
          <p className="text-sm text-muted-foreground">
            Configuração do WhatsApp Cloud API da empresa e conversas recebidas pelo webhook.
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* credenciais */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-primary" />
              Credenciais WhatsApp Cloud API
            </CardTitle>
            <CardDescription className="text-xs">
              Salvas criptografadas no servidor (AES-256) e usadas pelo webhook para responder.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {saved?.configured && saved.credentials && (
              <div className="p-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs flex items-start gap-1.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="font-semibold">Credenciais salvas no servidor (AES-256)</p>
                  <p className="break-words">
                    Token: {saved.credentials.accessTokenMasked} · Phone Number ID:{' '}
                    {saved.credentials.phoneNumberId}
                  </p>
                  <p className="text-[11px] mt-0.5">
                    Cole um novo token acima e salve para substituir. Atualizado pela última vez
                    nesta empresa.
                  </p>
                </div>
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="wa-token">Token de acesso da Meta (System User)</Label>
              <Input
                id="wa-token"
                type="password"
                autoComplete="off"
                placeholder={
                  saved?.configured
                    ? 'Token salvo — cole um novo apenas para substituir'
                    : 'Cole o token gerado em developers.facebook.com → System Users'
                }
                value={creds.accessToken}
                onChange={(e) => setCreds((c) => ({ ...c, accessToken: e.target.value }))}
              />
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="wa-phone-id">Phone Number ID</Label>
                <Input
                  id="wa-phone-id"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder={saved?.credentials?.phoneNumberId || 'Ex.: 1524813077381022'}
                  value={
                    saved?.credentials?.phoneNumberId && !creds.phoneNumberId
                      ? ''
                      : creds.phoneNumberId
                  }
                  onChange={(e) => setCreds((c) => ({ ...c, phoneNumberId: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wa-waba-id">WABA ID</Label>
                <Input
                  id="wa-waba-id"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder={saved?.credentials?.wabaId || 'Ex.: 1447869230325638'}
                  value={saved?.credentials?.wabaId && !creds.wabaId ? '' : creds.wabaId}
                  onChange={(e) => setCreds((c) => ({ ...c, wabaId: e.target.value }))}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wa-verify-token">Verify token do webhook</Label>
              <Input
                id="wa-verify-token"
                autoComplete="off"
                placeholder={saved?.credentials?.verifyToken || SUGGESTED_VERIFY_TOKEN}
                value={
                  saved?.credentials?.verifyToken && !creds.verifyToken ? '' : creds.verifyToken
                }
                onChange={(e) => setCreds((c) => ({ ...c, verifyToken: e.target.value }))}
              />
              <p className="text-[11px] text-muted-foreground">
                Use exatamente o mesmo valor que será cadastrado no painel da Meta.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                onClick={handleSaveCredentials}
                disabled={savingCreds}
                className="text-xs h-9"
              >
                {savingCreds ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="mr-1.5 h-3.5 w-3.5" />
                )}
                Salvar credenciais
              </Button>
              <Button
                variant="outline"
                onClick={handleTestConnection}
                // Token digitado OU credenciais já salvas habilitam o teste.
                disabled={
                  testing ||
                  loadingSaved ||
                  (!creds.accessToken.trim() && !(saved?.configured && saved.credentials))
                }
                className="text-xs h-9"
              >
                {testing ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Phone className="mr-1.5 h-3.5 w-3.5" />
                )}
                Testar conexão
              </Button>
            </div>

            {testResult && (
              <div
                role="status"
                className={cn(
                  'p-3 rounded-lg border text-xs space-y-1',
                  testResult.ok
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300',
                )}
              >
                {testResult.ok ? (
                  <>
                    <p className="font-semibold flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4" /> Conectado
                    </p>
                    <p>
                      Número: {testResult.displayPhoneNumber || '—'}
                      {testResult.verifiedName ? ` · ${testResult.verifiedName}` : ''}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-semibold flex items-center gap-1.5">
                      <AlertTriangle className="h-4 w-4" /> Falha na conexão
                    </p>
                    <p className="break-words">{testResult.error}</p>
                  </>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* webhook */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Link2 className="h-4 w-4 text-primary" />
              Webhook da Meta
            </CardTitle>
            <CardDescription className="text-xs">
              Cadastre esta URL no painel da Meta para receber as mensagens aqui.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="wa-webhook-url">Callback URL</Label>
              <div className="flex gap-2">
                <Input
                  id="wa-webhook-url"
                  readOnly
                  value={webhookUrl}
                  className="text-[11px] font-mono"
                />
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Copiar URL do webhook"
                  onClick={copyWebhookUrl}
                  disabled={!webhookUrl}
                >
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <p className="font-semibold text-foreground flex items-center gap-1.5">
                <ExternalLink className="h-3.5 w-3.5 text-primary" />
                Como cadastrar no painel da Meta
              </p>
              <ol className="list-decimal list-inside space-y-1 text-muted-foreground">
                <li>
                  Acesse{' '}
                  <a
                    href={META_PANEL_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary underline underline-offset-2"
                  >
                    developers.facebook.com → WhatsApp → Configuration
                  </a>
                  .
                </li>
                <li>
                  Em <strong>Callback URL</strong>, cole a URL acima e, em{' '}
                  <strong>Verify token</strong>, cole o mesmo valor do campo verify token salvo
                  acima.
                </li>
                <li>
                  Clique em <strong>Verify and save</strong> — a Meta chama a URL com{' '}
                  <code>hub.challenge</code> e a verificação deve responder 200.
                </li>
                <li>
                  Em <strong>Webhook fields</strong>, assine o campo <strong>messages</strong> para
                  começar a receber as conversas.
                </li>
              </ol>
            </div>

            <div className="p-3 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-xs space-y-1">
              <p className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4" /> Aviso sobre o ambiente de teste
              </p>
              <p>
                O token de teste expira em ~24h e o número é de teste da Meta: respostas dadas pelo
                celular não chegam ao webhook — apenas mensagens enviadas ao número de destino
                cadastrado no painel da Meta.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* conversas */}
      {companyId && <ConversationsSection companyId={companyId} />}
    </div>
  )
}
