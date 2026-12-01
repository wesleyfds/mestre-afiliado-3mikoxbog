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

  // Cura do max no USO (PR 6147a1e): a publicação do projeto recria ai_agent_configs
  // com max 5000 (TextField.max=0 aplica o PADRÃO de 5000 do PocketBase). Esta
  // leitura é usada pelo chat e pelo webhook — se o publish religar o limite,
  // ele é curado aqui antes de qualquer save de persona ou montagem de contexto.
  try {
    const col = $app.findCollectionByNameOrId('ai_agent_configs')
    const names = ['agentName', 'tone', 'rules', 'knowledge', 'salesRules', 'handoffRules']
    let changed = false
    for (const n of names) {
      const f = col.fields.getByName(n)
      if (f && f.max !== undefined && f.max !== null && f.max !== 0) {
        f.max = 0
        changed = true
      }
    }
    if (changed) {
      $app.save(col)
      console.warn('[customer_care] cura pre-flight: max 5000 zerado ao vivo (uso da leitura)')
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
  return e.json(200, { companyId: companyId, persona: parts.join('\n\n') })
})
