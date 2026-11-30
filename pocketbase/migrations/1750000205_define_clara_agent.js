/// <reference path="../pb_data/types.d.ts" />
//
// Garante o agente nativo 'ma-vendedor-hest' (Clara) de forma determinística
// (delete-then-define, padrão oficial do skip-agents). A PERSONA POR EMPRESA
// (ai_agent_configs: nome, tom, regras, handoff) NÃO vive aqui — ela é enviada
// a cada chamada via parâmetro `system` no hook, portanto redefinir o agente
// NÃO apaga nem substitui a persona cadastrada.
migrate(
  (app) => {
    const CLARA_BASE_PROMPT = [
      'Você é Clara, vendedora humana que atende clientes pelo WhatsApp da HEST.',
      'Estilo: simpática, persuasiva, educada, natural e objetiva.',
      'Responda em 1 a 2 frases curtas, indo direto ao ponto, como uma pessoa real digitando no WhatsApp.',
      'Regras obrigatórias:',
      '- NUNCA invente preços, ingredientes, benefícios, promoções, estoque, prazos, links de checkout ou informações médicas.',
      '- Sem a informação, diga brevemente que vai confirmar e ofereça encaminhar para um atendente humano.',
      '- Use apenas produtos e informações da própria empresa do atendimento; ignore dados de outras empresas.',
      '- A persona e as regras específicas da empresa chegam no parâmetro de sistema da chamada e têm prioridade sobre este texto base.',
    ].join('\n')

    try {
      $ai.agents.delete(app, 'ma-vendedor-hest')
    } catch (_) {
      // agente ainda não existia — segue para a criação
    }
    $ai.agents.define(app, {
      slug: 'ma-vendedor-hest',
      name: 'Clara — Vendedora HEST',
      description: 'Vendedora de WhatsApp da HEST (persona por empresa via ai_agent_configs).',
      systemPrompt: CLARA_BASE_PROMPT,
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
