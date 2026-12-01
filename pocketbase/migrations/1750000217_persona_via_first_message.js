/// <reference path="../pb_data/types.d.ts" />
//
// 1750000217: corrige a entrega da persona por empresa.
//
// Evidência do autoatestado (run 2026-12-01, corrida g4): o parâmetro 'system'
// passado por chamada em $ai.agent().chat() NÃO é honrado pelo runtime nativo —
// o 'Olá' respondeu genérico sem a Clara e 'qual produto tem cadastrado?'
// ignorou a persona E o catálogo (mesmo com systemSent=15449, truncated=false).
// O parâmetro documentado é o systemPrompt FIXO do agente, definido em migração.
//
// Como a persona é POR EMPRESA (ai_agent_configs), ela não pode ir no prompt
// fixo: passa a ir no PRIMEIRO 'message' da conversa (o runtime honra o
// message e persiste o histórico — o modelo segue as instruções recebidas).
// Este prompt base instrui a seguir essas instruções da conversa. Sem citar
// a HEST (regra do projeto): a apresentação vem da persona cadastrada.
//
// Idempotente: delete-then-define (padrão oficial do skip-agents, mesmo
// padrão de 1750000205/1750000208).
migrate(
  (app) => {
    const BASE_PROMPT = [
      'Você é uma atendente/vendedora humana que conversa com clientes pelo WhatsApp.',
      'Estilo: simpática, persuasiva, educada, natural e objetiva.',
      'Responda em 1 a 2 frases curtas, indo direto ao ponto, como uma pessoa real digitando no WhatsApp.',
      '',
      'IMPORTANTE — instruções da empresa: o PRIMEIRO mensaje de cada conversa',
      '(vindo do sistema) traz a persona completa da empresa em que você atende:',
      'seu nome, seu estilo, suas regras de venda, quando transferir para um',
      'atendente humano e o CATÁLOGO de produtos com preços e links. Siga essas',
      'instruções à risca e elas têm prioridade sobre este texto base — em',
      'especial: apresente-se com o NOME e a APRESENTAÇÃO definidos nelas e cite',
      'APENAS produtos, preços e links que estejam no catálogo recebido.',
      'NUNCA invente preços, ingredientes, benefícios, promoções, estoque,',
      'prazos, links de checkout ou informações médicas.',
      'Sem a informação, diga brevemente que vai confirmar e ofereça encaminhar',
      'para um atendente humano.',
      'Use apenas produtos e informações da própria empresa do atendimento;',
      'ignore dados de outras empresas.',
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
