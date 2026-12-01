// Contexto de atendimento (persona + catálogo) — provedor central do PR 6147a1e.
//
// Mesma restrição do JSVM: callbacks rodam em VM separada — nenhuma função de
// topo é visível dentro de um callback. ESTE ARQUIVO NÃO EXPORTA FUNÇÕES: ele
// registra UMA rota de leitura (persona da empresa, sem catálogo) que os outros
// hooks chamam via $http.send no loopback. Assim chat de teste (/ia) e webhook
// WhatsApp usam a MESMA montagem de persona, sem duplicar lógica.
//
// Uso (dentro de um callback, em qualquer hook):
//   const r = $http.send({
//     url: base + '/backend/v1/ai/persona-context?companyId=' + companyId,
//     method: 'GET',
//     headers: { Authorization: <token de superadmin REAL da empresa> },
//   })
//   const persona = JSON.parse(r.raw).persona
//
// Turn-aware (PR 6147a1e): `turnHint` devolve o payload correto para CADA turno
// (conversa nova, conversa existente e retry de conversa vencida) — a persona +
// catálogo viajam no PRIMEIRO message da conversa do agente nativo (o runtime
// ignora o parâmetro 'system' por chamada) e as mensagens seguintes vão sozinhas.
// O catálogo vem SEMPRE na primeira mensagem de cada TURNO de atendimento: o
// webhook WhatsApp e o chat de teste reavaliam o catálogo do banco a cada
// mensagem recebida (persona + catálogo a cada turno, inclusive em conversas
// existentes — não confia no histórico como fonte de preços).

routerAdd('GET', '/backend/v1/ai/persona-context', (e) => {
  const auth = e.auth
  if (!auth) return e.json(401, { error: 'Não autenticado.' })

  const role = String(auth.get('role') || '')
  if (role !== 'superadmin' && role !== 'company_admin') {
    return e.json(403, { error: 'Apenas administradores podem ler o contexto do agente.' })
  }

  const q = e.request.url.query()
  let companyId = String(q.get('companyId') || '')
  if (role !== 'superadmin') companyId = String(auth.get('companyId') || '')
  if (!companyId) return e.json(400, { error: 'Nenhuma empresa ativa para montar a persona.' })

  // Cura do max no USO (PR 6147a1e; a causa raiz foi corrigida na migração
  // 1750000221): a publicação do projeto recria ai_agent_configs com o max 5000
  // padrão do PocketBase — se o publish religar o limite, ele volta a 200000
  // AQUI, na leitura usada pelo chat e pelo webhook, antes de qualquer save.
  try {
    const col = $app.findCollectionByNameOrId('ai_agent_configs')
    const names = ['agentName', 'tone', 'rules', 'knowledge', 'salesRules', 'handoffRules']
    let changed = false
    for (const n of names) {
      const f = col.fields.getByName(n)
      if (f && (f.max === undefined || f.max === null || f.max !== 200000)) {
        f.max = 200000
        changed = true
      }
    }
    if (changed) {
      $app.save(col)
      console.warn('[customer_care] cura pre-flight: max=200000 reafirmado ao vivo')
    }
  } catch (_) {}

  let rec = null
  try {
    rec = $app.findFirstRecordByFilter('ai_agent_configs', 'companyId = {:c}', { c: companyId })
  } catch (_) {
    rec = null
  }

  const parts = []
  if (rec) {
    const agentName = rec.getString('agentName') || ''
    const tone = rec.getString('tone') || ''
    let salesRules = rec.getString('salesRules') || ''
    if (!salesRules.trim()) salesRules = rec.getString('rules') || ''
    const handoffRules = rec.getString('handoffRules') || ''
    const knowledge = rec.getString('knowledge') || ''
    if (agentName)
      parts.push(
        'Você atende pelo nome ' +
          agentName +
          '. Você NÃO deve se apresentar como atendente/vendedora da HEST — a apresentação deve respeitar as instruções desta persona.',
      )
    if (tone) parts.push('Estilo de conversa: ' + tone)
    if (salesRules) parts.push('Regras de venda: ' + salesRules)
    if (handoffRules)
      parts.push(
        'Regras de transferência para atendimento humano (quando aplicar, transfira a conversa para um atendente humano): ' +
          handoffRules,
      )
    if (knowledge) parts.push('Base de conhecimento dos produtos:\n' + knowledge)
  }

  // Estratégia de conversa (pedido do dono): a Clara despejava preços e links de
  // vários produtos de uma vez — bagunçado e nada persuasivo. A persona cadastrada
  // NÃO é tocada; estas instruções entram como REGRA DE CONVERSA por cima dela.
  parts.push(
    'COMO VOCÊ CONVERSA (estratégia, vale para toda a conversa):\n' +
      '1. Primeiro CONVERSE e entenda a pessoa: objetivo, rotina, o que ela busca. ' +
      'Faça perguntas naturais de qualificação ANTES de mencionar qualquer produto — ' +
      'no primeiro contato você NÃO menciona produto, preço nem link.\n' +
      '2. Responda UMA pergunta por vez e FAÇA UMA pergunta por vez. Nada de listas.\n' +
      '3. Cada mensagem tem NO MÁXIMO 2 frases curtas, como uma amiga atendendo no WhatsApp.\n' +
      '4. Mencione no MÁXIMO UM produto por vez, e só quando o perfil da pessoa bater com ele. ' +
      'Nunca cite dois ou mais produtos na mesma mensagem.\n' +
      '5. Preço: só quando a pessoa PERGUNTAR. Link de checkout: só com intenção clara de compra ' +
      '(ex.: "quero", "fechar", "como compro"). Nunca envie preço e link por iniciativa própria.\n' +
      '6. Quando listar o catálogo (a pessoa pediu "quais produtos tem?" ou similar), responda ' +
      'APENAS com os NOMES, em texto corrido ou lista curta — SEM preço, SEM link, SEM descrição ' +
      'longa; emenda com UMA pergunta para entender o que ela procura.\n' +
      '7. Termine quase sempre com uma pergunta curta que mantém a conversa viva.',
  )

  // Mídia descrita (migração 1750000221): products.media_info (JSON
  // { nomeDoArquivo: descrição }) — o que é a foto/vídeo e QUANDO a Clara deve
  // usar. A referência de arquivo no banco (products.media) fica disponível para
  // a Clara LINKAR (via WhatsApp no webhook) quando o perfil do cliente bater com
  // a descrição. Falha aqui nunca derruba o atendimento — só o bloco não vem.
  try {
    const mediaRecs = $app.findRecordsByFilter(
      'products',
      "company = {:c} && status = 'active'",
      'created',
      50,
      0,
      { c: companyId },
    )
    const mediaLines = []
    for (const p of mediaRecs) {
      let info = {}
      try {
        info = JSON.parse(String(p.getString('media_info') || '') || '{}')
      } catch (_) {
        info = {}
      }
      const names = p.get('media')
      if (!Array.isArray(names) || names.length === 0) continue
      for (const fname of names) {
        const desc = String(info[String(fname)] || '').trim()
        if (!desc) continue
        mediaLines.push(
          '- produto ' +
            String(p.getString('name') || p.id) +
            ' — arquivo ' +
            String(fname) +
            ': ' +
            desc,
        )
      }
    }
    if (mediaLines.length) {
      parts.push(
        'MÍDIAS DO CATÁLOGO (fotos/vídeos com descrição do que mostram e quando usar). ' +
          'Quando o perfil do cliente bater com a descrição, VOCÊ PODE ENVIAR — no WhatsApp ' +
          '(webhook), cite o NOME DO ARQUIVO em colchetes, ex.: [imagem: nome-do-arquivo.jpg], ' +
          'apenas UM por mensagem; o sistema anexa o arquivo real. NUNCA invente arquivo fora ' +
          'desta lista:\n' +
          mediaLines.join('\n'),
      )
    }
  } catch (mediaErr) {
    console.warn('[customer_care] mídias descritas indisponíveis:', String(mediaErr))
  }

  return e.json(200, { companyId: companyId, persona: parts.join('\n\n') })
})
