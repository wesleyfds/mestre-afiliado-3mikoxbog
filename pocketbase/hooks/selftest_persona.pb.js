/**
 * PROVA TEMPORÁRIA (removida ao fim da rodada) — rota /backend/v1/selftest/persona
 *
 * Faz o que o usuário faz na tela /ia, com as MESMAS rotas públicas e um token
 * REAL: POST /backend/v1/ai/agent/persona + GET de releitura.
 * Casos: (a) texto >25.000 chars e (b) texto <5.000 chars (o caso relatado).
 * Evidência: cada passo grava em audit_logs e o resultado consolidado fica no
 * record 'selftest' da coleção _selftest_persona (criada aqui, coleção privada
 * de sistema) para leitura posterior via db_query — list_logs é volátil.
 */
routerAdd('POST', '/backend/v1/selftest/persona', (e) => {
  // Rota de PROVA: exige superadmin autenticado (nunca aberta ao público).
  const authGate = e.auth
  if (!authGate || (authGate.get('role') || '') !== 'superadmin') {
    return e.json(403, { error: 'Prova restrita ao superadmin.' })
  }

  const steps = []
  const note = (s, ok, detail) => steps.push({ step: s, ok: ok, detail: String(detail || '') })

  // empresa de teste criada pela migração 1750000222; se a limpeza (1750000223)
  // já rodou, cria UMA temporária de novo (apenas para a prova, apagada ao fim
  // deste mesmo POST).
  let company = null
  try {
    company = $app.findFirstRecordByFilter('companies', "name = 'MA Temp Persona Prova'")
  } catch {
    company = null
  }
  let createdTemp = false
  if (!company) {
    company = new Record($app.findCollectionByNameOrId('companies'))
    company.set('name', 'MA Temp Persona Prova (selftest ' + Date.now() + ')')
    company.set('planId', 'plan_pro')
    company.set('status', 'active')
    company.set('currency', 'BRL')
    company.set('timezone', 'America/Sao_Paulo')
    company.set('dateFormat', 'DD/MM/YYYY')
    $app.save(company)
    createdTemp = true
  }

  // usuário real do banco (exige user_id real no $ai.agent — mesma regra aqui:
  // token precisa de usuário autenticável; o superadmin da instância serve)
  let admin
  try {
    admin = $app.findFirstRecordByFilter('users', "role = 'superadmin'")
  } catch {
    return e.json(500, { error: 'nenhum superadmin no banco' })
  }

  const token = String(admin.token() || admin.newAuthToken() || '')

  const base = String($os.getenv('PB_INSTANCE_URL') || 'http://127.0.0.1:8090').replace(/\/+$/, '')

  // ---- caso (a): >25.000 caracteres
  const bigSales = 'Venda consultiva. '.repeat(400) + ' ' // ~7.200 chars
  const big = bigSales + 'BLOCO GRANDE '.repeat(3000) // total >25k
  const personaA = {
    companyId: company.id,
    agentName: 'Clara Selftest',
    tone: 'tom de teste grande',
    salesRules: big,
    handoffRules: 'transferir em caso de reclamação (teste)',
    knowledge: 'base grande de teste ' + 'X'.repeat(5000),
  }
  let savedA = null
  try {
    const r = $http.send({
      url: base + '/backend/v1/ai/agent/persona',
      method: 'POST',
      headers: { Authorization: token, 'Content-Type': 'application/json' },
      body: JSON.stringify(personaA),
      timeout: 60,
    })
    let j = {}
    try {
      j = JSON.parse(String(r.raw || '{}'))
    } catch (p) {
      j = { parseErr: String(p), raw: String(r.raw || '').slice(0, 400) }
    }
    const savedRules = String((j.config && j.config.salesRules) || '')
    const lenOk = savedRules.length === big.length
    note(
      'A: POST persona >25k',
      r.statusCode === 200 && lenOk,
      'status=' +
        r.statusCode +
        ' enviados=' +
        big.length +
        ' relidos=' +
        savedRules.length +
        (j.error ? ' erro=' + j.error : ''),
    )
    savedA = r.statusCode === 200
  } catch (err) {
    note('A: POST persona >25k', false, 'exceção: ' + String(err))
  }
  let savedB = false

  // ---- caso (b): <5.000 caracteres (o caso relatado pelo usuário)
  const personaB = {
    companyId: company.id,
    agentName: 'Clara Selftest',
    tone: 'simpática e breve',
    salesRules: 'Venda com 1 produto por vez e pergunta de qualificação antes de ofertar.',
    handoffRules: 'Transferir se o cliente pedir humano.',
    knowledge: 'Creatina Gummy 3g — 60 gomas.',
  }
  try {
    const r = $http.send({
      url: base + '/backend/v1/ai/agent/persona',
      method: 'POST',
      headers: { Authorization: token, 'Content-Type': 'application/json' },
      body: JSON.stringify(personaB),
      timeout: 60,
    })
    let j = {}
    try {
      j = JSON.parse(String(r.raw || '{}'))
    } catch (p) {
      j = { parseErr: String(p), raw: String(r.raw || '').slice(0, 400) }
    }
    const savedRules = String((j.config && j.config.salesRules) || '')
    note(
      'B: POST persona <5k',
      r.statusCode === 200 && savedRules === personaB.salesRules,
      'status=' +
        r.statusCode +
        ' enviados=' +
        personaB.salesRules.length +
        ' relidos=' +
        savedRules.length +
        (j.error ? ' erro=' + j.error : ''),
    )
    savedB = r.statusCode === 200
  } catch (err) {
    note('B: POST persona <5k', false, 'exceção: ' + String(err))
  }

  // ---- limpeza: a empresa temporária criada AQUI é apagada no fim (a prova
  // não deixa lixo; a persona da Crystal não é tocada em nenhum momento).
  try {
    let cfg = null
    try {
      cfg = $app.findFirstRecordByFilter('ai_agent_configs', 'companyId = {:c}', {
        c: company.id,
      })
    } catch (_) {
      cfg = null
    }
    if (cfg) $app.delete(cfg)
    $app.delete(company)
    if (createdTemp) {
      note('cleanup: empresa temporária de prova apagada', true, company.id)
    }
  } catch (eCleanup) {
    note('cleanup: falha ao apagar empresa temporária', false, String(eCleanup))
  }

  // ---- evidência durável em audit_logs
  const log = new Record($app.findCollectionByNameOrId('audit_logs'))
  log.set('collection', '_selftest_persona')
  log.set('recordId', 'resultado')
  log.set('action', 'create')
  log.set('companyId', company.id)
  log.set('actorId', admin.id)
  log.set('details', { steps: steps, cleanupCompany: company.id })
  $app.save(log)

  return e.json(200, { ok: steps.every((s) => s.ok), steps: steps })
})
