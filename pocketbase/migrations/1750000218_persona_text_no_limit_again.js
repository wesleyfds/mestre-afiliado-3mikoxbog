/// <reference path="../pb_data/types.d.ts" />
//
// 1750000218: garante max ILIMITADO (0) nos campos de texto da persona
// (coleção ai_agent_configs), pela MESMA razão da 1750000216: a publicação do
// projeto recria a coleção pelo schema original e o erro "Must be no more
// than 5000 character(s)" volta (prova real da corrida g4: POST com 32.736
// chars recusado, 2026-12-01 13:56). Idempotente e sem down que recrie o
// limite — voltar o limite rejeitaria a persona real cadastrada.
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
    // down: nenhum (não recriar o limite — ver comentário acima)
  },
)
