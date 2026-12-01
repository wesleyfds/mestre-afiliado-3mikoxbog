// Server-side catalog context; data is scoped to the authenticated company.
function all(app, collection, filter, sort, params) {
  const rows = []
  for (let offset = 0; ; offset += 100) {
    const page = app.findRecordsByFilter(collection, filter, sort, 100, offset, params)
    for (const row of page) rows.push(row)
    if (page.length < 100) return rows
  }
}

exports.build = function (app, companyId) {
  const rules = [
    'DISPONIBILIDADE COMERCIAL ATUAL — prevalece sobre materiais, persona e histórico antigos.',
    'Ofereça somente os produtos na seção DISPONÍVEIS. Não ofereça produtos INDISPONÍVEIS ou A CONFIRMAR.',
    'Se perguntarem por item indisponível, diga que não está disponível para venda no momento. Não invente causa ou prazo de reposição.',
    'Inativo não significa necessariamente falta de estoque. Sem um dado explícito e atualizado de estoque, NÃO diga que está em falta ou esgotado.',
    'Materiais promocionais, PDFs, depoimentos, pasta no Drive e nomes como hoje/últimas vagas não comprovam disponibilidade, preço ou promoção atual.',
    'Produtos fora destas listas: não encontrados nesta consulta, sem afirmar que nunca foram cadastrados.',
  ].join('\n')
  let products
  try {
    products = all(app, 'products', 'company = {:c}', 'name', { c: companyId })
  } catch (_) {
    return rules + '\nCONSULTA INDISPONÍVEL: não foi possível verificar o catálogo. Não afirme que está vazio ou sem estoque. Peça confirmação humana antes de ofertar.'
  }
  const available = [], unavailable = [], pending = []
  for (const p of products) {
    const name = p.getString('name')
    if (!name) continue
    if (p.getString('status') === 'inactive') {
      unavailable.push('- ' + name + ': indisponível para venda; motivo não confirmado.')
      continue
    }
    if (p.getString('status') !== 'active') {
      pending.push('- ' + name + ': situação comercial não confirmada.')
      continue
    }
    let offers
    try {
      offers = all(app, 'product_offers', "company = {:c} && product = {:p} && status = 'active'", 'price', { c: companyId, p: p.id })
    } catch (_) {
      pending.push('- ' + name + ': falha ao verificar ofertas; confirmar com a equipe.')
      continue
    }
    const valid = offers.filter(o => o.getString('status') === 'active' &&
      Number.isFinite(o.getFloat('price')) && o.getFloat('price') > 0 &&
      /^https:\/\/[^\s]+$/i.test(o.getString('checkoutUrl')))
    if (!valid.length) {
      pending.push('- ' + name + ': sem oferta ativa com preço e checkout confirmados.')
      continue
    }
    let line = '- ' + name
    const description = p.getString('description')
    const presentation = p.getString('presentation')
    if (description) line += '\nDescrição: ' + description
    if (presentation) line += '\nApresentação: ' + presentation
    for (const o of valid) {
      line += '\nOferta: ' + o.getString('name') + '; preço: R$ ' + o.getFloat('price').toFixed(2).replace('.', ',')
      if (o.getString('installments')) line += '; parcelas: ' + o.getString('installments')
      line += '; checkout: ' + o.getString('checkoutUrl')
    }
    available.push(line)
  }
  return rules + '\n\nDISPONÍVEIS (liberação pelo cadastro, não verificação externa de estoque):\n' +
    (available.join('\n') || 'Nenhum produto com venda confirmada pelo cadastro.') +
    '\n\nINDISPONÍVEIS (não oferecer; responder somente se perguntarem):\n' +
    (unavailable.join('\n') || 'Nenhum item marcado como inativo.') +
    '\n\nA CONFIRMAR (não oferecer antes de validar):\n' +
    (pending.join('\n') || 'Nenhum item pendente.')
}
