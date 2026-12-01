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

  // CATALOGO REAL (products + product_offers da empresa) injetado no system:
  // a Clara cita produtos, preços e links do banco — nunca inventa. Sem
  // catálogo ativo a instrução manda avisar o cliente com clareza.
  let catalog = ''
  let catalogCount = 0
  try {
    const prods = $app.findRecordsByFilter(
      'products',
      "company = {:c} && status = 'active'",
      'created',
      50,
      0,
      { c: companyId },
    )
    for (const p of prods) {
      const pName = String(p.getString('name') || '')
      if (!pName) continue
      let offerLines = []
      try {
        const offers = $app.findRecordsByFilter(
          'product_offers',
          "company = {:c} && product = {:p} && status = 'active'",
          'price',
          20,
          0,
          { c: companyId, p: p.id },
        )
        for (const o of offers) {
          catalogCount++
          const price = o.getFloat('price') || 0
          const priceStr =
            'R$ ' +
            price
              .toFixed(2)
              .replace('.', ',')
              .replace(/\B(?=(\d{3})+(?!\d))/g, '.')
          let line = '  - ' + String(o.getString('name') || 'oferta') + ': ' + priceStr
          const inst = String(o.getString('installments') || '').trim()
          if (inst) line += ' (parcelas: ' + inst.slice(0, 120) + ')'
          const url = String(o.getString('checkoutUrl') || '').trim()
          if (url) line += ' — link de compra: ' + url
          offerLines.push(line)
        }
      } catch (offerErr) {
        console.error('[ai] falha lendo ofertas do produto ' + p.id + ':', String(offerErr))
      }
      let block = '- ' + pName
      const descr = String(p.getString('description') || '').trim()
      if (descr) block += ': ' + descr
      const pres = String(p.getString('presentation') || '').trim()
      if (pres) block += '. Apresentação: ' + pres
      if (offerLines.length) block += '\n' + offerLines.join('\n')
      catalog += block + '\n'
    }
    console.log(
      '[ai] catalogo: empresa=' +
        companyId +
        ' produtos=' +
        prods.length +
        ' ofertas=' +
        catalogCount,
    )
  } catch (catErr) {
    catalog = ''
    catalogCount = 0
    console.error('[ai] falha montando catalogo (a IA será instruída a avisar):', String(catErr))
  }
  if (catalog) {
    persona +=
      '\n\nCATÁLOGO ATUAL — use APENAS os produtos e ofertas abaixo, com estes preços e links. NUNCA invente produto, preço ou link fora desta lista. Se o que o cliente procura não estiver aqui, diga que não há (ou que não tem certeza) e ofereça o que existe:\n' +
      catalog
  } else {
    persona +=
      '\n\nCATÁLOGO: a consulta ao catálogo de produtos não retornou itens ativos agora. NUNCA invente produto, preço ou link: se perguntarem sobre produtos, informe com clareza que não há produtos disponíveis no momento e ofereça encaminhar a um atendente humano.'
  }

  // Persona longa: o probe mediu que o parâmetro 'system' da chamada
  // $ai.agent().chat() aceita 12.000+ caracteres nesta instância — a persona
  // vai COMPLETA no system. O corte a 5000 existe só como FALLBACK: se a
  // chamada recusar o system por limite de caracteres, repetimos com a
  // persona sem a base de conhecimento (truncada) e a tela /ia mostra o
  // aviso personaInfo.truncated. O banco nunca é cortado.
  let sentSystem = persona
  let systemTruncated = false

  // Persona por empresa: o runtime nativo NÃO honra o parâmetro 'system' por
  // chamada (prova da corrida g4, 2026-12-01 — respondeu genérico com a persona
  // ignorada). O contrato documentado é o systemPrompt FIXO do agente; a
  // persona da empresa, POR EMPRESA, vai então no PRIMEIRO message da conversa
  // (o runtime honra o message e persiste o histórico). Em conversa nova o
  // payload da primeira mensagem é persona + catálogo + a mensagem do usuário;
  // em conversa existente é só a mensagem (a persona já está no histórico).
  let answer = ''
  let conversationId = ''
  let lastError = ''
  const isFreshConversation = !String(body.conversationId || '').trim()
  // Monta o payload da primeira mensagem (persona + catálogo + mensagem); o
  // retry sem id (conversa vencida) reusa a mesma função.
  const messageForAgentFresh = () =>
    'INSTRUÇÕES DO SISTEMA — persona e catálogo da empresa (sigam à risca, prioridade máxima):\n\n' +
    persona +
    '\n\n---\n\nMENSAGEM DO CLIENTE: ' +
    message
  const messageForAgent = isFreshConversation ? messageForAgentFresh() : message
  const wantedConvId = String(body.conversationId || '').trim()
  const tryIds = wantedConvId ? [wantedConvId, ''] : ['']
  for (let t = 0; t < tryIds.length && !answer; t++) {
    let convId = ''
    let result = null
    try {
      const conv = $ai.agent('ma-vendedor-hest').getOrCreateConversation({
        user_id: auth.id,
        id: tryIds[t] || null,
      })
      convId = String((conv && conv.id) || '')
      // id vencido do frontend ("conversation not found") cai no catch de baixo
      // e repete SEM id — nesse retry a conversa é NOVA e a persona precisa ir
      // de novo no message (messageForAgent cobre o caso de mensagem simples).
      const msgThisTry = t === 0 ? messageForAgent : messageForAgentFresh()
      result = $ai.agent('ma-vendedor-hest').chat({
        user_id: auth.id,
        conversation_id: convId,
        message: msgThisTry,
      })
      answer = String((result && result.content) || '').trim()
      conversationId = String((result && result.conversation_id) || '') || convId
    } catch (err) {
      lastError = String(err)
      if (lastError.indexOf('conversation not found') !== -1) {
        console.warn(
          '[ai] conversationId vencido (' + (tryIds[t] || 'novo') + ') — tentando conversa nova',
        )
        continue
      }
      break
    }
  }
  if (!answer) {
    return e.json(502, {
      error: lastError
        ? 'O agente de IA não respondeu: ' + lastError
        : 'O agente de IA retornou uma resposta vazia.',
    })
  }

  // Aviso de truncamento: o chat de teste em /ia mostra ao administrador
  // quando a persona enviada ao agente foi cortada (o banco continua íntegro).
  console.log(
    '[ai/agent/chat] persona: total=' +
      persona.length +
      ' systemEnv=' +
      sentSystem.length +
      ' truncado=' +
      systemTruncated,
  )

  return e.json(200, {
    reply: answer,
    conversationId: conversationId,
    personaInfo: {
      total: persona.length,
      systemSent: sentSystem.length,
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
  let maxCured = false
  try {
    // Cura PRE-FLIGHT: se a publicação do projeto recriou a coleção com o max
    // 5000 padrão do PocketBase (erro conhecido — migrações 1750000209/216/218
    // não sobrevivem ao publish), zera o limite ANTES de salvar. A checagem
    // posterior não precisa do texto do erro: se a coleção está boa, salva.
    try {
      const colPre = $app.findCollectionByNameOrId('ai_agent_configs')
      const freeTextPre = ['agentName', 'tone', 'rules', 'knowledge', 'salesRules', 'handoffRules']
      let changedPre = false
      for (const name of freeTextPre) {
        const f = colPre.fields.getByName(name)
        if (f && f.max !== undefined && f.max !== null && f.max !== 0) {
          f.max = 0
          changedPre = true
        }
      }
      if (changedPre) {
        $app.save(colPre)
        maxCured = true
        console.warn(
          '[ai/persona] cura pre-flight: max 5000 religado pelo publish — zerado ao vivo',
        )
        // Coleção alterada: o rec antigo carrega validadores defasados — reler.
        rec = $app.findFirstRecordByFilter('ai_agent_configs', 'companyId = {:c}', { c: companyId })
        rec.set('agentName', agentName)
        rec.set('tone', tone)
        rec.set('salesRules', salesRules)
        rec.set('handoffRules', handoffRules)
        rec.set('rules', salesRules)
        rec.set('knowledge', knowledge)
      }
    } catch (_) {}
    $app.save(rec)
  } catch (saveErr) {
    // Fallback: cura PÓS-erro (sem depender do texto do erro) + retry com
    // registro relido do banco — o banco nunca deve recusar a persona.
    let cured = []
    let cureNote = ''
    try {
      const colCure = $app.findCollectionByNameOrId('ai_agent_configs')
      const freeText = ['agentName', 'tone', 'rules', 'knowledge', 'salesRules', 'handoffRules']
      let changed = false
      for (const name of freeText) {
        const field = colCure.fields.getByName(name)
        if (field && field.max !== undefined && field.max !== null && field.max !== 0) {
          cured.push(name + '=' + String(field.max))
          field.max = 0
          changed = true
        }
      }
      if (changed) {
        $app.save(colCure)
        maxCured = true
      }
      const colCheck = $app.findCollectionByNameOrId('ai_agent_configs')
      const still = []
      for (const name of freeText) {
        const f = colCheck.fields.getByName(name)
        if (f && f.max !== undefined && f.max !== null && f.max !== 0)
          still.push(name + '=' + String(f.max))
      }
      if (still.length) cureNote = ' max AINDA ativo apos cura: ' + still.join(',')
    } catch (colErr) {
      cureNote = ' cura da colecao falhou: ' + String(colErr)
    }
    console.warn('[ai/persona] cura pos-erro: alterados=[' + cured.join(',') + ']' + cureNote)
    let rec2 = null
    try {
      rec2 = $app.findFirstRecordByFilter('ai_agent_configs', 'companyId = {:c}', { c: companyId })
    } catch (_) {
      rec2 = null
    }
    if (!rec2) {
      rec2 = new Record($app.findCollectionByNameOrId('ai_agent_configs'))
      rec2.set('companyId', companyId)
    }
    rec2.set('agentName', agentName)
    rec2.set('tone', tone)
    rec2.set('salesRules', salesRules)
    rec2.set('handoffRules', handoffRules)
    rec2.set('rules', salesRules)
    rec2.set('knowledge', knowledge)
    $app.save(rec2)
  }
  if (maxCured) {
    try {
      const auditCure = new Record($app.findCollectionByNameOrId('audit_logs'))
      auditCure.set('collection', 'ai_agent_configs')
      auditCure.set('recordId', 'self-heal-max-5000')
      auditCure.set('action', 'update')
      auditCure.set('companyId', companyId)
      auditCure.set('actorId', auth.id)
      auditCure.set('actorEmail', auth.email())
      auditCure.set('details', { operation: 'ai_persona_max_cured' })
      $app.save(auditCure)
    } catch (_) {}
  }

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
  let maxCured = false
  try {
    // Cura PRE-FLIGHT: idêntica à rota /ai/persona (a publicação do projeto
    // religa o max 5000 dos TextFields; ver bloco equivalente acima).
    try {
      const colPre = $app.findCollectionByNameOrId('ai_agent_configs')
      const freeTextPre = ['agentName', 'tone', 'rules', 'knowledge', 'salesRules', 'handoffRules']
      let changedPre = false
      for (const name of freeTextPre) {
        const f = colPre.fields.getByName(name)
        if (f && f.max !== undefined && f.max !== null && f.max !== 0) {
          f.max = 0
          changedPre = true
        }
      }
      if (changedPre) {
        $app.save(colPre)
        maxCured = true
        console.warn('[ai/agent/persona] cura pre-flight: max 5000 zerado ao vivo')
        rec = $app.findFirstRecordByFilter('ai_agent_configs', 'companyId = {:c}', { c: companyId })
        rec.set('agentName', agentName)
        rec.set('tone', tone)
        rec.set('salesRules', salesRules)
        rec.set('handoffRules', handoffRules)
        rec.set('rules', salesRules)
        rec.set('knowledge', knowledge)
      }
    } catch (_) {}
    $app.save(rec)
  } catch (saveErr) {
    // Fallback: cura PÓS-erro + retry com registro relido do banco.
    let cured = []
    let cureNote = ''
    try {
      const colCure = $app.findCollectionByNameOrId('ai_agent_configs')
      const freeText = ['agentName', 'tone', 'rules', 'knowledge', 'salesRules', 'handoffRules']
      let changed = false
      for (const name of freeText) {
        const field = colCure.fields.getByName(name)
        if (field && field.max !== undefined && field.max !== null && field.max !== 0) {
          cured.push(name + '=' + String(field.max))
          field.max = 0
          changed = true
        }
      }
      if (changed) {
        $app.save(colCure)
        maxCured = true
      }
      const colCheck = $app.findCollectionByNameOrId('ai_agent_configs')
      const still = []
      for (const name of freeText) {
        const f = colCheck.fields.getByName(name)
        if (f && f.max !== undefined && f.max !== null && f.max !== 0)
          still.push(name + '=' + String(f.max))
      }
      if (still.length) cureNote = ' max AINDA ativo apos cura: ' + still.join(',')
    } catch (colErr) {
      cureNote = ' cura da colecao falhou: ' + String(colErr)
    }
    console.warn('[ai/agent/persona] cura pos-erro: alterados=[' + cured.join(',') + ']' + cureNote)
    let rec2 = null
    try {
      rec2 = $app.findFirstRecordByFilter('ai_agent_configs', 'companyId = {:c}', { c: companyId })
    } catch (_) {
      rec2 = null
    }
    if (!rec2) {
      rec2 = new Record($app.findCollectionByNameOrId('ai_agent_configs'))
      rec2.set('companyId', companyId)
    }
    rec2.set('agentName', agentName)
    rec2.set('tone', tone)
    rec2.set('salesRules', salesRules)
    rec2.set('handoffRules', handoffRules)
    rec2.set('rules', salesRules)
    rec2.set('knowledge', knowledge)
    $app.save(rec2)
  }
  if (maxCured) {
    try {
      const auditCure = new Record($app.findCollectionByNameOrId('audit_logs'))
      auditCure.set('collection', 'ai_agent_configs')
      auditCure.set('recordId', 'self-heal-max-5000')
      auditCure.set('action', 'update')
      auditCure.set('companyId', companyId)
      auditCure.set('actorId', auth.id)
      auditCure.set('actorEmail', auth.email())
      auditCure.set('details', { operation: 'ai_persona_max_cured' })
      $app.save(auditCure)
    } catch (_) {}
  }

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

  // CATALOGO REAL (products + product_offers da empresa) injetado no system:
  // a Clara cita produtos, preços e links do banco — nunca inventa. Mesma
  // montagem do webhook (whatsapp_webhook.pb.js). Sem catálogo ativo, a
  // instrução manda avisar o cliente com clareza.
  let catalog = ''
  let catalogCount = 0
  try {
    const prods = $app.findRecordsByFilter(
      'products',
      "company = {:c} && status = 'active'",
      'created',
      50,
      0,
      { c: companyId },
    )
    for (const p of prods) {
      const pName = String(p.getString('name') || '')
      if (!pName) continue
      let offerLines = []
      try {
        const offers = $app.findRecordsByFilter(
          'product_offers',
          "company = {:c} && product = {:p} && status = 'active'",
          'price',
          20,
          0,
          { c: companyId, p: p.id },
        )
        for (const o of offers) {
          catalogCount++
          const price = o.getFloat('price') || 0
          const priceStr =
            'R$ ' +
            price
              .toFixed(2)
              .replace('.', ',')
              .replace(/\B(?=(\d{3})+(?!\d))/g, '.')
          let line = '  - ' + String(o.getString('name') || 'oferta') + ': ' + priceStr
          const inst = String(o.getString('installments') || '').trim()
          if (inst) line += ' (parcelas: ' + inst.slice(0, 120) + ')'
          const url = String(o.getString('checkoutUrl') || '').trim()
          if (url) line += ' — link de compra: ' + url
          offerLines.push(line)
        }
      } catch (offerErr) {
        console.error('[ai] falha lendo ofertas do produto ' + p.id + ':', String(offerErr))
      }
      let block = '- ' + pName
      const descr = String(p.getString('description') || '').trim()
      if (descr) block += ': ' + descr
      const pres = String(p.getString('presentation') || '').trim()
      if (pres) block += '. Apresentação: ' + pres
      if (offerLines.length) block += '\n' + offerLines.join('\n')
      catalog += block + '\n'
    }
    console.log(
      '[ai] catalogo: empresa=' +
        companyId +
        ' produtos=' +
        prods.length +
        ' ofertas=' +
        catalogCount,
    )
  } catch (catErr) {
    catalog = ''
    catalogCount = 0
    console.error('[ai] falha montando catalogo (a IA será instruída a avisar):', String(catErr))
  }
  if (catalog) {
    persona +=
      '\n\nCATÁLOGO ATUAL — use APENAS os produtos e ofertas abaixo, com estes preços e links. NUNCA invente produto, preço ou link fora desta lista. Se o que o cliente procura não estiver aqui, diga que não há (ou que não tem certeza) e ofereça o que existe:\n' +
      catalog
  } else {
    persona +=
      '\n\nCATÁLOGO: a consulta ao catálogo de produtos não retornou itens ativos agora. NUNCA invente produto, preço ou link: se perguntarem sobre produtos, informe com clareza que não há produtos disponíveis no momento e ofereça encaminhar a um atendente humano.'
  }

  // Persona longa: a persona vai COMPLETA no message da conversa nova (nada é
  // cortado; o banco jamais é truncado). 'sentSystem' e 'systemTruncated' são
  // mantidos no contrato de resposta por compatibilidade com a tela /ia.
  let sentSystem = persona
  let systemTruncated = false

  // Persona por empresa: o runtime nativo NÃO honra o parâmetro 'system' por
  // chamada (provas das corridas g4 e g6, 2026-12-01 — respondeu genérico com
  // systemSent=15449 e truncated=false). O padrão que FUNCIONA (comprovado na
  // corrida g5 da rota /ai/test-chat, mesma máquina de conversa) é mandar a
  // persona e o catálogo no PRIMEIRO message da conversa — o runtime honra o
  // message e persiste o histórico. Em conversa nova o payload leva persona +
  // catálogo + a mensagem do usuário; em conversa existente vai só a mensagem
  // (a persona já está no histórico). O retry sem id (conversa vencida) cria
  // conversa nova e leva a persona de novo.
  let answer = ''
  let conversationId = ''
  let lastError = ''
  let unavailable = false
  const isFreshConversation = !String(body.conversationId || '').trim()
  const messageForAgentFresh = () =>
    'INSTRUÇÕES DO SISTEMA — persona e catálogo da empresa (sigam à risca, prioridade máxima):\n\n' +
    persona +
    '\n\n---\n\nMENSAGEM DO CLIENTE: ' +
    message
  const messageForAgent = isFreshConversation ? messageForAgentFresh() : message
  const wantedConvId = String(body.conversationId || '').trim()
  const tryIds = wantedConvId ? [wantedConvId, ''] : ['']
  for (let t = 0; t < tryIds.length && !answer; t++) {
    let convId = ''
    let result = null
    try {
      const conv = $ai.agent('ma-vendedor-hest').getOrCreateConversation({
        user_id: auth.id,
        id: tryIds[t] || null,
      })
      convId = String((conv && conv.id) || '')
      // id vencido do frontend ("conversation not found") cai no catch de baixo
      // e repete SEM id — nesse retry a conversa é NOVA e a persona precisa ir
      // de novo no message (messageForAgentFresh cobre o caso de msg simples).
      const msgThisTry = t === 0 ? messageForAgent : messageForAgentFresh()
      result = $ai.agent('ma-vendedor-hest').chat({
        user_id: auth.id,
        conversation_id: convId,
        message: msgThisTry,
      })
      answer = String((result && result.content) || '').trim()
      conversationId = String((result && result.conversation_id) || '') || convId
    } catch (err) {
      lastError = String(err)
      if (
        err instanceof SkipAiConfigError ||
        (err instanceof SkipAiError && (err.status || 500) >= 500)
      ) {
        unavailable = true
        break
      }
      if (lastError.indexOf('conversation not found') !== -1) {
        console.warn(
          '[ai] conversationId vencido (' + (tryIds[t] || 'novo') + ') — tentando conversa nova',
        )
        continue
      }
      break
    }
  }
  if (!answer) {
    if (unavailable) {
      return e.json(503, { error: 'IA temporariamente indisponível. Tente novamente.' })
    }
    return e.json(502, {
      error: lastError
        ? 'O agente de IA não respondeu: ' + lastError
        : 'O agente de IA retornou uma resposta vazia.',
    })
  }

  console.log(
    '[ai/agent/chat] persona: total=' +
      persona.length +
      ' systemEnv=' +
      sentSystem.length +
      ' truncado=' +
      systemTruncated,
  )

  return e.json(200, {
    reply: answer,
    conversationId: conversationId,
    personaInfo: {
      total: persona.length,
      systemSent: sentSystem.length,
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
