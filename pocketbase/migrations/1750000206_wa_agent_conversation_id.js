/// <reference path="../pb_data/types.d.ts" />
//
// 1750000206: campo agentConversationId em wa_conversations — guarda o id da
// conversa nativa do agente (Skip Cloud agents) para que cada conversa de
// WhatsApp tenha a própria memória (sem compartilhar contexto entre clientes
// nem entre empresas). Idempotente: só adiciona o campo se ainda não existir.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('wa_conversations')
    if (!col.fields.getByName('agentConversationId')) {
      col.fields.add(new TextField({ name: 'agentConversationId' }))
    }
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('wa_conversations')
    if (col.fields.getByName('agentConversationId')) {
      col.fields.removeByName('agentConversationId')
    }
    app.save(col)
  },
)
