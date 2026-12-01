const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
const root = path.join(__dirname, '..')
const names = ['agentName', 'tone', 'rules', 'salesRules', 'handoffRules', 'knowledge']
const source = fs.readFileSync(path.join(root, 'pocketbase/hooks/ai_chat.pb.js'), 'utf8')
const migration = fs.readFileSync(path.join(root, 'pocketbase/migrations/1750000220_persona_explicit_text_limits.js'), 'utf8')

// Isolated route regression harness; NOT a PocketBase/Skip integration test.
// Serialized storage creates fresh record objects on every read. Validator
// models the documented PocketBase max=0 -> 5000 behavior.
function harness(max = 200000) {
  const routes = new Map(), db = new Map()
  const calls = [], products = []
  const care = { exports: {} }
  vm.runInNewContext(fs.readFileSync(path.join(root, 'pocketbase/hooks/lib/customer_care.js'), 'utf8'), { exports: care.exports })
  const fields = names.map(name => ({ name, type: 'text', max }))
  fields.getByName = name => fields.find(f => f.name === name)
  const collection = { name: 'ai_agent_configs', fields }
  let seq = 0
  class Record {
    constructor(col) { this.col = col; this.id = String(++seq); this.data = {} }
    set(k, v) { this.data[k] = v }
    get(k) { return this.data[k] }
    getString(k) { return String(this.data[k] ?? '') }
  }
  const app = {
    findRecordsByFilter: name => name === 'products' ? products : [],
    findCollectionByNameOrId: name => name === collection.name ? collection : { name },
    findFirstRecordByFilter(name, filter, params) {
      const raw = db.get(name + ':' + params.c)
      if (!raw) throw Error('no rows')
      const row = JSON.parse(raw), rec = new Record(collection)
      rec.id = row.id; rec.data = row.data
      return rec
    },
    save(rec) {
      if (rec === collection) return
      if (rec.col.name !== collection.name) return
      for (const f of fields) {
        if (Array.from(rec.getString(f.name)).length > (f.max || 5000)) throw Error('validation_max_text_constraint')
      }
      db.set(collection.name + ':' + rec.getString('companyId'), JSON.stringify({ id: rec.id, data: rec.data }))
    },
  }
  const agent = {
    getOrCreateConversation: ({ id }) => ({ id: id || 'isolated-conversation' }),
    chat: payload => { calls.push(payload); return { content: 'SPY: not a real AI answer', conversation_id: payload.conversation_id } },
  }
  const context = { $app: app, Record, console, __hooks: 'hooks',
    require: modulePath => {
      if (modulePath === 'hooks/lib/customer_care.js') return care.exports
      assert.equal(modulePath, 'hooks/lib/catalog_context.js')
      const mod = { exports: {} }
      vm.runInNewContext(fs.readFileSync(path.join(root, 'pocketbase/hooks/lib/catalog_context.js'), 'utf8'), { exports: mod.exports })
      return mod.exports
    },
    $ai: { agent: () => agent }, routerAdd: (method, url, fn) => routes.set(method + ' ' + url, fn) }
  vm.runInNewContext(source, context)
  return {
    fields, collection, db, calls, products,
    migrate() { vm.runInNewContext(migration, { migrate: up => up(app) }) },
    request(method, url, body = {}, role = 'company_admin', company = 'isolated-a') {
      const auth = role === null ? null : { id: 'isolated-user', get: k => k === 'role' ? role : company, email: () => 'test@example.invalid' }
      return routes.get(method + ' ' + url)({ auth, requestInfo: () => ({ body }), request: { method, url: { path: url, query: () => ({ get: k => body[k] }) } }, json: (status, data) => ({ status, data }) })
    },
  }
}
const long = 'Regra humanizada: atenção, ação e empatia 😊.\n'.repeat(900) + 'FIM EXATO'
const persona = { agentName: 'Clara', tone: long, salesRules: long, handoffRules: long, knowledge: long }
test('reproduces the old zero-max failure, then migration permits exact long round trip', () => {
  const h = harness(0)
  assert.throws(() => h.request('POST', '/backend/v1/ai/agent/persona', persona), /max_text/)
  h.migrate()
  assert.equal(h.request('POST', '/backend/v1/ai/agent/persona', persona).status, 200)
  const loaded = h.request('GET', '/backend/v1/ai/agent/persona').data
  for (const k of Object.keys(persona)) assert.equal(loaded[k], persona[k])
  assert.ok(long.length > 25000)
})
for (const url of ['/backend/v1/ai/persona', '/backend/v1/ai/agent/persona']) {
  test(url + ': exact create/update, independent fields, and explicit empty salesRules', () => {
    const h = harness()
    assert.equal(h.request('POST', url, persona).status, 200)
    const updated = { ...persona, salesRules: '', rules: 'old legacy value', knowledge: long + '\nNEW' }
    assert.equal(h.request('POST', url, updated).status, 200)
    const loaded = h.request('GET', '/backend/v1/ai/agent/persona').data
    assert.equal(loaded.salesRules, '')
    assert.equal(loaded.knowledge, updated.knowledge)
    assert.equal(loaded.handoffRules, persona.handoffRules)
  })
  test(url + ': authentication, role and company boundaries unchanged', () => {
    const h = harness()
    assert.equal(h.request('POST', url, persona, null).status, 401)
    assert.equal(h.request('POST', url, persona, 'attendant').status, 403)
    h.request('POST', url, { ...persona, companyId: 'isolated-b' })
    assert.equal(h.request('GET', '/backend/v1/ai/agent/persona', {}, 'company_admin', 'isolated-b').data.agentName, '')
    assert.equal(h.request('GET', '/backend/v1/ai/agent/persona').data.agentName, 'Clara')
  })
  test(url + ': 200000 accepted, 200001 rejected without changing saved data', () => {
    const h = harness()
    assert.equal(h.request('POST', url, { ...persona, knowledge: 'á'.repeat(200000) }).status, 200)
    assert.equal(h.request('POST', url, { ...persona, knowledge: 'á'.repeat(200001) }).status, 400)
    assert.equal(h.request('GET', '/backend/v1/ai/agent/persona').data.knowledge, 'á'.repeat(200000))
  })
}
test('schema and migration agree, migration is idempotent and preserves larger capacity', () => {
  const schema = JSON.parse(fs.readFileSync(path.join(root, 'src/lib/pocketbase/schema.json')))
  const col = schema.collections.find(c => c.name === 'ai_agent_configs')
  for (const name of names) assert.equal(col.fields.find(f => f.name === name).max, 200000)
  const h = harness(0)
  h.fields[0].max = 300000
  h.migrate(); h.migrate()
  assert.equal(h.fields[0].max, 300000)
  assert.equal(h.fields[1].max, 200000)
  assert.equal(h.db.size, 0)
})
for (const url of ['/backend/v1/ai/test-chat', '/backend/v1/ai/agent/chat']) {
  test(url + ': shared care policy and fresh context delivered on new AND existing conversations', () => {
    const h = harness()
    h.request('POST', '/backend/v1/ai/agent/persona', persona)
    let name = 'Produto isolado A'
    h.products.push({ id: 'product-test', getString: key => key === 'name' ? name : '' })
    assert.equal(h.request('POST', url, { message: 'Olá' }).status, 200)
    assert.ok(h.calls[0].message.includes('ATENDIMENTO NATURAL'))
    assert.ok(h.calls[0].message.includes(long))
    assert.ok(h.calls[0].message.includes('Produto isolado A'))
    name = 'Produto isolado B'
    h.request('POST', '/backend/v1/ai/agent/persona', { ...persona, tone: 'TOM ATUALIZADO' })
    assert.equal(h.request('POST', url, { message: 'quais produtos temos?', conversationId: 'isolated-conversation' }).status, 200)
    assert.equal(h.calls[1].conversation_id, 'isolated-conversation')
    assert.ok(h.calls[1].message.includes('TOM ATUALIZADO'))
    assert.ok(h.calls[1].message.includes('Produto isolado B'))
    assert.ok(!h.calls[1].message.includes('Produto isolado A'))
    assert.ok(h.calls[1].message.includes('Não acrescente preços, descontos, planos, kits ou links.'))
  })
}
test('WhatsApp dispatch uses the same policy module without changing signature validation or transport', () => {
  const source = fs.readFileSync(path.join(root, 'pocketbase/hooks/whatsapp_webhook.pb.js'), 'utf8')
  const routes = new Map()
  vm.runInNewContext(source, { routerAdd: (method, url, callback) => routes.set(method + ' ' + url, callback) })
  const callback = routes.get('POST /backend/v1/whatsapp/webhook/{companyId}').toString()
  assert.ok(callback.includes("require(__hooks + '/lib/customer_care.js')"))
  assert.ok(callback.includes('care.buildMessage(persona, msgBody)'))
  // Wiring test only: does not execute webhook, Meta transport, or native AI.
})
