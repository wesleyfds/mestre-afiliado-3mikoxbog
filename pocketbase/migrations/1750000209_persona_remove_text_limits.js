// Remove TODO limite de caracteres dos campos de texto da persona do agente
// (coleção ai_agent_configs, editável na tela /ia).
//
// Motivo: personas reais têm textos longos (regras de venda com 10.887
// caracteres e base de conhecimento com 15.388) — o limite de 10.000 da
// migração 1750000204 rejeitava o salvamento com erro de validação.
// TextField sem a propriedade "max" não tem limite de comprimento.
//
// Idempotente: só grava quando o campo ainda tiver um max definido.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('ai_agent_configs')
    const freeTextFields = ['agentName', 'tone', 'rules', 'knowledge', 'salesRules', 'handoffRules']
    let changed = false

    for (const name of freeTextFields) {
      const field = col.fields.getByName(name)
      if (!field) continue
      if (field.max !== undefined && field.max !== null && field.max !== 0) {
        field.max = 0
        changed = true
      }
    }

    if (changed) {
      app.save(col)
      console.log('ai_agent_configs: limite de caracteres removido dos campos de texto da persona')
    } else {
      console.log(
        'ai_agent_configs: campos de texto da persona já estavam sem limite (nada a fazer)',
      )
    }
  },
  (app) => {
    // rollback: volta aos limites da migração 1750000204 + 1750000207
    const col = app.findCollectionByNameOrId('ai_agent_configs')
    const originals = {
      agentName: 120,
      tone: 10000,
      rules: 10000,
      knowledge: 10000,
      salesRules: 10000,
      handoffRules: 10000,
    }
    for (const name of Object.keys(originals)) {
      const field = col.fields.getByName(name)
      if (!field) continue
      field.max = originals[name]
    }
    app.save(col)
  },
)
