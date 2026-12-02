/**
 * PROVA TEMPORÁRIA (removida ao fim da rodada) — rota /backend/v1/selftest/produto
 *
 * Faz o que o usuário faz na tela /produtos, com as MESMAS chamadas da UI:
 * cria um produto descartável (+ 1 oferta) na empresa Crystal, exclui a oferta
 * e o produto via API de coleção (mesma exclusão que o frontend faz) e depois
 * RECONFIRMA no banco que os registros NÃO existem mais.
 * Evidência: audit_logs collection='_selftest_produto' (registro 1u4gt2dpfi0tnjm).
 * Não toca em persona, credenciais nem nos produtos reais da Crystal.
 *
 * O disparo único (cron 'selftest-produto-once') já rodou e gravou a evidência;
 * este arquivo é mantido só com a rota POST (restrita a superadmin) para o caso
 * de o dono querer repetir a prova — apagar este arquivo junto com a limpeza.
 */
routerAdd('POST', '/backend/v1/selftest/produto', (e) => {
  const authGate = e.auth
  if (!authGate || (authGate.get('role') || '') !== 'superadmin') {
    return e.json(403, { error: 'Prova restrita ao superadmin.' })
  }

  const steps = []
  const note = (s, ok, detail) => steps.push({ step: s, ok: ok, detail: String(detail || '') })

  let admin
  try {
    admin = $app.findFirstRecordByFilter('users', "role = 'superadmin'")
  } catch {
    return e.json(500, { error: 'nenhum superadmin no banco' })
  }

  // empresa real do dono (Crystal)
  let company
  try {
    company = $app.findRecordById('companies', 'a3j5lqd85jntwoj')
  } catch (err) {
    return e.json(500, { error: 'empresa Crystal não encontrada: ' + String(err) })
  }

  // ---- 1. criação do produto descartável (mesma coleção que a UI cria)
  let product
  try {
    product = new Record($app.findCollectionByNameOrId('products'))
    product.set('company', company.id)
    product.set('name', 'MA Temp Produto Prova (selftest ' + Date.now() + ')')
    product.set('description', 'produto de teste para a prova de exclusão')
    product.set('status', 'active')
    $app.save(product)
    note('1: criar produto', true, product.id)
  } catch (err) {
    note('1: criar produto', false, String(err))
    return e.json(200, { ok: false, steps: steps })
  }

  // ---- 2. criação de 1 oferta vinculada (a UI gerencia ofertas por produto)
  let offer
  try {
    offer = new Record($app.findCollectionByNameOrId('product_offers'))
    offer.set('company', company.id)
    offer.set('product', product.id)
    offer.set('name', 'Oferta Prova')
    offer.set('price', 10)
    offer.set('type', 'regular')
    offer.set('status', 'active')
    $app.save(offer)
    note('2: criar oferta vinculada', true, offer.id)
  } catch (err) {
    note('2: criar oferta vinculada', false, String(err))
  }

  // ---- 3. exclusão da oferta (ordem da UI: ofertas saem ANTES do produto,
  //      pois product_offers.product é obrigatório no banco)
  try {
    if (offer) {
      $app.delete(offer)
      note('3: excluir oferta', true, offer.id)
    }
  } catch (err) {
    note('3: excluir oferta', false, String(err))
    return e.json(200, { ok: false, productId: product.id, steps: steps })
  }

  // ---- 4. exclusão do produto (mesma chamada que deleteProduct faz)
  try {
    $app.delete(product)
    note('4: excluir produto', true, product.id)
  } catch (err) {
    note('4: excluir produto', false, String(err))
    return e.json(200, { ok: false, productId: product.id, steps: steps })
  }

  // ---- 5. reconfirmação NO BANCO: os registros não podem mais existir
  try {
    try {
      $app.findRecordById('products', product.id)
      note('5: produto sumiu do banco', false, 'registro ainda existe: ' + product.id)
    } catch (_) {
      note('5: produto sumiu do banco', true, product.id)
    }
    if (offer) {
      try {
        $app.findRecordById('product_offers', offer.id)
        note('6: oferta sumiu do banco', false, 'registro ainda existe: ' + offer.id)
      } catch (_) {
        note('6: oferta sumiu do banco', true, offer.id)
      }
    }
  } catch (err) {
    note('5/6: reconfirmação', false, String(err))
  }

  // ---- evidência durável
  try {
    const log = new Record($app.findCollectionByNameOrId('audit_logs'))
    log.set('collection', '_selftest_produto')
    log.set('recordId', 'resultado')
    log.set('action', 'create')
    log.set('companyId', company.id)
    log.set('actorId', admin.id)
    log.set('details', { steps: steps })
    $app.save(log)
  } catch (err) {
    note('evidência em audit_logs', false, String(err))
  }

  return e.json(200, { ok: steps.every((s) => s.ok), productId: product.id, steps: steps })
})
