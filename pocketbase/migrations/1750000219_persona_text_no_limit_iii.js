/// <reference path="../pb_data/types.d.ts" />
//
// 1750000219: zera o max dos TextFields da persona (ai_agent_configs) de novo
// (mesma razão das migrações 1750000209/1750000216/1750000218: a publicação do
// projeto recria a coleção pelo schema original e o max 5000 padrão volta —
// corridas g7/g8 do autoatestado receberam 400 com esse erro em 2026-12-01).
// Idempotente. Sem down que recrie o limite: voltar o limite rejeitaria a
// persona real cadastrada (salesRules ~8k, tone ~635).
//
// Além disso, os hooks de persona (ai_chat.pb.js) têm cura automática: se o
// POST bater no erro de max, os limits são zerados ao vivo e o salvamento é
// repetido — então a tela /ia nunca fica bloqueada mesmo que um publish futuro
// religue o limite antes de a migração correr.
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
