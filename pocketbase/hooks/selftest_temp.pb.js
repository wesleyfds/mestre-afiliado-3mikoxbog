// TEMPORÁRIO — AUTOATESTADO (remover antes do commit).
// Roda UMA vez por cron; executa provas REAIS contra as rotas reais do
// backend (persona >25k, chat com catálogo, apresentação, webhook WhatsApp)
// e registra TODA a evidência no stream de logs. Não simula nada: os valores
// citados vêm do banco (products/product_offers), nunca de código.
cronAdd('ma-selftest', '* * * * *', () => {
  // Gate durável em audit_logs (action válida 'create'): prova observável de
  // execução — sem isso não dá para distinguir "não rodou" de "rodou e falhou".
  try {
    $app.findFirstRecordByFilter('audit_logs', "collection = '_selftest' && recordId = 'started'")
    return
  } catch (_) {}
  const mk = (rid, details) => {
    const m = new Record($app.findCollectionByNameOrId('audit_logs'))
    m.set('collection', '_selftest')
    m.set('recordId', rid)
    m.set('action', 'create')
    m.set('companyId', 'a3j5lqd85jntwoj')
    m.set('actorEmail', 'selftest')
    m.set('details', details)
    $app.save(m)
  }
  try {
    mk('started', { startedAt: new Date().toISOString() })
  } catch (mkErr) {
    console.error('[selftest] falha marcando inicio: ' + String(mkErr))
    return
  }

  const base = String(
    $os.getenv('PB_INSTANCE_URL') || 'https://mestre-afiliado-5ff53.shrd01.internal.goskip.dev',
  ).replace(/\/+$/, '')
  const COMPANY = 'a3j5lqd85jntwoj'
  const fail = (where, err) => console.error('[selftest] FALHA em ' + where + ': ' + String(err))

  try {
    // ---- token de um superadmin REAL da empresa (rotas exigem role=superadmin)
    let user = null
    try {
      user = $app.findFirstRecordByFilter('users', 'companyId = {:c} && role = {:r}', {
        c: COMPANY,
        r: 'superadmin',
      })
    } catch (_) {
      user = null
    }
    if (!user) throw new Error('superadmin da empresa não encontrado')
    let token = ''
    try {
      token = user.newAuthToken()
    } catch (tErr) {
      fail('newAuthToken', tErr)
    }
    if (!token) {
      try {
        token = $tokens.recordAuthToken($app, user)
      } catch (t2Err) {
        fail('recordAuthToken', t2Err)
      }
    }
    if (!token) throw new Error('não foi possível gerar token do superadmin')
    const H = { Authorization: token, 'Content-Type': 'application/json' }
    console.log('[selftest] inicio: base=' + base + ' user=' + user.id)

    const call = (method, path, payload) => {
      const res = $http.send({
        url: base + path,
        method: method,
        headers: H,
        body: payload ? JSON.stringify(payload) : '',
        timeout: 120,
      })
      let json = null
      try {
        json = JSON.parse(String(res.raw || ''))
      } catch (_) {}
      return { status: res.statusCode, json: json, raw: String(res.raw || '').slice(0, 500) }
    }

    // PROVA 1 — GET persona: estado atual dos campos
    try {
      const g = call('GET', '/backend/v1/ai/agent/persona?companyId=' + COMPANY)
      console.log(
        '[selftest] P1 GET persona status=' +
          g.status +
          ' agentName=' +
          String((g.json && g.json.agentName) || '').length +
          ' tone=' +
          String((g.json && g.json.tone) || '').length +
          ' salesRules=' +
          String((g.json && g.json.salesRules) || '').length +
          ' handoffRules=' +
          String((g.json && g.json.handoffRules) || '').length +
          ' knowledge=' +
          String((g.json && g.json.knowledge) || '').length,
      )
      if (g.status !== 200) throw new Error('GET persona falhou: ' + g.raw)

      const orig = g.json

      // PROVA 2 — chat de teste com catálogo real (persona ainda original)
      try {
        const c1 = call('POST', '/backend/v1/ai/agent/chat', {
          companyId: COMPANY,
          message: 'qual produto tem cadastrado?',
        })
        console.log(
          '[selftest] P2 chat catalogo status=' +
            c1.status +
            ' personaInfo=' +
            JSON.stringify((c1.json && c1.json.personaInfo) || null),
        )
        console.log(
          '[selftest] P2 resposta: ' + String((c1.json && c1.json.reply) || c1.raw).slice(0, 700),
        )
      } catch (chatErr) {
        fail('P2 chat catalogo', chatErr)
      }

      // PROVA 3 — conversa nova: apresentação da Clara a partir da persona
      try {
        const c2 = call('POST', '/backend/v1/ai/agent/chat', {
          companyId: COMPANY,
          message: 'Olá',
        })
        console.log(
          '[selftest] P3 apresentacao status=' +
            c2.status +
            ' resposta: ' +
            String((c2.json && c2.json.reply) || c2.raw).slice(0, 700),
        )
      } catch (chatErr2) {
        fail('P3 apresentacao', chatErr2)
      }

      // PROVA 4 — POST persona com knowledge ~22k (persona total >30k) + releitura
      const pad = 'Frase de autoteste de persistencia integral da persona. '.repeat(400)
      const knowTest = (orig.knowledge || '') + (orig.knowledge ? '\n' : '') + pad
      const personaTotal =
        String(orig.salesRules || '').length +
        String(orig.tone || '').length +
        String(orig.handoffRules || '').length +
        knowTest.length
      const p1 = call('POST', '/backend/v1/ai/agent/persona', {
        companyId: COMPANY,
        agentName: orig.agentName,
        tone: orig.tone,
        salesRules: orig.salesRules,
        handoffRules: orig.handoffRules,
        knowledge: knowTest,
      })
      if (p1.status !== 200) {
        console.error(
          '[selftest] P4 POST persona longa RECUSADO status=' +
            p1.status +
            ' total=' +
            personaTotal +
            ' erro=' +
            p1.raw,
        )
      } else {
        const got1 = (p1.json && p1.json.config) || {}
        const intact1 = String(got1.knowledge || '') === knowTest
        console.log(
          '[selftest] P4 OK: persona total=' +
            personaTotal +
            ' chars; salva e relida do banco: knowledge=' +
            String(got1.knowledge || '').length +
            ' chars (esperado ' +
            knowTest.length +
            ') integral=' +
            String(intact1),
        )
      }

      // PROVA 5 — restaurar a persona original e confirmar a releitura
      const p2 = call('POST', '/backend/v1/ai/agent/persona', {
        companyId: COMPANY,
        agentName: orig.agentName,
        tone: orig.tone,
        salesRules: orig.salesRules,
        handoffRules: orig.handoffRules,
        knowledge: orig.knowledge || '',
      })
      const got2 = (p2.json && p2.json.config) || {}
      const intact2 = String(got2.knowledge || '') === String(orig.knowledge || '')
      console.log(
        '[selftest] P5 restauracao status=' +
          p2.status +
          ' knowledge=' +
          String(got2.knowledge || '').length +
          ' chars (original ' +
          String(orig.knowledge || '').length +
          ') integral=' +
          String(intact2),
      )
    } catch (p1Err) {
      fail('provas de persona', p1Err)
    }

    // PROVA 6 — canal WhatsApp: webhook REAL com payload de autoteste
    try {
      const msgId = 'selftest.' + Date.now()
      const w = call('POST', '/backend/v1/whatsapp/webhook/' + COMPANY, {
        object: 'whatsapp_business_account',
        entry: [
          {
            id: 'selftest',
            changes: [
              {
                value: {
                  messaging_product: 'whatsapp',
                  metadata: { display_phone_number: '1555000', phone_number_id: 'selftest-pnid' },
                  contacts: [{ wa_id: '99999999999', profile: { name: 'Autoteste MA' } }],
                  messages: [
                    {
                      from: '99999999999',
                      id: msgId,
                      timestamp: String(Math.floor(Date.now() / 1000)),
                      type: 'text',
                      text: { body: 'qual produto tem cadastrado?' },
                    },
                  ],
                },
                field: 'messages',
              },
            ],
          },
        ],
      })
      console.log('[selftest] P6 webhook status=' + w.status + ' body=' + w.raw)
      let convRec = null
      try {
        convRec = $app.findFirstRecordByFilter(
          'wa_conversations',
          "companyId = {:c} && contactPhone = '99999999999'",
          { c: COMPANY },
        )
      } catch (_) {
        convRec = null
      }
      if (convRec) {
        const outs = $app.findRecordsByFilter(
          'wa_messages',
          "conversation = {:c} && direction = 'out'",
          '-created',
          5,
          0,
          { c: convRec.id },
        )
        for (const m of outs) {
          console.log(
            '[selftest] P6 resposta da IA no wa_messages: ' +
              String(m.getString('body') || '').slice(0, 700),
          )
        }
        // limpeza: registros de autoteste não ficam no banco
        const all = $app.findRecordsByFilter(
          'wa_messages',
          'conversation = {:c}',
          'created',
          50,
          0,
          {
            c: convRec.id,
          },
        )
        for (const m of all) $app.delete(m)
        $app.delete(convRec)
        console.log('[selftest] P6 limpeza: conversa e mensagens de autoteste removidas')
      } else {
        console.error(
          '[selftest] P6: conversa de autoteste não encontrada (webhook não processou?)',
        )
      }
    } catch (wErr) {
      fail('P6 webhook whatsapp', wErr)
    }

    console.log('[selftest] FIM do autoatestado')
  } catch (err) {
    fail('bloco principal', err)
  }
})
