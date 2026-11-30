/// <reference path="../pb_data/types.d.ts" />
// PROBE TEMPORÁRIO (remover antes do commit): mede o contrato real da
// $ai.agent().chat() e grava os resultados em audit_logs (legível via db_query).
migrate(
  (app) => {},
  (app) => {
    cronAdd('zz_probe_limits_v2', '* * * * *', () => {
      // Auto-limite: só roda UMA vez (se já gravou resultado, sai).
      try {
        const done = $app.findFirstRecordByFilter('audit_logs', "collection = 'zz_probe_v2'")
        if (done) return
      } catch (_) {}

      const results = []
      const record = (name, data) => {
        results.push(Object.assign({ name: name }, data))
      }

      // Persona REAL da Crystal (id a3j5lqd85jntwoj) — monta como o hook faz.
      let personaReal = ''
      try {
        const cfg = $app.findFirstRecordByFilter(
          'ai_agent_configs',
          "companyId = 'a3j5lqd85jntwoj'",
        )
        if (cfg) {
          const parts = []
          const agentName = cfg.getString('agentName') || ''
          const tone = cfg.getString('tone') || ''
          let salesRules = cfg.getString('salesRules') || ''
          if (!salesRules.trim()) salesRules = cfg.getString('rules') || ''
          const handoffRules = cfg.getString('handoffRules') || ''
          const knowledge = cfg.getString('knowledge') || ''
          if (agentName) parts.push('Você atende pelo nome ' + agentName + '.')
          if (tone) parts.push('Estilo de conversa: ' + tone)
          if (salesRules) parts.push('Regras de venda: ' + salesRules)
          if (handoffRules)
            parts.push('Regras de transferência para atendimento humano: ' + handoffRules)
          if (knowledge) parts.push('Base de conhecimento dos produtos:\n' + knowledge)
          personaReal = parts.join('\n\n')
        }
      } catch (err) {
        record('persona_real_erro', { error: String(err) })
      }
      record('persona_real_tamanho', { total: personaReal.length })

      const USER = 'kw17u64qyn4794e' // superadmin REAL do banco

      // Caso 1: persona REAL COMPLETA no 'system' + 'Olá' (o teste do usuário).
      try {
        const r = $ai
          .agent('ma-vendedor-hest')
          .chat({ user_id: USER, message: 'Olá', system: personaReal })
        record('persona_completa_system', {
          ok: true,
          reply: String((r && r.content) || '').slice(0, 400),
        })
      } catch (err) {
        record('persona_completa_system', { ok: false, error: String(err).slice(0, 600) })
      }

      // Caso 2: system de 12000 chars sintético (confirma até onde vai).
      if (personaReal.length < 12000) {
        const s12 = 'x '.repeat(6000).slice(0, 12000)
        try {
          const r = $ai
            .agent('ma-vendedor-hest')
            .chat({ user_id: USER, message: 'responda apenas: ok', system: s12 })
          record('system_12000', { ok: true, len: String((r && r.content) || '').length })
        } catch (err) {
          record('system_12000', { ok: false, error: String(err).slice(0, 300) })
        }
      }

      // Caso 3: putMemories existe? (candidato a RAG para o knowledge)
      let hasPut = false
      try {
        hasPut = typeof $ai.agent('ma-vendedor-hest').putMemories === 'function'
      } catch (err) {
        record('putMemories_typeof_erro', { error: String(err).slice(0, 300) })
      }
      record('putMemories_existe', { hasPut: hasPut })
      if (hasPut) {
        try {
          $ai
            .agent('ma-vendedor-hest')
            .putMemories([
              { type: 'text', payload: { text: 'PROBE: a cor favorita da Clara é azul.' } },
            ])
          record('putMemories_gravou', { ok: true })
          try {
            const r = $ai.agent('ma-vendedor-hest').chat({
              user_id: USER,
              message: 'Sem consultar nada externo: qual é a cor favorita da Clara?',
            })
            record('putMemories_recuperou', {
              ok: true,
              reply: String((r && r.content) || '').slice(0, 300),
            })
          } catch (err) {
            record('putMemories_recuperou', { ok: false, error: String(err).slice(0, 300) })
          }
        } catch (err) {
          record('putMemories_gravou', { ok: false, error: String(err).slice(0, 600) })
        }
      }

      // Grava TUDO em audit_logs (details é json — cabe qualquer resultado).
      const log = new Record($app.findCollectionByNameOrId('audit_logs'))
      log.set('collection', 'zz_probe_v2')
      log.set('recordId', '')
      log.set('action', 'create')
      log.set('companyId', 'a3j5lqd85jntwoj')
      log.set('details', { ts: new Date().toISOString(), results: results })
      $app.save(log)
      console.log('[probe-v2] gravado: ' + results.length + ' casos')
    })
  },
)
