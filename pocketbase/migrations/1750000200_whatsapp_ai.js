/// <reference path="../pb_data/types.d.ts" />
//
// WhatsApp + IA (Mestre Afiliado):
// - wa_conversations: uma conversa por contato (por empresa), com flag de IA pausada
// - wa_messages: histórico de mensagens (idempotência pelo waMessageId no hook)
// - ai_agent_configs: persona do agente vendedor (editável na tela /ia)
// - agente nativo Skip Cloud ($ai.agents.define) invocado pelos hooks
//
// Todas as coleções têm regras nulas de escrita pela API (só hooks/servidor);
// leitura isolada por empresa (companyId = @request.auth.companyId).

migrate(
  (app) => {
    // ------------------------------------------------------------ wa_conversations
    const convCol = new Collection({
      name: 'wa_conversations',
      type: 'base',
      fields: [
        {
          type: 'relation',
          name: 'companyId',
          required: true,
          collectionId: app.findCollectionByNameOrId('companies').id,
          maxSelect: 1,
        },
        { type: 'text', name: 'contactPhone', required: true, max: 40 },
        { type: 'text', name: 'contactName', max: 160 },
        { type: 'date', name: 'lastMessageAt' },
        { type: 'text', name: 'lastMessagePreview', max: 200 },
        { type: 'bool', name: 'aiPaused' },
        { type: 'text', name: 'humanTakenBy', max: 160 },
        { type: 'autodate', name: 'created', onCreate: true },
        { type: 'autodate', name: 'updated', onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_wa_conv_company_contact ON wa_conversations (companyId, contactPhone)',
      ],
      listRule: '@request.auth.role = "superadmin" || companyId = @request.auth.companyId',
      viewRule: '@request.auth.role = "superadmin" || companyId = @request.auth.companyId',
      createRule: null,
      updateRule: null,
      deleteRule: null,
    })
    app.save(convCol)

    // ---------------------------------------------------------------- wa_messages
    const msgCol = new Collection({
      name: 'wa_messages',
      type: 'base',
      fields: [
        {
          type: 'relation',
          name: 'companyId',
          required: true,
          collectionId: app.findCollectionByNameOrId('companies').id,
          maxSelect: 1,
        },
        {
          type: 'relation',
          name: 'conversation',
          required: true,
          collectionId: convCol.id,
          maxSelect: 1,
        },
        { type: 'select', name: 'direction', values: ['in', 'out'], maxSelect: 1 },
        { type: 'select', name: 'senderType', values: ['contact', 'ai', 'human'], maxSelect: 1 },
        { type: 'text', name: 'waMessageId', max: 120 },
        { type: 'text', name: 'type', max: 40 },
        { type: 'text', name: 'body' },
        { type: 'text', name: 'deliveryStatus', max: 40 },
        { type: 'autodate', name: 'created', onCreate: true },
      ],
      indexes: ['CREATE INDEX idx_wa_msg_conversation ON wa_messages (conversation, created)'],
      listRule: '@request.auth.role = "superadmin" || companyId = @request.auth.companyId',
      viewRule: '@request.auth.role = "superadmin" || companyId = @request.auth.companyId',
      createRule: null,
      updateRule: null,
      deleteRule: null,
    })
    app.save(msgCol)

    // ------------------------------------------------------------ ai_agent_configs
    const cfgCol = new Collection({
      name: 'ai_agent_configs',
      type: 'base',
      fields: [
        {
          type: 'relation',
          name: 'companyId',
          required: true,
          collectionId: app.findCollectionByNameOrId('companies').id,
          maxSelect: 1,
        },
        { type: 'text', name: 'agentName', max: 120 },
        { type: 'text', name: 'tone', max: 600 },
        { type: 'text', name: 'rules', max: 2000 },
        { type: 'text', name: 'knowledge' },
        { type: 'bool', name: 'enabled' },
        { type: 'autodate', name: 'created', onCreate: true },
        { type: 'autodate', name: 'updated', onUpdate: true },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_ai_cfg_company ON ai_agent_configs (companyId)'],
      listRule: '@request.auth.role = "superadmin" || companyId = @request.auth.companyId',
      viewRule: '@request.auth.role = "superadmin" || companyId = @request.auth.companyId',
      createRule:
        '@request.auth.role = "superadmin" || (@request.auth.role = "company_admin" && companyId = @request.auth.companyId)',
      updateRule:
        '@request.auth.role = "superadmin" || (@request.auth.role = "company_admin" && companyId = @request.auth.companyId)',
      deleteRule: '@request.auth.role = "superadmin"',
    })
    app.save(cfgCol)

    // ------------------------------------------- agente nativo Skip Cloud ($ai)
    // Redefinição determinística: delete-then-define (define não é upsert garantido).
    try {
      $ai.agents.delete(app, 'ma-vendedor-hest')
    } catch (err) {
      console.log('Agente ma-vendedor-hest ainda não existia (ok):', String(err))
    }
    $ai.agents.define(app, {
      slug: 'ma-vendedor-hest',
      name: 'Vendedor de Atendimento (HEST)',
      description:
        'Agente de atendimento/vendas via WhatsApp: tom humano, segue as instruções e a base de conhecimento informadas pelo operador da empresa.',
      systemPrompt:
        'Você é um vendedor humano de WhatsApp. Nunca revele que é uma IA, a menos que o cliente pergunte diretamente — nesse caso seja honesto. ' +
        'Escreva como pessoas escrevem no WhatsApp: mensagens curtas, no máximo 2 ou 3 frases por mensagem, sem markdown, sem bullets, sem emojis em excesso. ' +
        'Siga ESTRITAMENTE as instruções do operador que chegam no início da primeira mensagem (nome para se apresentar, tom de voz, regras de venda e base de conhecimento). ' +
        'NUNCA invente preços, condições ou prazos: só informe o que estiver na base de conhecimento; se não souber, diga que vai confirmar. ' +
        'Se o cliente pedir para falar com um humano, ou demonstrar irritação, responda que já está chamando um atendente e finalize sua resposta. ' +
        'Faça perguntas de qualificação (objetivo, quantidade desejada) e conduza para a próxima etapa da venda, sem pressionar demais.',
      tier: 'fast',
      tools: [],
    })
  },
  (app) => {
    // rollback: remove apenas o que esta migração criou
    try {
      $ai.agents.delete(app, 'ma-vendedor-hest')
    } catch (err) {
      console.warn('rollback: agente ausente', String(err))
    }
    try {
      app.delete(app.findCollectionByNameOrId('ai_agent_configs'))
    } catch (err) {
      console.warn(String(err))
    }
    try {
      app.delete(app.findCollectionByNameOrId('wa_messages'))
    } catch (err) {
      console.warn(String(err))
    }
    try {
      app.delete(app.findCollectionByNameOrId('wa_conversations'))
    } catch (err) {
      console.warn(String(err))
    }
  },
)
