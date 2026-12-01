// Catálogo comercial real por empresa — products + product_offers (migrações 1750000210/215).
//
// Como o JSVM roda cada callback em VM separada (nenhuma função/const de topo é
// visível dentro de um callback), ESTE ARQUIVO NÃO EXPORTA FUNÇÕES: ele registra
// UMA rota de leitura do catálogo que os outros hooks chamam via $http.send no
// loopback. Nada de dados simulados: os valores citados pela Clara vêm do banco.
//
// Uso (dentro de um callback, em qualquer hook):
//   const cat = $http.send({
//     url: base + '/backend/v1/catalog/' + companyId + '/context',
//     method: 'GET',
//     headers: { Authorization: serviceToken },
//   })
//
// Disponibilidade comercial (PR 6147a1e): só ofertas ATIVAS entram no bloco que
// a IA cita. Produto sem oferta ativa segue listado como "consultar vendedora";
// falha de consulta NUNCA é apresentada como catálogo vazio — o texto avisa que
// houve um problema temporário e que a Clara não vai inventar produto/preço.

routerAdd('GET', '/backend/v1/catalog/{companyId}/context', (e) => {
  const auth = e.auth
  if (!auth) return e.json(401, { error: 'Não autenticado.' })

  const role = String(auth.get('role') || '')
  let companyId = e.request.pathValue('companyId')
  const q = e.request.url.query()
  const qs = String(q.get('companyId') || '')
  if (role === 'superadmin' && qs) companyId = qs
  if (!companyId) return e.json(400, { error: 'Nenhuma empresa ativa para montar o catálogo.' })
  if (role !== 'superadmin' && String(auth.get('companyId') || '') !== companyId) {
    return e.json(403, { error: 'Você não tem acesso a esta empresa.' })
  }

  const prods = $app.findRecordsByFilter(
    'products',
    "company = {:c} && status = 'active'",
    'created',
    50,
    0,
    { c: companyId },
  )
  let catalog = ''
  let productCount = 0
  let offerCount = 0
  let errorCount = 0
  for (const p of prods) {
    const pName = String(p.getString('name') || '')
    if (!pName) continue
    productCount++
    let offerLines = []
    try {
      const offers = $app.findRecordsByFilter(
        'product_offers',
        "company = {:c} && product = {:p} && status = 'active'",
        'price',
        20,
        0,
        { c: companyId, p: p.id },
      )
      for (const o of offers) {
        offerCount++
        const price = o.getFloat('price') || 0
        const priceStr =
          'R$ ' +
          price
            .toFixed(2)
            .replace('.', ',')
            .replace(/\B(?=(\d{3})+(?!\d))/g, '.')
        let line = '  - ' + String(o.getString('name') || 'oferta') + ': ' + priceStr
        const inst = String(o.getString('installments') || '').trim()
        if (inst) line += ' (parcelas: ' + inst.slice(0, 120) + ')'
        const url = String(o.getString('checkoutUrl') || '').trim()
        if (url) line += ' — link de compra: ' + url
        offerLines.push(line)
      }
    } catch (offerErr) {
      errorCount++
      console.error(
        '[catalog_context] falha lendo ofertas do produto ' + p.id + ':',
        String(offerErr),
      )
    }
    let block = '- ' + pName
    const descr = String(p.getString('description') || '').trim()
    if (descr) block += ': ' + descr
    const pres = String(p.getString('presentation') || '').trim()
    if (pres) block += '. Apresentação: ' + pres
    // PR 6147a1e — disponibilidade comercial: sem oferta ativa, a Clara não
    // afirma "sem estoque" nem inventa preço; ela oferece a consulta à vendedora.
    if (!offerLines.length)
      block += '\n  - (sem oferta ativa publicada agora — consultar a vendedora)'
    if (offerLines.length) block += '\n' + offerLines.join('\n')
    catalog += block + '\n'
  }

  let catalogNote
  if (catalog && errorCount === 0) {
    catalogNote =
      'CATÁLOGO ATUAL — use APENAS os produtos e ofertas abaixo, com estes preços e links. ' +
      'NUNCA invente produto, preço ou link fora desta lista. Se o que o cliente procura não ' +
      'estiver aqui, diga que não há (ou que não tem certeza) e ofereça o que existe:\n' +
      catalog
  } else if (catalog && errorCount > 0) {
    catalogNote =
      'CATÁLOGO ATUAL (PARCIAL — houve falha temporária lendo algumas ofertas):\n' + catalog
  } else if (!catalog && errorCount > 0) {
    catalogNote =
      'CATÁLOGO: a consulta ao catálogo FALHOU temporariamente. NÃO diga que não há produtos: ' +
      'peça desculpas, informe que o catálogo está temporariamente indisponível e ofereça ' +
      'encaminhar a um atendente humano. NUNCA invente produto, preço ou link.'
  } else {
    catalogNote =
      'CATÁLOGO: a consulta ao catálogo de produtos não retornou itens ativos agora. NUNCA ' +
      'invente produto, preço ou link: se perguntarem sobre produtos, informe com clareza que ' +
      'não há produtos disponíveis no momento e ofereça encaminhar a um atendente humano.'
  }

  return e.json(200, {
    companyId: companyId,
    productCount: productCount,
    offerCount: offerCount,
    errorCount: errorCount,
    catalogNote: catalogNote,
  })
})
