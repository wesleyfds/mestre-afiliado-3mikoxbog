// Garante max ILIMITADO (0) nos campos de texto da persona (coleção
// ai_agent_configs). A migração 1750000209 já fez isso, mas a publicação do
// projeto recriou a coleção pelo schema original e o erro "Must be no more
// than 5000 character(s)" voltou (rules/salesRules/knowledge — logs de
// produção às 00:22). Esta migração é IDEMPOTENTE: zera o max de qualquer
// campo de texto que ainda venha com limite, em qualquer estado da coleção.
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
        console.log('ai_agent_configs: max removido do campo ' + name)
      }
    }

    if (changed) {
      app.save(col)
      console.log('ai_agent_configs: campos de texto da persona sem limite de caracteres')
    } else {
      console.log('ai_agent_configs: campos de texto já sem limite (nada a fazer)')
    }
  },
  (app) => {
    // rollback: volta ao estado do schema original (max 5000 — padrão PocketBase)
    const col = app.findCollectionByNameOrId('ai_agent_configs')
    const originals = {
      agentName: 5000,
      tone: 5000,
      rules: 5000,
      knowledge: 5000,
      salesRules: 5000,
      handoffRules: 5000,
    }
    for (const name of Object.keys(originals)) {
      const field = col.fields.getByName(name)
      if (!field) continue
      field.max = originals[name]
    }
    app.save(col)
  },
)
