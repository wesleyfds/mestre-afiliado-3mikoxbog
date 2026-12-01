// TEMPORÁRIO — AUTOATESTADO v2 (remover antes do commit).
// CORRIDA g9: persona longa de novo — as corridas g7/g8 receberam 400 (max 5000)
// porque o max dos TextFields de ai_agent_configs VOLTOU a valer 5000: o mirror
// do projeto (src/lib/pocketbase/schema.json) ainda tem max e toda publicação
// recria a coleção por ele. A correção durável é ATUALIZAR O MIRROR (retirar o
// max de agentName/tone/rules/knowledge/salesRules/handoffRules) + a migração
// idempotente já existente re-libera no banco. Enquanto o mirror tiver max,
// qualquer publish religa o limite e o POST recusa com 400.
// Roda UMA vez por cron; executa provas REAIS contra as rotas reais do backend
// (persona >25k, chat com catálogo, apresentação, webhook WhatsApp). Não simula
// nada: os valores citados vêm do banco (products/product_offers), nunca de código.
// Evidência durável em audit_logs (collection '_selftest-v2g4-<CORRIDA>',
// recordId 'resultado'), legível via db_query ou pela rota de leitura acima.
// Gate de execução: com o gate da corrida em audit_logs, sai; sem, roda uma vez.
// CORRIDA g8: schema ao vivo CONFIRMADO sem max (findCollectionByNameOrId +
// getByName('salesRules').max === 0 lido direto no banco via db_query). A g7
// achou o max 5000 porque correu antes de o deploy da 1750000218 terminar.
// A g7 também deixou os fixes do webhook prontos (sort '' e id: null).
// (RUN fica INLINE dentro do cron callback — a VM do callback não enxerga
// declarações de topo, e 'RUN' referenciado lá deu Hook scoping error.)
routerAdd('GET', '/backend/v1/selftest/v2/resultado', (e) => {
  try {
    const recs = $app.findRecordsByFilter(
      'audit_logs',
      "collection ~ '_selftest-v2g4'",
      '-created',
      20,
      0,
    )
    const out = []
    for (const r of recs) {
      out.push({
        collection: r.getString('collection'),
        recordId: r.getString('recordId'),
        created: r.getString('created'),
        details: r.get('details'),
      })
    }
    return e.json(200, { corridas: out })
  } catch (err) {
    return e.json(500, { error: String(err) })
  }
})

cronAdd('ma-selftest', '*/1 * * * *', () => {
  const RUN = 'g11'
  const COMPANY = 'a3j5lqd85jntwoj'
  const RESUMO = { iniciadoEm: new Date().toISOString(), provas: {}, erros: [] }

  // Gate durável (audit_logs aceita collection text qualquer, action=create).
  // A coleção fica marcada como '_selftest-v2g4-<CORRIDA>' — troque CORRIDA para
  // re-executar (cada corrida grava gate + resultado com o novo sufixo).
  let already = null
  try {
    already = $app.findFirstRecordByFilter(
      'audit_logs',
      "collection = '_selftest-v2g4-" + RUN + "'",
    )
  } catch (_) {
    already = null
  }
  if (already) return
  const saveResumo = () => {
    try {
      const col = $app.findCollectionByNameOrId('audit_logs')
      const rec = new Record(col)
      rec.set('collection', '_selftest-v2g4-' + RUN)
      rec.set('recordId', 'resultado')
      rec.set('action', 'create')
      rec.set('companyId', COMPANY)
      rec.set('actorEmail', 'selftest-v2')
      rec.set('details', RESUMO)
      $app.save(rec)
    } catch (e) {
      console.error('[v2] falha salvando resumo: ' + String(e))
    }
  }
  try {
    const col = $app.findCollectionByNameOrId('audit_logs')
    const gate = new Record(col)
    gate.set('collection', '_selftest-v2g4-' + RUN)
    gate.set('recordId', 'gate')
    gate.set('action', 'create')
    gate.set('companyId', COMPANY)
    gate.set('actorEmail', 'selftest-v2')
    gate.set('details', { startedAt: RESUMO.iniciadoEm })
    $app.save(gate)
    console.log('[v2] gate gravado — corrida única iniciada')
  } catch (gateErr) {
    console.error('[v2] falha gravando gate: ' + String(gateErr))
    return
  }

  const base = String(
    $os.getenv('PB_INSTANCE_URL') || 'https://mestre-afiliado-5ff53.shrd01.internal.goskip.dev',
  ).replace(/\/+$/, '')
  const fail = (where, err) => {
    console.error('[v2] FALHA em ' + where + ': ' + String(err))
    RESUMO.erros.push(where + ': ' + String(err).slice(0, 300))
  }

  try {
    // ---- token de um superadmin REAL da empresa (rotas exigem role=superadmin)
    let user = $app.findFirstRecordByFilter('users', 'companyId = {:c} && role = {:r}', {
      c: COMPANY,
      r: 'superadmin',
    })
    let token = user.newAuthToken()
    if (!token) throw new Error('não foi possível gerar token do superadmin')
    const H = { Authorization: token, 'Content-Type': 'application/json' }
    console.log('[v2] inicio: base=' + base + ' user=' + user.id)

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
    const g = call('GET', '/backend/v1/ai/agent/persona?companyId=' + COMPANY)
    console.log('[v2] corrida ' + RUN + ' iniciada')
    console.log(
      '[v2] P1 GET persona status=' +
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

    // PROVA 0 — introspecção REAL da coleção ao vivo: os max de cada campo
    // (evidência dura de onde vem o 400 das corridas anteriores).
    try {
      const col = $app.findCollectionByNameOrId('ai_agent_configs')
      const names = ['agentName', 'tone', 'rules', 'knowledge', 'salesRules', 'handoffRules']
      const maxes = {}
      for (const n of names) {
        const f = col.fields.getByName(n)
        maxes[n] = f ? String(f.max) : 'AUSENTE'
      }
      RESUMO.provas.introspeccao = maxes
      console.log('[v2] P0 introspecção maxes: ' + JSON.stringify(maxes))
    } catch (e0) {
      fail('P0 introspecção', e0)
    }

    // PROVA 2 — chat 'Olá' em conversa nova: apresentação da Clara (persona real)
    try {
      const c2 = call('POST', '/backend/v1/ai/agent/chat', {
        companyId: COMPANY,
        message: 'Olá',
      })
      const reply2 = String((c2.json && c2.json.reply) || c2.raw)
      console.log('[v2] P2 apresentacao status=' + c2.status + ' resposta: ' + reply2.slice(0, 700))
      RESUMO.provas.apresentacao = { status: c2.status, resposta: reply2.slice(0, 500) }
    } catch (chatErr2) {
      fail('P2 apresentacao', chatErr2)
    }

    // PROVA 3 — chat 'qual produto tem cadastrado?': catálogo REAL do banco
    try {
      const c1 = call('POST', '/backend/v1/ai/agent/chat', {
        companyId: COMPANY,
        message: 'qual produto tem cadastrado?',
      })
      const reply1 = String((c1.json && c1.json.reply) || c1.raw)
      console.log(
        '[v2] P3 chat catalogo status=' +
          c1.status +
          ' personaInfo=' +
          JSON.stringify((c1.json && c1.json.personaInfo) || null),
      )
      console.log('[v2] P3 resposta: ' + reply1.slice(0, 900))
      RESUMO.provas.catalogoChat = {
        status: c1.status,
        personaInfo: (c1.json && c1.json.personaInfo) || null,
        resposta: reply1.slice(0, 600),
      }
    } catch (chatErr) {
      fail('P3 chat catalogo', chatErr)
    }

    // PROVA 4 — POST persona com knowledge ~22k (persona total >25k) + releitura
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
        '[v2] P4 POST persona longa RECUSADO status=' +
          p1.status +
          ' total=' +
          personaTotal +
          ' erro=' +
          p1.raw,
      )
      RESUMO.provas.personaLonga = { status: p1.status, total: personaTotal, erro: p1.raw }
    } else {
      const got1 = (p1.json && p1.json.config) || {}
      const intact1 = String(got1.knowledge || '') === knowTest
      console.log(
        '[v2] P4 OK: persona total=' +
          personaTotal +
          ' chars; salva e relida do banco: knowledge=' +
          String(got1.knowledge || '').length +
          ' chars (esperado ' +
          knowTest.length +
          ') integral=' +
          String(intact1),
      )
      RESUMO.provas.personaLonga = {
        status: p1.status,
        total: personaTotal,
        knowledgeRetornado: String(got1.knowledge || '').length,
        knowledgeEsperado: knowTest.length,
        integral: intact1,
      }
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
      '[v2] P5 restauracao status=' +
        p2.status +
        ' knowledge=' +
        String(got2.knowledge || '').length +
        ' chars (original ' +
        String(orig.knowledge || '').length +
        ') integral=' +
        String(intact2),
    )
    RESUMO.provas.restauracao = {
      status: p2.status,
      knowledgeAntes: String(orig.knowledge || '').length,
      knowledgeDepois: String(got2.knowledge || '').length,
      integral: intact2,
    }

    // PROVA 6 — canal WhatsApp: webhook REAL com payload de autoteste
    try {
      const msgId = 'v2-selftest.' + Date.now()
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
      console.log('[v2] P6 webhook status=' + w.status + ' body=' + w.raw)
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
        const respostas = []
        for (const m of outs) {
          const body = String(m.getString('body') || '')
          console.log('[v2] P6 resposta da IA no wa_messages: ' + body.slice(0, 900))
          respostas.push(body.slice(0, 600))
        }
        RESUMO.provas.whatsapp = { webhookStatus: w.status, conversa: true, respostas: respostas }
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
        console.log('[v2] P6 limpeza: conversa e mensagens de autoteste removidas')
      } else {
        console.error('[v2] P6: conversa de autoteste não encontrada (webhook não processou?)')
        RESUMO.provas.whatsapp = { webhookStatus: w.status, conversa: false, raw: w.raw }
      }
    } catch (wErr) {
      fail('P6 webhook whatsapp', wErr)
    }

    console.log('[v2] FIM do autoatestado')
  } catch (err) {
    fail('bloco principal', err)
  }
  saveResumo()
})
