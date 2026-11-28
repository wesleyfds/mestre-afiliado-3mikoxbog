import { useEffect, useState } from 'react'
import type { RecordSubscription } from 'pocketbase'
import { Bot, Loader2, MessageCircle, RefreshCw, Send, UserCheck } from 'lucide-react'
import { useApp } from '@/context/AppContext'
import { useApiError } from '@/hooks/useApiError'
import pb from '@/lib/pocketbase/client'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { ScrollArea } from '@/components/ui/scroll-area'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

interface WaConversation {
  id: string
  companyId: string
  contactPhone: string
  contactName: string
  lastMessageAt: string
  lastMessagePreview: string
  aiPaused: boolean
  humanTakenBy: string
}

interface WaMessage {
  id: string
  conversation: string
  direction: 'in' | 'out'
  senderType: 'contact' | 'ai' | 'human'
  body: string
  created: string
}

interface Props {
  companyId: string
}

export default function ConversationsSection({ companyId }: Props) {
  const { currentUser } = useApp()
  const toUserMessage = useApiError()

  const [conversations, setConversations] = useState<WaConversation[] | null>(null)
  const [listError, setListError] = useState<string | null>(null)
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null)
  const [messages, setMessages] = useState<WaMessage[] | null>(null)
  const [handoffBusy, setHandoffBusy] = useState<string | null>(null)
  const [replyText, setReplyText] = useState('')
  const [sendingReply, setSendingReply] = useState(false)

  const loadConversations = async () => {
    setListError(null)
    try {
      const res = await pb.collection('wa_conversations').getList<WaConversation>(1, 50, {
        filter: `companyId = "${companyId}"`,
        sort: '-lastMessageAt',
      })
      setConversations(res.items)
      setSelectedConvId((prev) => prev || res.items[0]?.id || null)
    } catch (e) {
      setConversations([])
      setListError(toUserMessage(e))
    }
  }

  useEffect(() => {
    loadConversations()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId])

  const loadMessages = async (conversationId: string) => {
    setMessages(null)
    try {
      const res = await pb.collection('wa_messages').getList<WaMessage>(1, 100, {
        filter: `conversation = "${conversationId}"`,
        sort: 'created',
      })
      setMessages(res.items)
    } catch (e) {
      setMessages([])
      setListError(toUserMessage(e))
    }
  }

  useEffect(() => {
    if (selectedConvId) loadMessages(selectedConvId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedConvId])

  // Realtime: novas mensagens/chats chegam sem recarregar a página.
  useEffect(() => {
    const subs: Promise<() => void>[] = []
    try {
      subs.push(
        pb.collection('wa_conversations').subscribe('*', () => {
          loadConversations()
        }),
      )
      subs.push(
        pb.collection('wa_messages').subscribe('*', (e: RecordSubscription<WaMessage>) => {
          if (e.record.conversation === selectedConvId) {
            loadMessages(selectedConvId)
          }
        }),
      )
    } catch {
      // realtime indisponível: o botão Atualizar segue funcionando
    }
    return () => {
      subs.forEach((p) => p.then((unsub) => unsub()).catch(() => {}))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, selectedConvId])

  const handleHandoff = async (conv: WaConversation, pause: boolean) => {
    setHandoffBusy(conv.id)
    try {
      await pb.send(`/backend/v1/whatsapp/conversations/${conv.id}/handoff`, {
        method: 'POST',
        body: { aiPaused: pause },
      })
      setConversations((prev) =>
        (prev || []).map((c) =>
          c.id === conv.id
            ? { ...c, aiPaused: pause, humanTakenBy: pause ? currentUser?.email || '' : '' }
            : c,
        ),
      )
      toast.success(
        pause
          ? 'Você assumiu este atendimento. A IA foi pausada.'
          : 'Conversa devolvida para a IA.',
      )
    } catch (e) {
      toast.error(toUserMessage(e))
    } finally {
      setHandoffBusy(null)
    }
  }

  const handleSendReply = async () => {
    const conv = (conversations || []).find((c) => c.id === selectedConvId)
    const text = replyText.trim()
    if (!conv || !text) return
    setSendingReply(true)
    try {
      const res = (await pb.send(`/backend/v1/whatsapp/conversations/${conv.id}/reply`, {
        method: 'POST',
        body: { text },
      })) as { ok?: boolean; error?: string }
      if (!res.ok) throw new Error(res.error || 'A Meta recusou o envio da mensagem.')
      setReplyText('')
      await loadMessages(conv.id)
      await loadConversations()
      toast.success('Mensagem enviada pelo número da empresa.')
    } catch (e) {
      toast.error(toUserMessage(e))
    } finally {
      setSendingReply(false)
    }
  }

  const selectedConv = (conversations || []).find((c) => c.id === selectedConvId) || null

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <MessageCircle className="h-4 w-4 text-primary" />
              Conversas WhatsApp
            </CardTitle>
            <CardDescription className="text-xs">
              Histórico por contato recebido pelo webhook. Assuma o atendimento para pausar a IA.
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={loadConversations} className="text-xs h-8">
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            Atualizar
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {listError ? (
          <p className="text-xs text-red-600 dark:text-red-400">{listError}</p>
        ) : conversations === null ? (
          <div className="space-y-2">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : conversations.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Nenhuma mensagem recebida ainda — configure o webhook na Meta (seção acima) e envie uma
            mensagem do número de teste.
          </p>
        ) : (
          <div className="grid lg:grid-cols-[280px_1fr] gap-4">
            <ul className="space-y-2" aria-label="Lista de conversas">
              {(conversations || []).map((conv) => (
                <li key={conv.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedConvId(conv.id)}
                    aria-current={selectedConvId === conv.id}
                    className={cn(
                      'w-full text-left p-3 rounded-lg border transition-colors text-xs space-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      selectedConvId === conv.id
                        ? 'border-primary bg-primary/5'
                        : 'border-border hover:bg-muted/40',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold truncate">
                        {conv.contactName || conv.contactPhone}
                      </span>
                      {conv.aiPaused ? (
                        <Badge variant="outline" className="text-[10px] shrink-0">
                          Humano
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="text-[10px] border-emerald-500/40 text-emerald-600 dark:text-emerald-400 shrink-0"
                        >
                          IA
                        </Badge>
                      )}
                    </div>
                    <p className="text-muted-foreground line-clamp-1">
                      {conv.lastMessagePreview || '—'}
                    </p>
                  </button>
                </li>
              ))}
            </ul>

            <div className="border rounded-lg flex flex-col min-h-[320px]">
              {selectedConv ? (
                <>
                  <div className="flex items-center justify-between gap-2 p-3 border-b">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">
                        {selectedConv.contactName || selectedConv.contactPhone}
                      </p>
                      <p className="text-[11px] text-muted-foreground truncate">
                        {selectedConv.contactPhone}
                        {selectedConv.aiPaused && selectedConv.humanTakenBy
                          ? ` · em atendimento por ${selectedConv.humanTakenBy}`
                          : ''}
                      </p>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      {!selectedConv.aiPaused ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-xs h-8"
                          disabled={handoffBusy === selectedConv.id}
                          onClick={() => handleHandoff(selectedConv, true)}
                        >
                          {handoffBusy === selectedConv.id ? (
                            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <UserCheck className="mr-1.5 h-3.5 w-3.5" />
                          )}
                          Assumir atendimento
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-xs h-8"
                          disabled={handoffBusy === selectedConv.id}
                          onClick={() => handleHandoff(selectedConv, false)}
                        >
                          {handoffBusy === selectedConv.id ? (
                            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Bot className="mr-1.5 h-3.5 w-3.5" />
                          )}
                          Devolver para a IA
                        </Button>
                      )}
                    </div>
                  </div>

                  <ScrollArea className="flex-1 max-h-[340px] p-3">
                    {messages === null ? (
                      <div className="space-y-2">
                        <Skeleton className="h-8 w-2/3" />
                        <Skeleton className="h-8 w-1/2 ml-auto" />
                      </div>
                    ) : messages.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        Nenhuma mensagem nesta conversa ainda.
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {messages.map((m) => (
                          <li
                            key={m.id}
                            className={cn(
                              'max-w-[80%] rounded-xl px-3 py-2 text-xs whitespace-pre-wrap',
                              m.direction === 'in'
                                ? 'bg-muted mr-auto'
                                : 'bg-primary text-primary-foreground ml-auto',
                            )}
                          >
                            <span className="block">{m.body}</span>
                            <span className="block text-[10px] opacity-70 mt-0.5">
                              {m.senderType === 'contact'
                                ? 'Cliente'
                                : m.senderType === 'ai'
                                  ? 'IA'
                                  : 'Atendente'}{' '}
                              · {new Date(m.created).toLocaleString('pt-BR')}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </ScrollArea>

                  <div className="border-t p-3 flex gap-2">
                    <Input
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault()
                          handleSendReply()
                        }
                      }}
                      placeholder="Responder como atendente (envia pelo número da empresa)…"
                      className="text-xs h-9"
                      aria-label="Mensagem para o cliente"
                    />
                    <Button
                      size="sm"
                      className="h-9"
                      onClick={handleSendReply}
                      disabled={sendingReply || !replyText.trim()}
                    >
                      {sendingReply ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      <span className="sr-only">Enviar mensagem</span>
                    </Button>
                  </div>
                </>
              ) : (
                <p className="text-xs text-muted-foreground p-3">
                  Selecione uma conversa para ver o histórico.
                </p>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
