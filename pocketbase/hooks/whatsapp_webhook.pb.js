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
      let key = $os.getenv('MA_ENCRYPTION_KEY') || ''
      let keySource = 'env'
      if (key.length !== 32) {
        key = $security.hs256('ma-enc', $app.settings().meta.appName + '::ma').slice(0, 32)
        keySource = 'derivada'
      }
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
      console.log(
        '[whatsapp] verify-token: decrypt len=' +
          cipherTxt.length +
          ' parsed=' +
          cipherParsed +
          ' keySource=' +
          keySource,
      )
      const plain = $security.decrypt(cipherTxt, key)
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

  // A Meta exige o challenge cru, como text/plain.
  e.response.header().set('Content-Type', 'text/plain; charset=utf-8')
  return e.json(200, challenge)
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
  const rawBody = JSON.stringify(e.requestInfo().body || {})
  let bodyHash = ''
  try {
    bodyHash = $security.sha256(rawBody)
  } catch (hashErr) {
    console.error('[whatsapp] falha ao hashear o corpo:', String(hashErr))
  }
  if (bodyHash) {
    const dupKey = 'webhook_payload:' + companyId + ':' + bodyHash
    let dupPayload = 0
    try {
      dupPayload = $app.countRecords('audit_logs') && 0 // placeholder evitado abaixo
    } catch (_) {}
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
    seenLog.set('action', 'webhook_payload')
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
      let keySig = $os.getenv('MA_ENCRYPTION_KEY') || ''
      if (keySig.length !== 32) {
        keySig = $security.hs256('ma-enc', $app.settings().meta.appName + '::ma').slice(0, 32)
      }
      // encryptedPayload é campo json: ler com getString + JSON.parse.
      let cipherSig = String(credRecSig.getString('encryptedPayload') || '')
      try {
        const parsedSig = JSON.parse(cipherSig)
        if (typeof parsedSig === 'string' && parsedSig) cipherSig = parsedSig
      } catch (_) {}
      const payloadSig = JSON.parse($security.decrypt(cipherSig, keySig))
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

  const body = e.requestInfo().body || {}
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

        // Idempotência 2 (por mensagem): ignora se já processamos este id
        let dup = 0
        try {
          dup = $app.count('wa_messages', 'waMessageId = {:id}', { id: msgId })
        } catch (err) {
          console.error('[whatsapp] falha na checagem de duplicidade:', String(err))
        }
        if (dup > 0) continue

        const isText = msg.type === 'text' && msg.text && msg.text.body
        const msgBody = isText
          ? String(msg.text.body)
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
          conv.set('contactName', profileName || '')
          conv.set('aiPaused', false)
          conv.set('lastMessageAt', new Date().toISOString())
          $app.save(conv)
        }

        // Armazena a mensagem recebida (grava o waMessageId — é a marca de
        // "processado" para a idempotência por mensagem)
        const rec = new Record($app.findCollectionByNameOrId('wa_messages'))
        rec.set('companyId', companyId)
        rec.set('conversation', conv.id)
        rec.set('direction', 'in')
        rec.set('senderType', 'contact')
        rec.set('waMessageId', msgId)
        rec.set('type', String(msg.type || 'text'))
        rec.set('body', msgBody)
        rec.set('deliveryStatus', 'received')
        $app.save(rec)

        conv.set('lastMessageAt', new Date().toISOString())
        conv.set('lastMessagePreview', String(msgBody || '').slice(0, 200))
        $app.save(conv)

        // Handoff: se a conversa está em atendimento humano, a IA não responde.
        let paused = false
        try {
          paused = conv.getBool('aiPaused')
        } catch {
          paused = false
        }
        if (paused || !isText) continue

        // ---------------- resposta do agente nativo de IA ----------------
        let cfg = { agentName: '', tone: '', rules: '', knowledge: '' }
        try {
          const cfgRec = $app.findFirstRecordByFilter('ai_agent_configs', 'companyId = {:c}', {
            c: companyId,
          })
          if (cfgRec) {
            cfg = {
              agentName: cfgRec.getString('agentName') || '',
              tone: cfgRec.getString('tone') || '',
              rules: cfgRec.getString('rules') || '',
              knowledge: cfgRec.getString('knowledge') || '',
            }
          }
        } catch (err) {
          console.error('[whatsapp] falha carregando config do agente:', String(err))
        }

        // Histórico recente para contexto (o mais antigo primeiro) — complementa
        // a memória nativa do agente (o runtime já guarda as rodadas passadas).
        const history = []
        try {
          const recent = $app.findRecordsByFilter(
            'wa_messages',
            'conversation = {:c}',
            '-created',
            12,
            0,
            { c: conv.id },
          )
          for (let i = recent.length - 1; i >= 0; i--) {
            const m = recent[i]
            history.push({
              role: m.getString('direction') === 'in' ? 'user' : 'assistant',
              content: m.getString('body'),
            })
          }
        } catch (err) {
          console.error('[whatsapp] falha carregando histórico:', String(err))
        }

        const personaParts = []
        if (cfg.agentName) personaParts.push('Seu nome é ' + cfg.agentName + '.')
        if (cfg.tone) personaParts.push('Estilo de conversa: ' + cfg.tone)
        if (cfg.rules) personaParts.push('Regras de atendimento: ' + cfg.rules)
        if (cfg.knowledge) personaParts.push('Base de conhecimento dos produtos:\n' + cfg.knowledge)
        const persona = personaParts.join('\n\n')

        // user_id REAL: superadmin dono da empresa (resolvido dinamicamente).
        let serviceUserId = ''
        try {
          const superRec = $app.findFirstRecordByFilter(
            'users',
            "companyId = {:c} && role = 'superadmin'",
            { c: companyId },
          )
          serviceUserId = String(superRec.id || '')
        } catch (err) {
          console.error('[whatsapp] nenhum superadmin para a empresa:', String(err))
        }
        if (!serviceUserId) continue

        // UMA conversa nativa por conversa de WhatsApp (memória individual).
        let conversationId = String(conv.get('agentConversationId') || '')
        try {
          if (!conversationId) {
            const convNative = $ai
              .agent('ma-vendedor-hest')
              .getOrCreateConversation({ user_id: serviceUserId, id: null })
            conversationId = String(convNative.id || '')
            if (conversationId) {
              conv.set('agentConversationId', conversationId)
              $app.save(conv)
            }
          }
        } catch (err) {
          console.error('[whatsapp] erro criando conversa nativa do agente:', String(err))
          continue
        }

        let answer = ''
        try {
          const result = $ai.agent('ma-vendedor-hest').chat({
            user_id: serviceUserId,
            conversation_id: conversationId || null,
            message: msgBody,
            system: persona || undefined,
          })
          answer = String((result && result.content) || '').trim()
        } catch (err) {
          // Falha controlada: sem resposta simulada, só log e segue (a Meta
          // reenvia em caso de 5xx e a dedupe por waMessageId impede loop).
          console.error('[whatsapp] erro chamando o agente de IA:', String(err))
          continue
        }
        if (!answer) continue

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
          let key = $os.getenv('MA_ENCRYPTION_KEY') || ''
          if (key.length !== 32) {
            key = $security.hs256('ma-enc', $app.settings().meta.appName + '::ma').slice(0, 32)
          }
          // encryptedPayload é campo json: ler com getString + JSON.parse.
          let cipherSend = String(credRec.getString('encryptedPayload') || '')
          try {
            const parsedSend = JSON.parse(cipherSend)
            if (typeof parsedSend === 'string' && parsedSend) cipherSend = parsedSend
          } catch (_) {}
          const payload = JSON.parse($security.decrypt(cipherSend, key))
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
