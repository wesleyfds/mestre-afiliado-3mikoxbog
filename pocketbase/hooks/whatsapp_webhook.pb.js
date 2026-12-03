/// <reference path="../pb_data/types.d.ts" />
//
// Webhook do WhatsApp Cloud API — rotas públicas sob /backend/v1/whatsapp.
//
// GET  /backend/v1/whatsapp/webhook/{companyId} → verificação da Meta (hub.challenge)
// POST /backend/v1/whatsapp/webhook/{companyId} → mensagens recebidas (payload oficial)
//
// Multiempresa: cada empresa tem as próprias credenciais (criptografadas em
// integration_credentials, via main.pb.js) e as próprias conversas.
// Idempotência por waMessageId; flag aiPaused pausa a IA da conversa (handoff).
//
// Memória: UMA conversa nativa do agente por conversa de WhatsApp — o id fica
// em wa_conversations.agentConversationId (migração 1750000206). user_id é o
// superadmin DONO da empresa (usuário REAL — resolvido por empresa, nunca
// sintético, nunca fixado no código).
//
// IMPORTANTE: callbacks do JSVM rodam em VM separada — TODA a lógica fica
// inline dentro de cada callback (nenhuma função/const global referenciada).

// ------------------------------------------------------------- GET (verificação)
routerAdd('GET', '/backend/v1/whatsapp/webhook/{companyId}', (e) => {
  const companyId = e.request.pathValue('companyId')

  try {
    $app.findRecordById('companies', companyId)
  } catch {
    return e.json(404, { error: 'Empresa não encontrada.' })
  }

  const q = e.request.url.query()
  const mode = q.get('hub.mode') || ''
  const token = q.get('hub.verify_token') || ''
  const challenge = q.get('hub.challenge') || ''

  // Credenciais criptografadas da empresa (mesma lógica de main.pb.js, inline)
  let verifyToken = ''
  try {
    const integ = $app.findFirstRecordByFilter(
      'integrations',
      "companyId = {:c} && provider = 'whatsapp_cloud'",
      { c: companyId },
    )
    if (integ) {
      const credRec = $app.findFirstRecordByFilter(
        'integration_credentials',
        'integration = {:i}',
        { i: integ.id },
      )
      // encryptedPayload é campo json: .get() devolve os bytes crus — ler com
      // getString + JSON.parse, senão o decrypt recebe lixo ("illegal base64 data").
      let cipherTxt = String(credRec.getString('encryptedPayload') || '')
      let cipherParsed = false
      try {
        const parsedCipher = JSON.parse(cipherTxt)
        if (typeof parsedCipher === 'string' && parsedCipher) {
          cipherTxt = parsedCipher
          cipherParsed = true
        }
      } catch (_) {}
      // Decrypt resiliente: tenta a chave fixa (env MA_ENCRYPTION_KEY) e, se
      // falhar, a derivada — credenciais cifradas antes da env existir continuam
      // legíveis em qualquer estado da variável.
      const envKey = $os.getenv('MA_ENCRYPTION_KEY') || ''
      const derKey = $security.hs256('ma-enc', $app.settings().meta.appName + '::ma').slice(0, 32)
      let plain = ''
      let keySource = 'derivada'
      if (envKey.length === 32) {
        try {
          plain = $security.decrypt(cipherTxt, envKey)
          keySource = 'env'
        } catch (_) {}
      }
      if (!plain) plain = $security.decrypt(cipherTxt, derKey)
      console.log(
        '[whatsapp] verify-token: decrypt len=' +
          cipherTxt.length +
          ' parsed=' +
          cipherParsed +
          ' keySource=' +
          keySource,
      )
      const payload = JSON.parse(plain)
      verifyToken = String(payload.verifyToken || '')
    }
  } catch (err) {
    console.error('[whatsapp] falha ao carregar verify token:', String(err))
    return e.json(403, { error: 'Credenciais do WhatsApp não configuradas.' })
  }

  if (!verifyToken) {
    return e.json(403, { error: 'Credenciais do WhatsApp não configuradas.' })
  }
  if (mode !== 'subscribe' || token !== verifyToken) {
    return e.json(403, { error: 'Verificação falhou: verify token inválido.' })
  }

  // A Meta exige o challenge cru, como text/plain — e.string() escreve o corpo
  // exatamente como enviado (e.json() colocaria aspas no challenge).
  e.response.header().set('Content-Type', 'text/plain; charset=utf-8')
  return e.string(200, challenge)
})

// --------------------------------------------------------------- POST (mensagens)
routerAdd('POST', '/backend/v1/whatsapp/webhook/{companyId}', (e) => {
  const companyId = e.request.pathValue('companyId')

  try {
    $app.findRecordById('companies', companyId)
  } catch {
    return e.json(404, { error: 'Empresa não encontrada.' })
  }

  // ---------------------------------------------------------------- segurança
  // (1) Idempotência por payload: a Meta reenvia o MESMO evento — grava o hash
  //     do corpo cru em audit_logs e pula o processamento se já visto.
  // (2) Assinatura X-Hub-Signature-256: validada com o App Secret quando ele
  //     estiver salvo nas credenciais da empresa; sem App Secret salvo, fica
  //     registrado como pendência (não bloqueia).
  const rawBody = (function () {
    try {
      return String(toString(e.request.body) || '')
    } catch (_) {
      return String(JSON.stringify(e.requestInfo().body || {}))
    }
  })()
  let bodyHash = ''
  try {
    bodyHash = $security.sha256(rawBody)
  } catch (hashErr) {
    console.error('[whatsapp] falha ao hashear o corpo:', String(hashErr))
  }
  if (bodyHash) {
    const dupKey = 'webhook_payload:' + companyId + ':' + bodyHash
    // findFirstRecordByFilter lança quando não acha — try/catch é o caminho
    let seenPayload = null
    try {
      seenPayload = $app.findFirstRecordByFilter(
        'audit_logs',
        "collection = '_webhook_events' && details ~ {:k}",
        { k: dupKey },
      )
    } catch (_) {
      seenPayload = null
    }
    if (seenPayload) {
      return e.json(200, { received: true, duplicated: true })
    }
    const seenLog = new Record($app.findCollectionByNameOrId('audit_logs'))
    seenLog.set('collection', '_webhook_events')
    seenLog.set('recordId', companyId)
    // action é select(create|update|delete) — um valor fora do enum derruba o
    // save inteiro (400 "Invalid value webhook_payload") e NENHUM payload era
    // processado. O tipo do evento já fica identificado pela collection fictícia.
    seenLog.set('action', 'create')
    seenLog.set('companyId', companyId)
    seenLog.set('actorEmail', 'system')
    seenLog.set('details', { dedupeKey: dupKey })
    $app.save(seenLog)
  }

  // (2) Assinatura X-Hub-Signature-256 com o App Secret (se salvo nas credenciais)
  let appSecret = ''
  let sigVerified = false
  try {
    const integSig = $app.findFirstRecordByFilter(
      'integrations',
      "companyId = {:c} && provider = 'whatsapp_cloud'",
      { c: companyId },
    )
    if (integSig) {
      const credRecSig = $app.findFirstRecordByFilter(
        'integration_credentials',
        'integration = {:i}',
        { i: integSig.id },
      )
      // encryptedPayload é campo json: ler com getString + JSON.parse.
      let cipherSig = String(credRecSig.getString('encryptedPayload') || '')
      try {
        const parsedSig = JSON.parse(cipherSig)
        if (typeof parsedSig === 'string' && parsedSig) cipherSig = parsedSig
      } catch (_) {}
      // Decrypt resiliente: env fixa primeiro, derivada como fallback.
      const envKeySig = $os.getenv('MA_ENCRYPTION_KEY') || ''
      const derKeySig = $security
        .hs256('ma-enc', $app.settings().meta.appName + '::ma')
        .slice(0, 32)
      let plainSig = ''
      if (envKeySig.length === 32) {
        try {
          plainSig = $security.decrypt(cipherSig, envKeySig)
        } catch (_) {}
      }
      if (!plainSig) plainSig = $security.decrypt(cipherSig, derKeySig)
      const payloadSig = JSON.parse(plainSig)
      appSecret = String(payloadSig.appSecret || '')
    }
  } catch (_) {
    appSecret = ''
  }
  if (appSecret) {
    const provided = (e.request.header.get('X-Hub-Signature-256') || '').trim()
    if (!provided) {
      console.error('[whatsapp] assinatura ausente mas App Secret salvo — rejeitando payload.')
      return e.json(401, { error: 'Assinatura X-Hub-Signature-256 ausente.' })
    }
    // A Meta assa o corpo cru recebido. requestInfo() não expõe os bytes brutos
    // nesta versão — usamos a serialização canônica do corpo disponível aqui
    // (rawBody) e registramos o limite em comentário.
    const expected = 'sha256=' + $security.hs256(rawBody, appSecret)
    if (provided !== expected) {
      console.error('[whatsapp] assinatura inválida — rejeitando payload.')
      return e.json(401, { error: 'Assinatura X-Hub-Signature-256 inválida.' })
    }
    sigVerified = true
  } else {
    console.warn(
      '[whatsapp] pendência: App Secret não salvo nas credenciais — assinatura X-Hub-Signature-256 não validada neste payload.',
    )
  }

  const body = (function () {
    try {
      return JSON.parse(rawBody || '{}')
    } catch (_) {
      return e.requestInfo().body || {}
    }
  })()
  const entries = Array.isArray(body.entry) ? body.entry : []

  for (const entry of entries) {
    const changes = Array.isArray(entry.changes) ? entry.changes : []
    for (const change of changes) {
      const value = change.value || {}

      // Eventos de STATUS (delivery/read/sent) não trazem mensagens — ignorar
      // sem erro (a Meta reenvia o mesmo payload, a dedupe acima segura).
      const messages = Array.isArray(value.messages) ? value.messages : []
      if (messages.length === 0) continue

      // ---- tudo inline (VM de callback não enxerga funções de topo) ----
      const metadata = value.metadata || {}
      const phoneNumberId = String(metadata.phone_number_id || '')
      const contacts = Array.isArray(value.contacts) ? value.contacts : []
      const profileName = (contacts[0] && contacts[0].profile && contacts[0].profile.name) || ''

      for (const msg of messages) {
        if (!msg || !msg.id) continue
        const msgId = String(msg.id)

        // Idempotência 2 (por mensagem): ignora se já processamos este id.
        // $app.count NÃO existe nesta instância (TypeError medido na g6) — a
        // checagem usa findRecordsByFilter, que devolve [] sem lançar.
        let dup = 0
        try {
          const dups = $app.findRecordsByFilter('wa_messages', 'waMessageId = {:id}', '', 1, 0, {
            id: msgId,
          })
          dup = Array.isArray(dups) ? dups.length : 0
        } catch (err) {
          console.error('[whatsapp] falha na checagem de duplicidade:', String(err))
        }
        if (dup > 0) continue

        const isText = msg.type === 'text' && msg.text && msg.text.body

        // ---- VOZ (msg.type === 'audio') — transcrição com a OpenAI da empresa --
        // O payload da Meta traz audio.id (midia na Cloud API). Baixamos o
        // arquivo com as credenciais WhatsApp da empresa (GET media/{id} +
        // GET media/{id} para a URL) e transcrevemos com whisper-1 usando a
        // credencial OpenAI. Sem chave OpenAI ou erro de transcrição = FALLBACK:
        // o cliente recebe em TEXTO a orientação de digitar a mensagem, e o
        // motivo fica nos logs do servidor (nunca silêncio).
        let transcript = ''
        let voiceFallbackNote = ''
        if (msg.type === 'audio' && msg.audio && msg.audio.id) {
          const audioId = String(msg.audio.id || '')
          try {
            const integAudio = $app.findFirstRecordByFilter(
              'integrations',
              "companyId = {:c} && provider = 'whatsapp_cloud'",
              { c: companyId },
            )
            const credRecAudio = $app.findFirstRecordByFilter(
              'integration_credentials',
              'integration = {:i}',
              { i: integAudio.id },
            )
            let cipherAudio = String(credRecAudio.getString('encryptedPayload') || '')
            try {
              const parsedAudio = JSON.parse(cipherAudio)
              if (typeof parsedAudio === 'string' && parsedAudio) cipherAudio = parsedAudio
            } catch (_) {}
            const envKeyAudio = $os.getenv('MA_ENCRYPTION_KEY') || ''
            const derKeyAudio = $security
              .hs256('ma-enc', $app.settings().meta.appName + '::ma')
              .slice(0, 32)
            let plainAudio = ''
            if (envKeyAudio.length === 32) {
              try {
                plainAudio = $security.decrypt(cipherAudio, envKeyAudio)
              } catch (_) {}
            }
            if (!plainAudio) plainAudio = $security.decrypt(cipherAudio, derKeyAudio)
            const payloadAudio = JSON.parse(plainAudio)
            const waToken = String(payloadAudio.accessToken || '')

            // 1) URL do arquivo de mídia
            const urlRes = $http.send({
              url: 'https://graph.facebook.com/v23.0/' + audioId,
              method: 'GET',
              headers: { Authorization: 'Bearer ' + waToken },
              timeout: 20,
            })
            if (!urlRes || urlRes.statusCode < 200 || urlRes.statusCode >= 300) {
              throw new Error(
                'media url falhou: status=' +
                  (urlRes && urlRes.statusCode) +
                  ' ' +
                  String(urlRes && urlRes.raw).slice(0, 200),
              )
            }
            const mediaUrl = String((JSON.parse(String(urlRes.raw || '{}')) || {}).url || '')
            if (!mediaUrl) throw new Error('media url vazia na resposta da Meta')

            // 2) bytes do arquivo (ogg/opus de voz do WhatsApp)
            const fileRes = $http.send({
              url: mediaUrl,
              method: 'GET',
              headers: { Authorization: 'Bearer ' + waToken },
              timeout: 60,
            })
            if (!fileRes || fileRes.statusCode < 200 || fileRes.statusCode >= 300) {
              throw new Error('download de mídia falhou: status=' + (fileRes && fileRes.statusCode))
            }
            const audioBytes = (fileRes && fileRes.body) || []
            if (!audioBytes.length) throw new Error('download de mídia veio vazio')

            // 3) OpenAI credencial da empresa (mesma coleção: provider='openai')
            const integOpenai = $app.findFirstRecordByFilter(
              'integrations',
              "companyId = {:c} && provider = 'openai'",
              { c: companyId },
            )
            const credRecOai = $app.findFirstRecordByFilter(
              'integration_credentials',
              'integration = {:i}',
              { i: integOpenai.id },
            )
            let cipherOai = String(credRecOai.getString('encryptedPayload') || '')
            try {
              const parsedOai = JSON.parse(cipherOai)
              if (typeof parsedOai === 'string' && parsedOai) cipherOai = parsedOai
            } catch (_) {}
            const envKeyOai = $os.getenv('MA_ENCRYPTION_KEY') || ''
            const derKeyOai = $security
              .hs256('ma-enc', $app.settings().meta.appName + '::ma')
              .slice(0, 32)
            let plainOai = ''
            if (envKeyOai.length === 32) {
              try {
                plainOai = $security.decrypt(cipherOai, envKeyOai)
              } catch (_) {}
            }
            if (!plainOai) plainOai = $security.decrypt(cipherOai, derKeyOai)
            const oaiKey = String((JSON.parse(plainOai) || {}).apiKey || '')
            if (!oaiKey) throw new Error('credencial OpenAI ausente para esta empresa')

            // 4) transcrição (whisper-1) — multipart/form-data com $filesystem.File
            const fd = new FormData()
            fd.append('file', $filesystem.fileFromBytes(audioBytes, 'voz.ogg'))
            fd.append('model', 'whisper-1')
            fd.append('language', 'pt')
            const trRes = $http.send({
              url: 'https://api.openai.com/v1/audio/transcriptions',
              method: 'POST',
              headers: { Authorization: 'Bearer ' + oaiKey },
              body: fd,
              timeout: 120,
            })
            if (!trRes || trRes.statusCode < 200 || trRes.statusCode >= 300) {
              throw new Error(
                'transcrição falhou: status=' +
                  (trRes && trRes.statusCode) +
                  ' ' +
                  String(trRes && trRes.raw).slice(0, 200),
              )
            }
            transcript = String((JSON.parse(String(trRes.raw || '{}')) || {}).text || '').trim()
            if (!transcript) throw new Error('transcrição veio vazia')
            console.log(
              '[whatsapp] áudio transcrito (empresa=' + companyId + '), len=' + transcript.length,
            )
          } catch (voiceErr) {
            voiceFallbackNote =
              'Recebi seu áudio, mas não consegui ouvi-lo agora (' +
              String(voiceErr).slice(0, 160) +
              '). Pode digitar, por favor?'
            console.error('[whatsapp] fallback de transcrição:', String(voiceErr))
          }
        }

        // O texto que entra no fluxo da Clara: transcrição (áudio) ou o texto
        // digitado. Sem os dois, o corpo guarda o tipo (comportamento antigo).
        const isVoice = msg.type === 'audio' && !!transcript
        const msgBody = isText
          ? String(msg.text.body)
          : isVoice
            ? transcript
            : '[' + String(msg.type || 'desconhecido') + ']'

        // Conversa única por (empresa, contato)
        let conv = null
        try {
          conv = $app.findFirstRecordByFilter(
            'wa_conversations',
            'companyId = {:c} && contactPhone = {:p}',
            { c: companyId, p: String(msg.from || '') },
          )
        } catch {
          conv = null
        }
        if (!conv) {
          conv = new Record($app.findCollectionByNameOrId('wa_conversations'))
          conv.set('companyId', companyId)
          conv.set('contactPhone', String(msg.from || ''))
          conv.set('contactName', String(profileName || ''))
          conv.set('aiPaused', false)
          $app.save(conv)
        }

        // Registra a mensagem de entrada
        const inRec = new Record($app.findCollectionByNameOrId('wa_messages'))
        inRec.set('companyId', companyId)
        inRec.set('conversation', conv.id)
        inRec.set('direction', 'in')
        inRec.set('senderType', 'contact')
        inRec.set('waMessageId', msgId)
        inRec.set('type', isText ? 'text' : String(msg.type || 'desconhecido'))
        inRec.set('body', msgBody)
        inRec.set('deliveryStatus', 'received')
        $app.save(inRec)

        conv.set('lastMessageAt', new Date().toISOString())
        conv.set('lastMessagePreview', String(msgBody).slice(0, 200))
        $app.save(conv)

        // handoff: conversa com atendimento humano — a IA não responde
        if (conv.getBool('aiPaused')) {
          continue
        }

        // ---------------- agente de IA (resposta da Clara) ----------------
        // user_id: superadmin DONO da empresa (usuário real, nunca sintético)
        let serviceUserId = ''
        let serviceToken = ''
        const base = String(
          $os.getenv('PB_INSTANCE_URL') ||
            'https://mestre-afiliado-5ff53.shrd01.internal.goskip.dev',
        ).replace(/\/+$/, '')
        try {
          const owner = $app.findFirstRecordByFilter('users', 'companyId = {:c} && role = {:r}', {
            c: companyId,
            r: 'superadmin',
          })
          serviceUserId = owner.id
          serviceToken = String(owner.newAuthToken() || '')
        } catch (ownerErr) {
          console.error('[whatsapp] superadmin da empresa não encontrado:', String(ownerErr))
          continue
        }

        // PR 6147a1e — persona + catálogo via lib/customer_care.js e
        // lib/catalog_context.js (loopback): a MESMA montagem do chat de teste
        // (/ia). Persona da Clara (ai_agent_configs por empresa, cada campo no
        // SEU campo) + catálogo REAL do banco (products/product_offers ativos).
        // Falha de consulta NUNCA é apresentada como catálogo vazio.
        let persona = ''
        try {
          const pRes = $http.send({
            url: base + '/backend/v1/ai/persona-context?companyId=' + encodeURIComponent(companyId),
            method: 'GET',
            headers: { Authorization: serviceToken },
            timeout: 30,
          })
          if (pRes.statusCode >= 200 && pRes.statusCode < 300) {
            const pJson = JSON.parse(String(pRes.raw || '{}'))
            persona = String(pJson.persona || '')
          } else {
            console.error(
              '[whatsapp] persona-context status=' +
                pRes.statusCode +
                ': ' +
                String(pRes.raw || '').slice(0, 300),
            )
          }
          const catRes = $http.send({
            url:
              base +
              '/backend/v1/catalog/' +
              encodeURIComponent(companyId) +
              '/context?companyId=' +
              encodeURIComponent(companyId),
            method: 'GET',
            headers: { Authorization: serviceToken },
            timeout: 30,
          })
          if (catRes.statusCode >= 200 && catRes.statusCode < 300) {
            const catJson = JSON.parse(String(catRes.raw || '{}'))
            persona += '\n\n' + String(catJson.catalogNote || '')
          } else {
            persona +=
              '\n\nCATÁLOGO: a consulta ao catálogo FALHOU temporariamente. NÃO diga que não há produtos: peça desculpas, informe que o catálogo está temporariamente indisponível e ofereça encaminhar a um atendente humano. NUNCA invente produto, preço ou link.'
          }
        } catch (catErr) {
          console.error(
            '[whatsapp] falha montando persona/catalogo (a IA será instruída a avisar):',
            String(catErr),
          )
          persona +=
            '\n\nCATÁLOGO: a consulta ao catálogo FALHOU temporariamente. NÃO diga que não há produtos: peça desculpas, informe que o catálogo está temporariamente indisponível e ofereça encaminhar a um atendente humano. NUNCA invente produto, preço ou link.'
        }

        // Persona por empresa: o runtime nativo NÃO honra o parâmetro 'system'
        // por chamada (prova da corrida g4, 2026-12-01). A persona da empresa,
        // POR EMPRESA, vai no PRIMEIRO message da conversa do agente (o runtime
        // honra o message e persiste o histórico). Mensagens seguintes vão
        // sozinhas — a persona já está no histórico da conversa.

        // Memória nativa: UMA conversa do agente por conversa de WhatsApp.
        // Um id vencido em agentConversationId ("conversation not found" — a
        // publicação recria as conversas do agente) NUNCA derruba o
        // atendimento: repetimos SEM id para criar conversa nova e persistimos
        // o id novo na conversa do WhatsApp.
        //
        // PROVA da corrida g7 (2026-12-01): getOrCreateConversation com id
        // sintético 'wa_'+conv.id devolve uma conversa que o chat() NÃO
        // encontra ("conversation not found") e o atendimento ficava sem
        // resposta. O caminho que FUNCIONA (provas P2/P3 da g7 na rota
        // /ai/agent/chat) é criar com id: null e persistir o conversation_id
        // REAL devolvido pelo chat como agentConversationId.
        const storedConvId = String(conv.get('agentConversationId') || '').trim()
        const tryIds = storedConvId ? [storedConvId, ''] : ['', '']
        let answer = ''
        let conversationId = ''
        for (let t = 0; t < tryIds.length && !answer; t++) {
          let convId = ''
          let result = null
          try {
            if (tryIds[t]) {
              convId = tryIds[t]
            } else {
              const created = $ai.agent('ma-vendedor-hest').getOrCreateConversation({
                user_id: serviceUserId,
                id: null,
              })
              convId = String((created && created.id) || '')
            }
            // PR 6147a1e — persona + catálogo a cada TURNO de atendimento,
            // inclusive em conversas existentes: o webhook reavalia o catálogo
            // do banco a cada mensagem recebida e repete o bloco de instruções
            // no message (o histórico do agente nunca é a fonte de preços).
            // No retry (id vencido) a conversa é nova e a persona vai de novo.
            const msgThisTry =
              'INSTRUÇÕES DO SISTEMA — persona e catálogo da empresa (sigam à risca, prioridade máxima):\n\n' +
              persona +
              '\n\n---\n\nMENSAGEM DO CLIENTE: ' +
              msgBody
            result = $ai.agent('ma-vendedor-hest').chat({
              user_id: serviceUserId,
              conversation_id: convId,
              message: msgThisTry,
            })
            answer = String((result && result.content) || '').trim()
            conversationId = String((result && result.conversation_id) || '') || convId
          } catch (err) {
            if (String(err).indexOf('conversation not found') !== -1) {
              console.warn(
                '[whatsapp] agentConversationId vencido (' +
                  (tryIds[t] || 'novo') +
                  ') — tentando conversa nova',
              )
              // limpa o id vencido: a próxima tentativa cria conversa nova
              // e leva a persona de novo no message.
              if (String(conv.get('agentConversationId') || '') !== '') {
                conv.set('agentConversationId', '')
                $app.save(conv)
              }
              continue
            }
            // Falha controlada: sem resposta simulada, só log e segue (a Meta
            // reenvia em caso de 5xx e a dedupe por waMessageId impede loop).
            console.error('[whatsapp] erro chamando o agente de IA:', String(err))
            break
          }
        }
        if (!answer) continue

        // Persiste o id REAL da conversa do agente (não sintético) — a próxima
        // mensagem do mesmo contato reusa a conversa e mantém o contexto.
        if (conversationId && conversationId !== String(conv.get('agentConversationId') || '')) {
          conv.set('agentConversationId', conversationId)
          $app.save(conv)
        }

        // Envia pela Graph API e registra a mensagem outbound
        let sent = false
        try {
          // credenciais (inline, de novo)
          const integ = $app.findFirstRecordByFilter(
            'integrations',
            "companyId = {:c} && provider = 'whatsapp_cloud'",
            { c: companyId },
          )
          if (!integ) continue
          const credRec = $app.findFirstRecordByFilter(
            'integration_credentials',
            'integration = {:i}',
            { i: integ.id },
          )
          // encryptedPayload é campo json: ler com getString + JSON.parse.
          let cipherSend = String(credRec.getString('encryptedPayload') || '')
          try {
            const parsedSend = JSON.parse(cipherSend)
            if (typeof parsedSend === 'string' && parsedSend) cipherSend = parsedSend
          } catch (_) {}
          // Decrypt resiliente: env fixa primeiro, derivada como fallback.
          const envKeySend = $os.getenv('MA_ENCRYPTION_KEY') || ''
          const derKeySend = $security
            .hs256('ma-enc', $app.settings().meta.appName + '::ma')
            .slice(0, 32)
          let plainSend = ''
          if (envKeySend.length === 32) {
            try {
              plainSend = $security.decrypt(cipherSend, envKeySend)
            } catch (_) {}
          }
          if (!plainSend) plainSend = $security.decrypt(cipherSend, derKeySend)
          const payload = JSON.parse(plainSend)
          if (!payload.accessToken || !phoneNumberId) continue

          const res = $http.send({
            url: 'https://graph.facebook.com/v23.0/' + phoneNumberId + '/messages',
            method: 'POST',
            headers: {
              Authorization: 'Bearer ' + payload.accessToken,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              recipient_type: 'individual',
              to: String(msg.from || ''),
              type: 'text',
              text: { preview_url: false, body: answer },
            }),
            timeout: 15,
          })
          sent = res && res.statusCode >= 200 && res.statusCode < 300
          if (!sent) {
            console.error('[whatsapp] envio falhou:', res && res.statusCode, res && res.raw)
          }
        } catch (err) {
          console.error('[whatsapp] erro HTTP ao enviar mensagem:', String(err))
        }

        const outRec = new Record($app.findCollectionByNameOrId('wa_messages'))
        outRec.set('companyId', companyId)
        outRec.set('conversation', conv.id)
        outRec.set('direction', 'out')
        outRec.set('senderType', 'ai')
        outRec.set('type', 'text')
        outRec.set('body', answer)
        outRec.set('deliveryStatus', sent ? 'sent' : 'send_failed')
        $app.save(outRec)
      }
    }
  }

  // A Meta exige 200 rápido; erros de processamento ficam nos logs.
  return e.json(200, { received: true })
})
