// Aumenta os limites dos campos free-text da persona do agente de IA
// (coleção ai_agent_configs, editável na tela /ia).
//
// Motivo: usuários reais salvam regras com mais de 2000 caracteres e tom com
// mais de 600 — o limite antigo rejeitava o salvamento com erro de validação.
// Novo limite: 10.000 caracteres em todos os campos de texto da persona.
//
// Idempotente: só altera o campo quando o limite atual for menor que 10.000.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('ai_agent_configs')
    const freeTextFields = ['agentName', 'tone', 'rules', 'knowledge']
    let changed = false

    for (const name of freeTextFields) {
      const field = col.fields.getByName(name)
      if (!field) continue
      if ((field.max || 0) < 10000) {
        field.max = 10000
        changed = true
      }
    }

    if (changed) {
      app.save(col)
      console.log('ai_agent_configs: limites de texto da persona elevados para 10000')
    } else {
      console.log('ai_agent_configs: limites já estavam em 10000 (nada a fazer)')
    }
  },
  (app) => {
    // rollback: volta aos limites originais
    const col = app.findCollectionByNameOrId('ai_agent_configs')
    const originals = { agentName: 120, tone: 600, rules: 2000, knowledge: 0 }
    for (const name of Object.keys(originals)) {
      const field = col.fields.getByName(name)
      if (!field) continue
      field.max = originals[name]
    }
    app.save(col)
  },
)
