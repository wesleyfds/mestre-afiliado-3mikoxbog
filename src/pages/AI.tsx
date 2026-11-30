import { useEffect, useRef, useState } from 'react'
import { Bot, Loader2, Plus, Save, Send, Sparkles, User } from 'lucide-react'
import { useApp } from '@/context/AppContext'
import { useApiError } from '@/hooks/useApiError'
import pb from '@/lib/pocketbase/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { ScrollArea } from '@/components/ui/scroll-area'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

interface AgentPersona {
  agentName: string
  tone: string
  salesRules: string
  handoffRules: string
  knowledge: string
}

// Limites por campo — IGUAIS aos do backend (10.000 nos campos de texto da
// persona, validados lá também) e refletidos aqui com mensagem clara.
export const PERSONA_FIELD_LIMITS: Record<keyof Omit<AgentPersona, never>, number> = {
  agentName: 120,
  tone: 10000,
  salesRules: 10000,
  handoffRules: 10000,
  knowledge: 10000,
}

interface ChatMsg {
  role: 'user' | 'assistant'
  content: string
}

const emptyPersona: AgentPersona = {
  agentName: '',
  tone: '',
  salesRules: '',
  handoffRules: '',
  knowledge: '',
}

// Rascunho NÃO salvo: sobrevive a F5 e a um logout inesperado (expiração de
// sessão) — sobe de volta no editor quando o usuário relogar. Só texto da
// persona (nada de credencial/token), apagado quando salvado com sucesso.
const DRAFT_KEY = 'ma-ai-persona-draft'
const loadDraft = (): AgentPersona | null => {
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    return {
      agentName: String(parsed.agentName || ''),
      tone: String(parsed.tone || ''),
      salesRules: String(parsed.salesRules || ''),
      handoffRules: String(parsed.handoffRules || ''),
      knowledge: String(parsed.knowledge || ''),
    }
  } catch {
    return null
  }
}
const saveDraft = (p: AgentPersona | null) => {
  try {
    if (p) localStorage.setItem(DRAFT_KEY, JSON.stringify(p))
    else localStorage.removeItem(DRAFT_KEY)
  } catch {
    /* storage indisponível — segue sem rascunho */
  }
}
const personaEquals = (a: AgentPersona | null, b: AgentPersona | null): boolean =>
  !!a && !!b && PERSONA_FIELD_LIMITS_KEYS.every((k) => (a[k] || '') === (b[k] || ''))
const PERSONA_FIELD_LIMITS_KEYS = Object.keys(PERSONA_FIELD_LIMITS) as Array<keyof AgentPersona>

export const AIPage: React.FC = () => {
  const { currentUser } = useApp()
  const toUserMessage = useApiError()

  const [persona, setPersona] = useState<AgentPersona | null>(null)
  const [personaLoading, setPersonaLoading] = useState(true)
  const [savingPersona, setSavingPersona] = useState(false)

  const [input, setInput] = useState('')
  const [chatHistory, setChatHistory] = useState<ChatMsg[]>([])
  const [waitingReply, setWaitingReply] = useState(false)
  const [chatError, setChatError] = useState<string | null>(null)

  // conversationId da conversa NATIVA do agente — persistido para o histórico
  // sobreviver ao F5 (a memória continua do lado do agente, no servidor).
  const [conversationId, setConversationId] = useState<string | null>(null)

  const scrollRef = useRef<HTMLDivElement>(null)

  // Restaura conversa + histórico após F5 (mesma conversa nativa no agente).
  useEffect(() => {
    const savedConv = localStorage.getItem('ma-ai-conversation-id')
    const savedHistory = localStorage.getItem('ma-ai-chat-history')
    if (savedConv) setConversationId(savedConv)
    if (savedHistory) {
      try {
        const parsed = JSON.parse(savedHistory)
        if (Array.isArray(parsed)) setChatHistory(parsed.slice(-50))
      } catch {
        // ignora histórico corrompido — começa limpo
      }
    }
  }, [])

  useEffect(() => {
    if (conversationId) localStorage.setItem('ma-ai-conversation-id', conversationId)
    else localStorage.removeItem('ma-ai-conversation-id')
  }, [conversationId])

  useEffect(() => {
    if (chatHistory.length > 0) {
      localStorage.setItem('ma-ai-chat-history', JSON.stringify(chatHistory.slice(-50)))
    }
  }, [chatHistory])

  useEffect(() => {
    const load = async () => {
      setPersonaLoading(true)
      try {
        const res = (await pb.send('/backend/v1/ai/agent/persona', {
          method: 'GET',
        })) as AgentPersona
        const fromServer = { ...emptyPersona, ...(res || {}) }
        // Rascunho não salvo (F5/logout) sobe por cima do que veio do servidor,
        // mas só quando difere do que o servidor tem — nada é sobrescrito à toa.
        const draft = loadDraft()
        if (draft && !personaEquals(draft, fromServer)) {
          setPersona({ ...fromServer, ...draft })
          toast.info('Rascunho não salvo restaurado (editado antes de sair da sessão).')
        } else {
          setPersona(fromServer)
          saveDraft(null)
        }
      } catch (e) {
        setPersona(emptyPersona)
        toast.error(toUserMessage(e))
      } finally {
        setPersonaLoading(false)
      }
    }
    load()
  }, [])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight })
  }, [chatHistory, waitingReply])

  const FIELD_LABELS: Record<keyof AgentPersona, string> = {
    agentName: 'Nome da atendente',
    tone: 'Tom de voz',
    salesRules: 'Regras de venda',
    handoffRules: 'Regras de transferência',
    knowledge: 'Base de conhecimento',
  }

  const handlePersonaChange = (field: keyof AgentPersona, value: string) => {
    setPersona((p) => {
      const next = p ? { ...p, [field]: value } : p
      if (next) saveDraft(next)
      return next
    })
  }

  const handleSavePersona = async () => {
    if (!persona) return
    // Validação ANTES de enviar — cada campo tem limite próprio, com mensagem
    // clara (o backend valida de novo e responde 400 por campo).
    for (const key of PERSONA_FIELD_LIMITS_KEYS) {
      const value = persona[key] || ''
      if (value.length > PERSONA_FIELD_LIMITS[key]) {
        toast.error(
          `${FIELD_LABELS[key]} excede o limite de ${PERSONA_FIELD_LIMITS[key]} caracteres (atual: ${value.length}). Reduza o texto e salve novamente.`,
        )
        return
      }
    }
    setSavingPersona(true)
    try {
      await pb.send('/backend/v1/ai/agent/persona', {
        method: 'POST',
        body: persona,
      })
      // Não confiar no 200: consultar o banco de novo e comparar o que voltou
      // com o que foi enviado (o GET lê direto da coleção).
      const reloaded = (await pb.send('/backend/v1/ai/agent/persona', {
        method: 'GET',
      })) as AgentPersona
      const mismatches = PERSONA_FIELD_LIMITS_KEYS.filter(
        (k) => (reloaded[k] || '') !== (persona[k] || ''),
      )
      if (mismatches.length > 0) {
        toast.error(
          'O servidor salvou, mas o conteúdo relido não confere nos campos: ' +
            mismatches.map((k) => FIELD_LABELS[k]).join(', ') +
            '. Tente salvar novamente.',
        )
        setPersona({ ...emptyPersona, ...(reloaded || {}) })
        return
      }
      setPersona({ ...emptyPersona, ...(reloaded || {}) })
      saveDraft(null) // salvado de verdade — rascunho não é mais necessário
      toast.success('Persona salva e confirmada no banco (releitura conferida).')
    } catch (e) {
      toast.error(toUserMessage(e))
    } finally {
      setSavingPersona(false)
    }
  }

  const handleSend = async () => {
    const text = input.trim()
    if (!text || waitingReply) return
    setInput('')
    setChatError(null)
    const nextHistory: ChatMsg[] = [...chatHistory, { role: 'user', content: text }]
    setChatHistory(nextHistory)
    setWaitingReply(true)
    try {
      const res = (await pb.send('/backend/v1/ai/agent/chat', {
        method: 'POST',
        body: { message: text, conversationId: conversationId || '' },
      })) as { reply?: string; conversationId?: string }
      if (!res.reply) throw new Error('O agente não retornou resposta.')
      if (res.conversationId) setConversationId(String(res.conversationId))
      setChatHistory((prev) => [...prev, { role: 'assistant', content: res.reply as string }])
    } catch (e) {
      const msg = toUserMessage(e)
      setChatError(msg)
      toast.error(msg)
      // remove a mensagem do usuário que ficou sem resposta? não — mantém honesto
      setChatHistory(nextHistory)
    } finally {
      setWaitingReply(false)
    }
  }

  if (!currentUser) return null

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Sparkles className="h-6 w-6 text-primary" />
            Inteligência Artificial
          </h1>
          <p className="text-sm text-muted-foreground">
            Agente de vendas nativo (ma-vendedor-hest): converse no chat de teste e ajuste a
            persona.
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* chat de teste */}
        <Card className="flex flex-col">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Bot className="h-4 w-4 text-primary" />
              Chat de teste com o agente
            </CardTitle>
            <CardDescription className="text-xs">
              As respostas vêm do agente real — erros de rede ou da IA são exibidos, nunca
              simulados.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <ScrollArea className="h-[360px] pr-2" ref={undefined}>
              <div ref={scrollRef} className="space-y-3 h-[360px] overflow-y-auto pr-2">
                {chatHistory.length === 0 && !waitingReply && !chatError ? (
                  <p className="text-xs text-muted-foreground pt-2">
                    Envie uma mensagem: o agente responde como um vendedor humano da HEST.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {chatHistory.map((m, idx) => (
                      <li
                        key={idx}
                        className={cn(
                          'flex gap-2',
                          m.role === 'user' ? 'justify-end' : 'justify-start',
                        )}
                      >
                        {m.role === 'assistant' && (
                          <span className="shrink-0 mt-0.5">
                            <Bot className="h-4 w-4 text-primary" />
                          </span>
                        )}
                        <div
                          className={cn(
                            'max-w-[80%] rounded-xl px-3 py-2 text-xs whitespace-pre-wrap',
                            m.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-muted',
                          )}
                        >
                          {m.content}
                        </div>
                        {m.role === 'user' && (
                          <span className="shrink-0 mt-0.5">
                            <User className="h-4 w-4 text-muted-foreground" />
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {waitingReply && (
                  <p className="text-xs text-muted-foreground flex items-center gap-2">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Agente digitando…
                  </p>
                )}
                {chatError && (
                  <p className="text-xs text-red-600 dark:text-red-400" role="alert">
                    {chatError}
                  </p>
                )}
              </div>
            </ScrollArea>

            <div className="flex gap-2">
              <Input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    handleSend()
                  }
                }}
                placeholder="Escreva como se fosse um cliente interessado…"
                className="text-xs h-9"
                aria-label="Mensagem para o agente"
              />
              <Button
                size="sm"
                className="h-9"
                onClick={handleSend}
                disabled={waitingReply || !input.trim()}
              >
                {waitingReply ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span className="sr-only">Enviar mensagem</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-9 gap-1.5"
                aria-label="Nova conversa"
                title="Nova conversa"
                onClick={() => {
                  // Nova conversa NATIVA: descarta o id atual — o próximo envio
                  // cria uma conversa nova no agente, com memória zerada. Não
                  // apaga atendimentos reais (só afeta o chat de teste local).
                  setConversationId(null)
                  setChatHistory([])
                  setChatError(null)
                  localStorage.removeItem('ma-ai-conversation-id')
                  localStorage.removeItem('ma-ai-chat-history')
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline text-xs">Nova conversa</span>
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* editor de persona */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Persona do agente (ai_agent_configs)</CardTitle>
            <CardDescription className="text-xs">
              Salva no servidor e usada nas respostas do WhatsApp e do chat de teste.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {personaLoading || !persona ? (
              <div className="space-y-3">
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-20 w-full" />
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="ai-agent-name">Nome da atendente</Label>
                  <Input
                    id="ai-agent-name"
                    value={persona.agentName}
                    maxLength={PERSONA_FIELD_LIMITS.agentName}
                    onChange={(e) => handlePersonaChange('agentName', e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ai-agent-tone">Tom de voz</Label>
                  <Textarea
                    id="ai-agent-tone"
                    rows={2}
                    placeholder="Ex.: informal, simpático, fala como gente, usa o nome do cliente…"
                    value={persona.tone}
                    onChange={(e) => handlePersonaChange('tone', e.target.value)}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    {persona.tone.length}/{PERSONA_FIELD_LIMITS.tone} caracteres
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ai-agent-rules">Regras de venda</Label>
                  <Textarea
                    id="ai-agent-rules"
                    rows={4}
                    placeholder="Ex.: nunca inventar preço; oferecer o catálogo; sempre tentar fechar pelo WhatsApp…"
                    value={persona.salesRules}
                    onChange={(e) => handlePersonaChange('salesRules', e.target.value)}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    {persona.salesRules.length}/{PERSONA_FIELD_LIMITS.salesRules} caracteres
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ai-agent-handoff">Quando escalar para humano</Label>
                  <Textarea
                    id="ai-agent-handoff"
                    rows={3}
                    placeholder="Ex.: reclamação, negociação de desconto, cliente pede atendente…"
                    value={persona.handoffRules}
                    onChange={(e) => handlePersonaChange('handoffRules', e.target.value)}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    {persona.handoffRules.length}/{PERSONA_FIELD_LIMITS.handoffRules} caracteres
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ai-agent-knowledge">Base de conhecimento</Label>
                  <Textarea
                    id="ai-agent-knowledge"
                    rows={6}
                    placeholder="Ex.: produtos, preços, prazos de entrega, políticas da loja…"
                    value={persona.knowledge}
                    onChange={(e) => handlePersonaChange('knowledge', e.target.value)}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    {persona.knowledge.length}/{PERSONA_FIELD_LIMITS.knowledge} caracteres
                  </p>
                </div>
                <Button
                  onClick={handleSavePersona}
                  disabled={savingPersona}
                  className="text-xs h-9"
                >
                  {savingPersona ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  Salvar persona
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
