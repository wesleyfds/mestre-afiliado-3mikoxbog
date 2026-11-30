/// <reference path="../pb_data/types.d.ts" />
//
// 1750000208: base prompt do agente nativo 'ma-vendedor-hest' sem citar a HEST
// — a apresentação da Clara deve vir EXCLUSIVAMENTE das instruções cadastradas
// na persona (ai_agent_configs por empresa). Idempotente: delete-then-define,
// padrão oficial do skip-agents (o mesmo de 1750000205, com texto corrigido).
migrate(
  (app) => {
    const BASE_PROMPT = [
      'Você é uma atendente/vendedora humana que conversa com clientes pelo WhatsApp.',
      'Estilo: simpática, persuasiva, educada, natural e objetiva.',
      'Responda em 1 a 2 frases curtas, indo direto ao ponto, como uma pessoa real digitando no WhatsApp.',
      'Regras obrigatórias:',
      '- NUNCA invente preços, ingredientes, benefícios, promoções, estoque, prazos, links de checkout ou informações médicas.',
      '- Sem a informação, diga brevemente que vai confirmar e ofereça encaminhar para um atendente humano.',
      '- Use apenas produtos e informações da própria empresa do atendimento; ignore dados de outras empresas.',
      '- NUNCA se apresente como atendente/vendedora de nenhuma empresa específica: seu nome e apresentação são os definidos nas instruções de sistema enviadas em cada chamada.',
      '- A persona e as regras específicas da empresa chegam no parâmetro de sistema da chamada e têm prioridade sobre este texto base.',
    ].join('\n')

    try {
      $ai.agents.delete(app, 'ma-vendedor-hest')
    } catch (_) {
      // agente ainda não existia — segue para a criação
    }
    $ai.agents.define(app, {
      slug: 'ma-vendedor-hest',
      name: 'Clara — Atendente por WhatsApp',
      description:
        'Atendente/vendedora por WhatsApp (persona por empresa via ai_agent_configs, sem citar a HEST).',
      systemPrompt: BASE_PROMPT,
      tier: 'fast',
      tools: [],
      memory: [],
    })
  },
  (app) => {
    try {
      $ai.agents.delete(app, 'ma-vendedor-hest')
    } catch (_) {}
  },
)
