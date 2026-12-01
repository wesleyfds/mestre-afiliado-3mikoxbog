const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
const api = {}
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../pocketbase/hooks/lib/catalog_context.js'), 'utf8'), { exports: api })
const record = data => ({ id: data.id, getString: key => String(data[key] ?? ''), getFloat: key => Number(data[key] || 0) })
const product = (id, status) => record({ id, name: id, status })
const offer = (status = 'active', checkoutUrl = 'https://example.invalid/buy') => record({ name: 'Oferta teste', status, price: 123, checkoutUrl })
function app(products, offers) {
  return { findRecordsByFilter(collection, filter, sort, limit, offset, params) {
    assert.equal(params.c, 'test-company')
    assert.ok(filter.includes('company = {:c}'))
    if (collection === 'products') return products.slice(offset, offset + limit)
    assert.ok(filter.includes("status = 'active'"))
    return (offers[params.p] || []).slice(offset, offset + limit)
  } }
}
test('available, inactive and unconfirmed products are separated; inactive checkout is never exposed', () => {
  const text = api.build(app([product('Disponível', 'active'), product('Offline', 'inactive'), product('Sem oferta', 'active')], {
    'Disponível': [offer()], Offline: [offer('active', 'https://example.invalid/blocked')],
  }), 'test-company')
  assert.ok(text.includes('- Disponível\nOferta:'))
  assert.ok(text.includes('- Offline: indisponível para venda'))
  assert.ok(text.includes('- Sem oferta: sem oferta ativa'))
  assert.ok(!text.includes('/blocked'))
  assert.ok(text.includes('NÃO diga que está em falta ou esgotado'))
})
test('inactive or malformed offers cannot authorize a sale', () => {
  const text = api.build(app([product('Pendente', 'active')], { Pendente: [offer('inactive'), offer('active', 'javascript:bad')] }), 'test-company')
  assert.ok(text.includes('- Pendente: sem oferta ativa'))
  assert.ok(!text.includes('javascript:bad'))
})
test('database failure is not described as empty catalog or out of stock', () => {
  const text = api.build({ findRecordsByFilter() { throw Error('offline') } }, 'test-company')
  assert.ok(text.includes('CONSULTA INDISPONÍVEL'))
  assert.ok(!text.includes('Nenhum produto com venda confirmada'))
})
test('pagination includes products beyond the old 50 item cutoff', () => {
  const rows = Array.from({ length: 105 }, (_, i) => product('Item' + i, 'inactive'))
  const text = api.build(app(rows, {}), 'test-company')
  assert.ok(text.includes('Item104: indisponível'))
})
