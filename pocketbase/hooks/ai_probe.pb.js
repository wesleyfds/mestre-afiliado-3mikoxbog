/// <reference path="../pb_data/types.d.ts" />
//
// ROT TEMPORÁRIA DE PROBE (diagnóstico desta rodada) — remover após o teste.
// Cron 'ai-probe-run' (a cada minuto): dispara o teste com o agente nativo REAL
// e registra o resultado em audit_logs (legível sem acesso aos logs de runtime).
// Sem dados simulados: usa a persona REAL da Crystal Life e o agente nativo REAL.
// (1) chat com conversation_id vencido → retry sem id → resposta;
// (2) segunda mensagem na MESMA conversa → contexto mantido (responde "Clara");
// (3) persona COMPLETA da Crystal Life no system (sem putMemories).
cronAdd('ai-probe-run', '*/1 * * * *', () => {
  const key = $os.getenv('MA_PROBE_KEY') || ''
  if (!key) {
    console.error('[probe-run] MA_PROBE_KEY ausente')
    return
  }
  // Uma execução por deploy: a chave vira token de unicidade.
  const runToken = $security.randomString(8)

  const companyId = 'a3j5lqd85jntwoj'
  const userId = 'kw17u64qyn4794e'

  const saveResult = function (payload) {
    try {
      const logs = $app.findCollectionByNameOrId('audit_logs')
      const rec = new Record(logs)
      rec.set('collection', 'ai_agent_configs')
      rec.set('recordId', runToken)
      rec.set('action', 'update')
      rec.set('companyId', companyId)
      rec.set('actorId', userId)
      rec.set('actorEmail', 'probe@rot-temporaria')
      rec.set('details', payload)
      $app.save(rec)
    } catch (e) {
      console.error('[probe-run] falha ao salvar resultado: ' + String(e))
    }
  }

  // Persona completa (mesma montagem de /ai/agent/chat)
  let persona = ''
  let cfgRec = null
  try {
    cfgRec = $app.findFirstRecordByFilter('ai_agent_configs', 'companyId = {:c}', {
      c: companyId,
    })
  } catch (_) {
    saveResult({ probe: 'erro', error: 'persona da Crystal não encontrada' })
    return
  }
  const parts = []
  const agentName = cfgRec.getString('agentName') || ''
  const tone = cfgRec.getString('tone') || ''
  let salesRules = cfgRec.getString('salesRules') || ''
  if (!salesRules.trim()) salesRules = cfgRec.getString('rules') || ''
  const handoffRules = cfgRec.getString('handoffRules') || ''
  const knowledge = cfgRec.getString('knowledge') || ''
  if (agentName) parts.push('Você atende pelo nome ' + agentName + '.')
  if (tone) parts.push('Estilo de conversa: ' + tone)
  if (salesRules) parts.push('Regras de venda: ' + salesRules)
  if (handoffRules) parts.push('Regras de transferência: ' + handoffRules)
  if (knowledge) parts.push('Base de conhecimento dos produtos:\n' + knowledge)
  persona = parts.join('\n\n')

  let sentSystem = persona
  let systemTruncated = false
  const applyFallback = function () {
    const knowledgeStart = persona.indexOf('Base de conhecimento dos produtos:\n')
    sentSystem = knowledgeStart > 0 ? persona.slice(0, knowledgeStart).trim() : persona
    if (sentSystem.length > 5000) sentSystem = sentSystem.slice(0, 5000)
    systemTruncated = true
  }

  const tryIds = ['conv_probe_inexistente_9f2k', '']
  let answer1 = ''
  let conversationId = ''
  let retried = false
  let err1 = ''
  for (let t = 0; t < tryIds.length && !answer1; t++) {
    let convId = ''
    let result = null
    try {
      const conv = $ai.agent('ma-vendedor-hest').getOrCreateConversation({
        user_id: userId,
        id: tryIds[t] || null,
      })
      convId = String((conv && conv.id) || '')
      try {
        result = $ai
          .agent('ma-vendedor-hest')
          .chat({ user_id: userId, conversation_id: convId, message: 'Olá', system: sentSystem })
      } catch (chatErr) {
        if (persona.length > 5000 && !systemTruncated && String(chatErr).indexOf('5000') !== -1) {
          applyFallback()
          result = $ai
            .agent('ma-vendedor-hest')
            .chat({ user_id: userId, conversation_id: convId, message: 'Olá', system: sentSystem })
        } else {
          throw chatErr
        }
      }
      answer1 = String((result && result.content) || '').trim()
      conversationId = String((result && result.conversation_id) || '') || convId
    } catch (err) {
      err1 = String(err)
      if (err1.indexOf('conversation not found') !== -1) {
        retried = true
        continue
      }
      break
    }
  }

  let answer2 = ''
  let err2 = ''
  if (answer1 && conversationId) {
    try {
      const r2 = $ai.agent('ma-vendedor-hest').chat({
        user_id: userId,
        conversation_id: conversationId,
        message: 'Qual é o seu nome e de qual empresa você é vendedora? Responda em uma frase.',
        system: sentSystem,
      })
      answer2 = String((r2 && r2.content) || '').trim()
    } catch (e2) {
      err2 = String(e2)
    }
  }

  saveResult({
    probe: 'ai-chat-run',
    token: runToken,
    personaTotal: persona.length,
    systemSent: sentSystem.length,
    systemTruncated: systemTruncated,
    step1: {
      ok: !!answer1,
      retried: retried,
      conversationId: conversationId,
      reply: answer1,
      error: err1,
    },
    step2: {
      ok: !!answer2,
      contextOk: answer2.indexOf('Clara') !== -1,
      reply: answer2,
      error: err2,
    },
  })
})
