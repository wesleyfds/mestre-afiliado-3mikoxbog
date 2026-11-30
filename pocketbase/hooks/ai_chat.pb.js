/// <reference path="../pb_data/types.d.ts" />
//
// Rotas de apoio ao frontend para WhatsApp + IA (sob /backend/v1/):
// - POST /backend/v1/whatsapp/test-connection        → chama a Graph API REAL com o token
// - POST /backend/v1/whatsapp/conversations/{id}/handoff → pausa/retoma a IA (aiPaused)
// - POST /backend/v1/ai/test-chat                    → conversa de teste com o agente nativo
// - POST /backend/v1/ai/persona                      → salva a persona em ai_agent_configs
// Routes the frontend actually calls (kept in addition to the ones above):
// - POST /backend/v1/ai/agent/chat                   → proxy de chat com o agente nativo
// - GET/POST /backend/v1/ai/agent/persona            → lê/salva a persona em ai_agent_configs
// - POST /backend/v1/whatsapp/conversations/{id}/reply → resposta manual do atendente
//
// IMPORTANTE: callbacks do JSVM rodam em VM separada — TODA a lógica fica
// inline dentro de cada callback (nenhuma função/const global referenciada).
//
// PERSONA (migração 1750000207): cada campo mora no SEU campo da coleção
// (agentName, tone, salesRules, handoffRules, knowledge) — nada é mesclado.
// O POST devolve a configuração RELIDA DO BANCO para o frontend confirmar o
// que foi persistido (o 200 sozinho nunca é prova de salvamento).

// ------------------------------------------------------------ testar conexão
routerAdd('POST', '/backend/v1/whatsapp/test-connection', (e) => {
  const auth = e.auth
  if (!auth) return e.json(401, { error: 'Não autenticado.' })

  const role = auth.get('role') || ''
  if (role !== 'superadmin' && role !== 'company_admin') {
    return e.json(403, { error: 'Apenas administradores podem testar a conexão.' })
  }

  // Defaults PRIMEIRO, corpo por último — o contrário zerava o payload enviado
  // pelo frontend (por isso o test-connection caía em "sql: no rows").
  const body = Object.assign(
    { companyId: '', credentials: null },
    (e.requestInfo() && e.requestInfo().body) || {},
  )
  try {
    console.log(
      '[test-connection] entrada:',
      e.request.method,
      e.request.url.path,
      'auth=' + String(!!e.auth),
      'companyId=' + String(auth.get('companyId') || ''),
      'bodyKeys=' + JSON.stringify(Object.keys(body || {})),
      'rawBody=' + JSON.stringify(e.requestInfo() && e.requestInfo().body).slice(0, 500),
    )
  } catch (logErr) {
    console.warn('[test-connection] log de entrada falhou:', String(logErr))
  }
  let companyId = String(auth.get('companyId') || '')
  if (role === 'superadmin' && body.companyId) companyId = String(body.companyId)
  if (!companyId) return e.json(400, { error: 'Nenhuma empresa ativa para testar.' })

  // Token e Phone Number ID: do formulário (ainda não salvos) ou das credenciais salvas.
  let accessToken = ''
  let phoneNumberId = ''
  const typed = body.credentials
  if (typed && typeof typed === 'object' && typed.accessToken && typed.phoneNumberId) {
    accessToken = String(typed.accessToken)
    phoneNumberId = String(typed.phoneNumberId)
  } else {
    let integ = null
    try {
      integ = $app.findFirstRecordByFilter(
        'integrations',
        "companyId = {:c} && provider = 'whatsapp_cloud'",
        { c: companyId },
      )
    } catch {
      integ = null
    }
    if (!integ)
      return e.json(400, {
        error: 'Integração WhatsApp Cloud API não encontrada para esta empresa.',
      })

    let payload = null
    try {
      const credRec = $app.findFirstRecordByFilter(
        'integration_credentials',
        'integration = {:i}',
        { i: integ.id },
      )
      // encryptedPayload é campo json: ler com getString + JSON.parse.
      let cipherTxt = String(credRec.getString('encryptedPayload') || '')
      try {
        const parsedCipher = JSON.parse(cipherTxt)
        if (typeof parsedCipher === 'string' && parsedCipher) cipherTxt = parsedCipher
      } catch (_) {}
      // Decrypt resiliente: env fixa primeiro, derivada como fallback.
      const envKey = $os.getenv('MA_ENCRYPTION_KEY') || ''
      const derKey = $security.hs256('ma-enc', $app.settings().meta.appName + '::ma').slice(0, 32)
      let plainTxt = ''
      if (envKey.length === 32) {
        try {
          plainTxt = $security.decrypt(cipherTxt, envKey)
        } catch (_) {}
      }
      if (!plainTxt) plainTxt = $security.decrypt(cipherTxt, derKey)
      payload = JSON.parse(plainTxt)
    } catch (err) {
      return e.json(400, {
        error:
          'Credenciais não salvas ou ilegíveis. Preencha e salve o formulário antes de testar. (' +
          String(err) +
          ')',
      })
    }
    accessToken = String((payload && payload.accessToken) || '')
    phoneNumberId = String((payload && payload.phoneNumberId) || '')
  }

  if (!accessToken || !phoneNumberId) {
    return e.json(400, {
      error: 'Informe/salve o Token de acesso e o Phone Number ID antes de testar.',
    })
  }

  // Chamada REAL à Graph API da Meta (GET /{phone_number_id}).
  let res = null
  try {
    res = $http.send({
      url:
        'https://graph.facebook.com/v23.0/' +
        encodeURIComponent(phoneNumberId) +
        '?fields=id,verified_name,display_phone_number,quality_rating&access_token=' +
        encodeURIComponent(accessToken),
      method: 'GET',
      timeout: 15,
    })
  } catch (err) {
    return e.json(502, { ok: false, error: 'Falha de rede ao chamar a Graph API: ' + String(err) })
  }

  let data = null
  try {
    data = JSON.parse(res.raw)
  } catch {
    data = null
  }

  if (res.statusCode >= 200 && res.statusCode < 300 && data && data.id) {
    return e.json(200, {
      ok: true,
      phoneNumberId: data.id,
      verifiedName: data.verified_name || '',
      displayPhoneNumber: data.display_phone_number || '',
      qualityRating: data.quality_rating || '',
    })
  }

  const metaError =
    data && data.error
      ? String(data.error.message || '') +
        (data.error.code ? ' (código ' + data.error.code + ')' : '')
      : String(res.raw || '').slice(0, 300)
  return e.json(200, {
    ok: false,
    status: res.statusCode,
    error: metaError || 'A Meta recusou a requisição.',
  })
})

// ------------------------------------------------- handoff humano (aiPaused)
routerAdd('POST', '/backend/v1/whatsapp/conversations/{id}/handoff', (e) => {
  const auth = e.auth
  if (!auth) return e.json(401, { error: 'Não autenticado.' })
  try {
    console.log(
      '[handoff] entrada:',
      e.request.method,
      e.request.url.path,
      'auth=' + String(!!e.auth),
    )
  } catch (logErr) {
    console.warn('[handoff] log de entrada falhou:', String(logErr))
  }

  const role = auth.get('role') || ''
  if (
    role !== 'superadmin' &&
    role !== 'company_admin' &&
    role !== 'attendant' &&
    role !== 'support_supervisor'
  ) {
    return e.json(403, { error: 'Sem permissão para assumir atendimentos.' })
  }

  let conv
  try {
    conv = $app.findRecordById('wa_conversations', e.request.pathValue('id'))
  } catch {
    return e.json(404, { error: 'Conversa não encontrada.' })
  }

  if (role !== 'superadmin' && conv.get('companyId') !== auth.get('companyId')) {
    return e.json(403, { error: 'Conversa pertence a outra empresa.' })
  }

  const body = Object.assign({ aiPaused: null }, (e.requestInfo() && e.requestInfo().body) || {})
  const paused = !!body.aiPaused
  conv.set('aiPaused', paused)
  conv.set('humanTakenBy', paused ? String(auth.email() || '') : '')
  $app.save(conv)

  return e.json(200, { ok: true, aiPaused: paused, humanTakenBy: conv.get('humanTakenBy') })
})

// ------------------------------------------- chat de teste com o agente nativo
routerAdd('POST', '/backend/v1/ai/test-chat', (e) => {
  const auth = e.auth
  if (!auth) return e.json(401, { error: 'Não autenticado.' })

  const body = Object.assign(
    { message: '', companyId: '', conversationId: '' },
    (e.requestInfo() && e.requestInfo().body) || {},
  )
  try {
    console.log(
      '[ai/test-chat] entrada:',
      e.request.method,
      e.request.url.path,
      'auth=' + String(!!e.auth),
      'bodyKeys=' + JSON.stringify(Object.keys(body || {})),
    )
  } catch (logErr) {
    console.warn('[ai/test-chat] log de entrada falhou:', String(logErr))
  }
  const message = String(body.message || '').trim()
  if (!message) return e.json(400, { error: 'Digite uma mensagem para testar o agente.' })

  const role = auth.get('role') || ''
  let companyId = String(auth.get('companyId') || '')
  if (role === 'superadmin' && body.companyId) companyId = String(body.companyId)
  if (!companyId) return e.json(400, { error: 'Nenhuma empresa ativa para testar o agente.' })

  // Persona salva da empresa (igual à usada pelo webhook). Cada campo no SEU
  // campo (migração 1750000207) — handoff NÃO é mais mesclado em regras de venda.
  let persona = ''
  try {
    const cfgRec = $app.findFirstRecordByFilter('ai_agent_configs', 'companyId = {:c}', {
      c: companyId,
    })
    if (cfgRec) {
      const parts = []
      const agentName = cfgRec.getString('agentName') || ''
      const tone = cfgRec.getString('tone') || ''
      // Fallback ao campo legado "rules" só quando salesRules está vazio
      // (registros antigos anteriores à migração).
      let salesRules = cfgRec.getString('salesRules') || ''
      if (!salesRules.trim()) salesRules = cfgRec.getString('rules') || ''
      const handoffRules = cfgRec.getString('handoffRules') || ''
      const knowledge = cfgRec.getString('knowledge') || ''
      if (agentName)
        parts.push(
          'Você atende pelo nome ' +
            agentName +
            '. Você NÃO deve se apresentar como atendente/vendedora da HEST — a apresentação deve respeitar as instruções desta persona.',
        )
      if (tone) parts.push('Estilo de conversa: ' + tone)
      if (salesRules) parts.push('Regras de venda: ' + salesRules)
      if (handoffRules)
        parts.push(
          'Regras de transferência para atendimento humano (quando aplicar, transfira a conversa para um atendente humano): ' +
            handoffRules,
        )
      if (knowledge) parts.push('Base de conhecimento dos produtos:\n' + knowledge)
      persona = parts.join('\n\n')
    }
  } catch (err) {
    console.error('[ai] falha carregando config do agente:', String(err))
  }

  // Persona longa (>5000 no total): o chat() aceita até ~5000 caracteres no
  // parâmetro 'system' — acima disso a chamada recusa com "Must be no more
  // than 5000 character(s)". Estratégia em camadas: cabe → vai inteiro; não
  // cabe → knowledge vira MEMÓRIA do agente (RAG, sem truncar) e o resto
  // (persona sem knowledge) vai no 'system', truncado só se ainda exceder.
  let sentSystem = ''
  let memoryUsed = false
  let systemTruncated = false
  if (persona) {
    if (persona.length <= 5000) {
      sentSystem = persona
    } else {
      memoryUsed = true
      try {
        $ai.agent('ma-vendedor-hest').putMemories([{ type: 'text', payload: { text: persona } }])
      } catch (memErr) {
        console.error('[ai] falha ao salvar persona na memória do agente:', String(memErr))
        memoryUsed = false
      }
      // Persona sem a base de conhecimento: nome, tom, regras de venda e
      // handoff — o know-how operacional cabe no 'system' na esmagadora
      // maioria dos casos; o knowledge (15k) fica na memória RAG.
      const knowledgeStart = persona.indexOf('Base de conhecimento dos produtos:\n')
      sentSystem = knowledgeStart > 0 ? persona.slice(0, knowledgeStart).trim() : persona
      if (sentSystem.length > 5000) {
        sentSystem = sentSystem.slice(0, 5000)
        systemTruncated = true
      }
    }
  }

  // Padrão oficial do skip-agents: user_id REAL (o usuário logado) e
  // conversation_id da conversa nativa (nova quando o frontend não manda um).
  let answer = ''
  let conversationId = ''
  try {
    const conv = $ai.agent('ma-vendedor-hest').getOrCreateConversation({
      user_id: auth.id,
      id: String(body.conversationId || '') || null,
    })
    const result = $ai.agent('ma-vendedor-hest').chat({
      user_id: auth.id,
      conversation_id: conv.id,
      message: message,
      system: sentSystem || undefined,
    })
    answer = String((result && result.content) || '').trim()
    conversationId = String((result && result.conversation_id) || '') || conv.id
  } catch (err) {
    return e.json(502, { error: 'O agente de IA não respondeu: ' + String(err) })
  }
  if (!answer) {
    return e.json(502, { error: 'O agente de IA retornou uma resposta vazia.' })
  }

  // Aviso de truncamento: o chat de teste em /ia mostra ao administrador
  // quando a persona enviada ao agente foi cortada (o banco continua íntegro).
  let truncatedParts = []
  if (systemTruncated) truncatedParts.push('system (persona sem knowledge)')
  console.log(
    '[ai/agent/chat] persona: total=' +
      persona.length +
      ' systemEnv=' +
      sentSystem.length +
      ' memoria=' +
      memoryUsed +
      ' truncado=' +
      systemTruncated,
  )

  return e.json(200, {
    reply: answer,
    conversationId: conversationId,
    personaInfo: {
      total: persona.length,
      systemSent: sentSystem.length,
      memoryUsed: memoryUsed,
      truncated: systemTruncated,
    },
  })
})

// ------------------------------------------- ler a persona do agente (GET)
// Cada campo volta EXATAMENTE como foi salvo (migração 1750000207): nada de
// mesclar handoff dentro de salesRules — era a causa da duplicação.
routerAdd('GET', '/backend/v1/ai/agent/persona', (e) => {
  const auth = e.auth
  if (!auth) return e.json(401, { error: 'Não autenticado.' })

  const role = auth.get('role') || ''
  let companyId = String(auth.get('companyId') || '')
  if (role === 'superadmin') {
    const q = e.request.url.query()
    const qs = String(q.get('companyId') || '')
    if (qs) companyId = qs
  }
  if (!companyId) return e.json(400, { error: 'Nenhuma empresa ativa para carregar a persona.' })

  let rec
  try {
    rec = $app.findFirstRecordByFilter('ai_agent_configs', 'companyId = {:c}', { c: companyId })
  } catch {
    rec = null
  }
  if (!rec) {
    return e.json(200, {
      agentName: '',
      tone: '',
      salesRules: '',
      handoffRules: '',
      knowledge: '',
    })
  }

  // Fallback: registros salvos antes da migração 1750000207 têm só "rules".
  let salesRules = String(rec.getString('salesRules') || '')
  if (!salesRules.trim()) salesRules = String(rec.getString('rules') || '')

  return e.json(200, {
    agentName: rec.getString('agentName') || '',
    tone: rec.getString('tone') || '',
    salesRules: salesRules,
    handoffRules: rec.getString('handoffRules') || '',
    knowledge: rec.getString('knowledge') || '',
  })
})

// ------------------------------------------------ salvar a persona do agente
// (POST /backend/v1/ai/persona é alias legado do POST /ai/agent/persona —
// mesma lógica, repetida inline: callbacks do JSVM não compartilham funções.)
routerAdd('POST', '/backend/v1/ai/persona', (e) => {
  const auth = e.auth
  if (!auth) return e.json(401, { error: 'Não autenticado.' })

  const role = auth.get('role') || ''
  if (role !== 'superadmin' && role !== 'company_admin') {
    return e.json(403, { error: 'Apenas administradores podem editar a persona.' })
  }

  // DEFAULTS PRIMEIRO, corpo por último (convenção desta instância).
  const body = Object.assign(
    {
      companyId: '',
      agentName: '',
      tone: '',
      salesRules: '',
      handoffRules: '',
      rules: '',
      knowledge: '',
    },
    (e.requestInfo() && e.requestInfo().body) || {},
  )
  let companyId = String(auth.get('companyId') || '')
  if (role === 'superadmin' && body.companyId) companyId = String(body.companyId)
  if (!companyId) return e.json(400, { error: 'Nenhuma empresa ativa para salvar a persona.' })

  // Cada campo no SEU campo — nada é mesclado (causa da duplicação antiga).
  // Sem validação de limite de caracteres: os campos de texto da persona
  // aceitam QUALQUER comprimento (o banco também não tem limite — migração
  // 1750000209 removeu o max dos TextFields).
  const salesRules = String(body.salesRules || body.rules || '')
  const handoffRules = String(body.handoffRules || '')
  const agentName = String(body.agentName || '')
  const tone = String(body.tone || '')
  const knowledge = String(body.knowledge || '')

  let rec
  try {
    rec = $app.findFirstRecordByFilter('ai_agent_configs', 'companyId = {:c}', { c: companyId })
  } catch {
    rec = null
  }
  if (!rec) {
    rec = new Record($app.findCollectionByNameOrId('ai_agent_configs'))
    rec.set('companyId', companyId)
  }
  rec.set('agentName', agentName)
  rec.set('tone', tone)
  rec.set('salesRules', salesRules)
  rec.set('handoffRules', handoffRules)
  // Campo legado "rules": mantido igual às regras de venda (sem handoff,
  // sem mesclagem) para compatibilidade com leituras antigas.
  rec.set('rules', salesRules)
  rec.set('knowledge', knowledge)
  $app.save(rec)

  // PROVA REAL de persistência: reler do BANCO (não do objeto em memória) —
  // o 200 sozinho nunca é aceito como confirmação de salvamento.
  let persisted = null
  try {
    persisted = $app.findFirstRecordByFilter('ai_agent_configs', 'companyId = {:c}', {
      c: companyId,
    })
  } catch {
    persisted = null
  }
  if (
    !persisted ||
    persisted.getString('agentName') !== agentName ||
    persisted.getString('tone') !== tone ||
    persisted.getString('salesRules') !== salesRules ||
    persisted.getString('handoffRules') !== handoffRules ||
    persisted.getString('knowledge') !== knowledge
  ) {
    console.error('[ai/persona] persistência NÃO confirmada — respondendo 500.')
    return e.json(500, {
      error: 'A persona não pôde ser confirmada no banco. Verifique e tente salvar novamente.',
    })
  }

  const log = new Record($app.findCollectionByNameOrId('audit_logs'))
  log.set('collection', 'ai_agent_configs')
  log.set('recordId', rec.id)
  log.set('action', 'update')
  log.set('companyId', companyId)
  log.set('actorId', auth.id)
  log.set('actorEmail', auth.email())
  log.set('details', { operation: 'ai_persona_saved' })
  $app.save(log)

  return e.json(200, {
    ok: true,
    config: {
      id: persisted.id,
      agentName: persisted.getString('agentName'),
      tone: persisted.getString('tone'),
      salesRules: persisted.getString('salesRules'),
      handoffRules: persisted.getString('handoffRules'),
      rules: persisted.getString('rules'),
      knowledge: persisted.getString('knowledge'),
    },
  })
})

// Rota chamada pelo editor em /ia: MESMA lógica, repetida inline (JSVM não
// compartilha funções de topo entre callbacks).
routerAdd('POST', '/backend/v1/ai/agent/persona', (e) => {
  const auth = e.auth
  if (!auth) return e.json(401, { error: 'Não autenticado.' })

  const role = auth.get('role') || ''
  if (role !== 'superadmin' && role !== 'company_admin') {
    return e.json(403, { error: 'Apenas administradores podem editar a persona.' })
  }

  // DEFAULTS PRIMEIRO, corpo por último (convenção desta instância).
  const body = Object.assign(
    {
      companyId: '',
      agentName: '',
      tone: '',
      salesRules: '',
      handoffRules: '',
      rules: '',
      knowledge: '',
    },
    (e.requestInfo() && e.requestInfo().body) || {},
  )
  let companyId = String(auth.get('companyId') || '')
  if (role === 'superadmin' && body.companyId) companyId = String(body.companyId)
  if (!companyId) return e.json(400, { error: 'Nenhuma empresa ativa para salvar a persona.' })

  // Cada campo no SEU campo — nada é mesclado (causa da duplicação antiga).
  // Sem validação de limite de caracteres: os campos de texto da persona
  // aceitam QUALQUER comprimento (o banco também não tem limite — migração
  // 1750000209 removeu o max dos TextFields).
  const salesRules = String(body.salesRules || body.rules || '')
  const handoffRules = String(body.handoffRules || '')
  const agentName = String(body.agentName || '')
  const tone = String(body.tone || '')
  const knowledge = String(body.knowledge || '')

  let rec
  try {
    rec = $app.findFirstRecordByFilter('ai_agent_configs', 'companyId = {:c}', { c: companyId })
  } catch {
    rec = null
  }
  if (!rec) {
    rec = new Record($app.findCollectionByNameOrId('ai_agent_configs'))
    rec.set('companyId', companyId)
  }
  rec.set('agentName', agentName)
  rec.set('tone', tone)
  rec.set('salesRules', salesRules)
  rec.set('handoffRules', handoffRules)
  // Campo legado "rules": mantido igual às regras de venda (sem handoff,
  // sem mesclagem) para compatibilidade com leituras antigas.
  rec.set('rules', salesRules)
  rec.set('knowledge', knowledge)
  $app.save(rec)

  // PROVA REAL de persistência: reler do BANCO (não do objeto em memória) —
  // o 200 sozinho nunca é aceito como confirmação de salvamento.
  let persisted = null
  try {
    persisted = $app.findFirstRecordByFilter('ai_agent_configs', 'companyId = {:c}', {
      c: companyId,
    })
  } catch {
    persisted = null
  }
  if (
    !persisted ||
    persisted.getString('agentName') !== agentName ||
    persisted.getString('tone') !== tone ||
    persisted.getString('salesRules') !== salesRules ||
    persisted.getString('handoffRules') !== handoffRules ||
    persisted.getString('knowledge') !== knowledge
  ) {
    console.error('[ai/agent/persona] persistência NÃO confirmada — respondendo 500.')
    return e.json(500, {
      error: 'A persona não pôde ser confirmada no banco. Verifique e tente salvar novamente.',
    })
  }

  const log = new Record($app.findCollectionByNameOrId('audit_logs'))
  log.set('collection', 'ai_agent_configs')
  log.set('recordId', rec.id)
  log.set('action', 'update')
  log.set('companyId', companyId)
  log.set('actorId', auth.id)
  log.set('actorEmail', auth.email())
  log.set('details', { operation: 'ai_persona_saved' })
  $app.save(log)

  return e.json(200, {
    ok: true,
    config: {
      id: persisted.id,
      agentName: persisted.getString('agentName'),
      tone: persisted.getString('tone'),
      salesRules: persisted.getString('salesRules'),
      handoffRules: persisted.getString('handoffRules'),
      rules: persisted.getString('rules'),
      knowledge: persisted.getString('knowledge'),
    },
  })
})

// -------------------------------- chat de teste (rota chamada pelo frontend)
routerAdd('POST', '/backend/v1/ai/agent/chat', (e) => {
  const auth = e.auth
  if (!auth) return e.json(401, { error: 'Não autenticado.' })
  try {
    console.log(
      '[ai/agent/chat] entrada:',
      e.request.method,
      e.request.url.path,
      'auth=' + String(!!e.auth),
    )
  } catch (logErr) {
    console.warn('[ai/agent/chat] log de entrada falhou:', String(logErr))
  }

  const body = Object.assign(
    { message: '', companyId: '', conversationId: '' },
    (e.requestInfo() && e.requestInfo().body) || {},
  )
  const message = String(body.message || '').trim()
  if (!message) return e.json(400, { error: 'Digite uma mensagem para testar o agente.' })

  const role = auth.get('role') || ''
  let companyId = String(auth.get('companyId') || '')
  if (role === 'superadmin' && body.companyId) companyId = String(body.companyId)
  if (!companyId) return e.json(400, { error: 'Nenhuma empresa ativa para testar o agente.' })

  // Persona salva da empresa (igual à usada pelo webhook). Cada campo no SEU
  // campo (migração 1750000207) — fallback ao legado "rules" só quando
  // salesRules vazio; handoff vai no bloco próprio, nunca mesclado.
  let persona = ''
  try {
    const cfgRec = $app.findFirstRecordByFilter('ai_agent_configs', 'companyId = {:c}', {
      c: companyId,
    })
    if (cfgRec) {
      const parts = []
      const agentName = cfgRec.getString('agentName') || ''
      const tone = cfgRec.getString('tone') || ''
      let salesRules = cfgRec.getString('salesRules') || ''
      if (!salesRules.trim()) salesRules = cfgRec.getString('rules') || ''
      const handoffRules = cfgRec.getString('handoffRules') || ''
      const knowledge = cfgRec.getString('knowledge') || ''
      if (agentName)
        parts.push(
          'Você atende pelo nome ' +
            agentName +
            '. Você NÃO deve se apresentar como atendente/vendedora da HEST — a apresentação deve respeitar as instruções desta persona.',
        )
      if (tone) parts.push('Estilo de conversa: ' + tone)
      if (salesRules) parts.push('Regras de venda: ' + salesRules)
      if (handoffRules)
        parts.push(
          'Regras de transferência para atendimento humano (quando aplicar, transfira a conversa para um atendente humano): ' +
            handoffRules,
        )
      if (knowledge) parts.push('Base de conhecimento dos produtos:\n' + knowledge)
      persona = parts.join('\n\n')
    }
  } catch (err) {
    console.error('[ai] falha carregando config do agente:', String(err))
  }

  // Persona longa (>5000): knowledge vira MEMÓRIA RAG do agente e o
  // system leva o resto (nome/tom/regras/handoff), truncado a 5000 só
  // se ainda exceder — nunca corta o que está salvo no banco.
  let sentSystem = persona
  let memoryUsed = false
  let systemTruncated = false
  if (persona.length > 5000) {
    memoryUsed = true
    try {
      $ai.agent('ma-vendedor-hest').putMemories([{ type: 'text', payload: { text: persona } }])
    } catch (memErr) {
      console.error('[ai] falha ao salvar persona na memória do agente:', String(memErr))
      memoryUsed = false
    }
    const knowledgeStart = persona.indexOf('Base de conhecimento dos produtos:\n')
    sentSystem = knowledgeStart > 0 ? persona.slice(0, knowledgeStart).trim() : persona
    if (sentSystem.length > 5000) {
      sentSystem = sentSystem.slice(0, 5000)
      systemTruncated = true
    }
  }

  // Padrão oficial do skip-agents: user_id REAL (o usuário logado) e
  // conversation_id da conversa nativa (nova quando o frontend não manda um).
  let answer = ''
  let conversationId = ''
  try {
    const conv = $ai.agent('ma-vendedor-hest').getOrCreateConversation({
      user_id: auth.id,
      id: String(body.conversationId || '') || null,
    })
    const result = $ai.agent('ma-vendedor-hest').chat({
      user_id: auth.id,
      conversation_id: conv.id,
      message: message,
      system: sentSystem || undefined,
    })
    answer = String((result && result.content) || '').trim()
    conversationId = String((result && result.conversation_id) || '') || conv.id
  } catch (err) {
    if (
      err instanceof SkipAiConfigError ||
      (err instanceof SkipAiError && (err.status || 500) >= 500)
    ) {
      return e.json(503, { error: 'IA temporariamente indisponível. Tente novamente.' })
    }
    return e.json(502, { error: 'O agente de IA não respondeu: ' + String(err) })
  }
  if (!answer) {
    return e.json(502, { error: 'O agente de IA retornou uma resposta vazia.' })
  }

  console.log(
    '[ai/agent/chat] persona: total=' +
      persona.length +
      ' systemEnv=' +
      sentSystem.length +
      ' memoria=' +
      memoryUsed +
      ' truncado=' +
      systemTruncated,
  )

  return e.json(200, {
    reply: answer,
    conversationId: conversationId,
    personaInfo: {
      total: persona.length,
      systemSent: sentSystem.length,
      memoryUsed: memoryUsed,
      truncated: systemTruncated,
    },
  })
})

// -------------------------------- resposta manual do atendente (Graph API real)
routerAdd('POST', '/backend/v1/whatsapp/conversations/{id}/reply', (e) => {
  const auth = e.auth
  if (!auth) return e.json(401, { error: 'Não autenticado.' })
  try {
    console.log(
      '[reply] entrada:',
      e.request.method,
      e.request.url.path,
      'auth=' + String(!!e.auth),
    )
  } catch (logErr) {
    console.warn('[reply] log de entrada falhou:', String(logErr))
  }

  const role = auth.get('role') || ''
  if (
    role !== 'superadmin' &&
    role !== 'company_admin' &&
    role !== 'attendant' &&
    role !== 'support_supervisor'
  ) {
    return e.json(403, { error: 'Sem permissão para responder atendimentos.' })
  }

  let conv
  try {
    conv = $app.findRecordById('wa_conversations', e.request.pathValue('id'))
  } catch {
    return e.json(404, { error: 'Conversa não encontrada.' })
  }
  if (role !== 'superadmin' && conv.get('companyId') !== auth.get('companyId')) {
    return e.json(403, { error: 'Conversa pertence a outra empresa.' })
  }

  const body = Object.assign({ text: '' }, (e.requestInfo() && e.requestInfo().body) || {})
  const text = String(body.text || '').trim()
  if (!text) return e.json(400, { error: 'Digite a mensagem para o cliente.' })

  const companyId = String(conv.get('companyId') || '')

  let integ
  try {
    integ = $app.findFirstRecordByFilter(
      'integrations',
      "companyId = {:c} && provider = 'whatsapp_cloud'",
      { c: companyId },
    )
  } catch {
    return e.json(400, { error: 'Integração WhatsApp Cloud API não encontrada para esta empresa.' })
  }

  let accessToken = ''
  let phoneNumberId = ''
  try {
    const credRec = $app.findFirstRecordByFilter('integration_credentials', 'integration = {:i}', {
      i: integ.id,
    })
    // encryptedPayload é campo json: ler com getString + JSON.parse.
    let cipherReply = String(credRec.getString('encryptedPayload') || '')
    try {
      const parsedReply = JSON.parse(cipherReply)
      if (typeof parsedReply === 'string' && parsedReply) cipherReply = parsedReply
    } catch (_) {}
    // Decrypt resiliente: env fixa primeiro, derivada como fallback.
    const envKeyR = $os.getenv('MA_ENCRYPTION_KEY') || ''
    const derKeyR = $security.hs256('ma-enc', $app.settings().meta.appName + '::ma').slice(0, 32)
    let plainR = ''
    if (envKeyR.length === 32) {
      try {
        plainR = $security.decrypt(cipherReply, envKeyR)
      } catch (_) {}
    }
    if (!plainR) plainR = $security.decrypt(cipherReply, derKeyR)
    const payload = JSON.parse(plainR)
    accessToken = String(payload.accessToken || '')
    phoneNumberId = String(payload.phoneNumberId || '')
  } catch (err) {
    return e.json(400, {
      error:
        'Credenciais não salvas. Preencha e salve o formulário antes de responder. (' +
        String(err) +
        ')',
    })
  }
  if (!accessToken || !phoneNumberId) {
    return e.json(400, {
      error: 'Token de acesso ou Phone Number ID ausentes nas credenciais salvas.',
    })
  }

  let res = null
  try {
    res = $http.send({
      url: 'https://graph.facebook.com/v23.0/' + phoneNumberId + '/messages',
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + accessToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: String(conv.get('contactPhone') || ''),
        type: 'text',
        text: { preview_url: false, body: text },
      }),
      timeout: 15,
    })
  } catch (err) {
    return e.json(502, { ok: false, error: 'Falha de rede ao chamar a Graph API: ' + String(err) })
  }

  const sent = res && res.statusCode >= 200 && res.statusCode < 300
  if (!sent) {
    let raw = ''
    try {
      raw = String(JSON.parse(res.raw).error.message || '')
    } catch {
      raw = String(res.raw || '').slice(0, 300)
    }
    return e.json(200, {
      ok: false,
      status: res.statusCode,
      error: raw || 'A Meta recusou o envio.',
    })
  }

  const rec = new Record($app.findCollectionByNameOrId('wa_messages'))
  rec.set('companyId', companyId)
  rec.set('conversation', conv.id)
  rec.set('direction', 'out')
  rec.set('senderType', 'human')
  rec.set('type', 'text')
  rec.set('body', text)
  rec.set('deliveryStatus', 'sent')
  $app.save(rec)

  conv.set('lastMessageAt', new Date().toISOString())
  conv.set('lastMessagePreview', String(text).slice(0, 200))
  $app.save(conv)

  return e.json(200, { ok: true })
})
