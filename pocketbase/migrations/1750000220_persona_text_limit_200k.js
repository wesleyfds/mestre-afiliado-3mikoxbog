/// <reference path="../../pb_data/types.d.ts" />
//
// Migração 1750000220 (PR 6147a1e): TextFields da ai_agent_configs com max=200000.
//
// Causa raiz do limite 5.000: TextField.max=0 no PocketBase aplica o PADRÃO de
// 5.000 — a correção definitiva é max=200000. Idempotente: se os campos já estão
// com max=200000 (ou sem max), a migração não faz nada. Cura de qualquer 5000
// remanescente no primeiro uso em lib/customer_care.js.
migrate(
  (app) => {
    const names = ['agentName', 'tone', 'rules', 'knowledge', 'salesRules', 'handoffRules']
    try {
      const col = app.findCollectionByNameOrId('ai_agent_configs')
      let changed = false
      for (const n of names) {
        const f = col.fields.getByName(n)
        if (!f) continue
        const maxVal = f.get('max')
        if (maxVal !== undefined && maxVal !== null && Number(maxVal) !== 200000) {
          f.set('max', 200000)
          changed = true
        }
      }
      if (changed) {
        app.save(col)
        console.log('[1750000220] ai_agent_configs: TextFields agora max=200000')
      } else {
        console.log('[1750000220] ai_agent_configs já com max=200000 — nada a fazer')
      }
    } catch (e) {
      // Coleção ainda não existe (ordem de apply) — nada a fazer.
      console.warn('[1750000220] ai_agent_configs indisponível: ' + String(e))
    }
  },
  (app) => {
    // Down: volta os TextFields ao sem-limite (o comportamento anterior à migração
    // 1750000219 — sem max — é o estado desejado; 200000 é o teto de segurança).
    const names = ['agentName', 'tone', 'rules', 'knowledge', 'salesRules', 'handoffRules']
    try {
      const col = app.findCollectionByNameOrId('ai_agent_configs')
      let changed = false
      for (const n of names) {
        const f = col.fields.getByName(n)
        if (!f) continue
        const maxVal = f.get('max')
        if (maxVal !== undefined && maxVal !== null && Number(maxVal) !== 0) {
          f.set('max', 0)
          changed = true
        }
      }
      if (changed) app.save(col)
    } catch (e) {
      console.warn('[1750000220 down] ' + String(e))
    }
  },
)
