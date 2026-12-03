/// <reference path="../pb_data/types.d.ts" />
//
// OpenAI — prova real da credencial da empresa (usada pela Clara: transcrição
// de áudio, voz/TTS e chat). A chave NUNCA volta em claro: o teste usa a chave
// SALVA (descriptografada só aqui no servidor) ou a digitada no formulário.
//
// POST /backend/v1/ai/openai/test
//   body: { companyId?, apiKey? }  (apiKey = só quando o admin quer testar a
//   chave digitada ANTES de salvar; sem ela, testa a chave salva)
//   → { ok: true, models: <n> } | { ok: false, status, error }
//
// IMPORTANTE: callbacks do JSVM rodam em VM separada — TODA a lógica fica
// inline dentro de cada callback.

routerAdd('POST', '/backend/v1/ai/openai/test', (e) => {
  const auth = e.auth
  if (!auth) return e.json(401, { error: 'Não autenticado.' })

  const role = auth.get('role') || ''
  if (role !== 'superadmin' && role !== 'company_admin') {
    return e.json(403, { error: 'Apenas administradores podem testar a credencial OpenAI.' })
  }

  // Defaults PRIMEIRO, corpo por último.
  const body = Object.assign(
    { companyId: '', apiKey: '' },
    (e.requestInfo() && e.requestInfo().body) || {},
  )
  let companyId = String(auth.get('companyId') || '')
  if (role === 'superadmin' && body.companyId) companyId = String(body.companyId)
  if (!companyId) return e.json(400, { error: 'Nenhuma empresa ativa para testar.' })
  if (role !== 'superadmin' && companyId !== String(auth.get('companyId') || '')) {
    return e.json(403, { error: 'Você não tem acesso a esta empresa.' })
  }

  let apiKey = String(body.apiKey || '').trim()
  if (!apiKey) {
    // Chave SALVA (nunca em claro para o frontend — só usada aqui dentro).
    try {
      const integ = $app.findFirstRecordByFilter(
        'integrations',
        "companyId = {:c} && provider = 'openai'",
        { c: companyId },
      )
      if (!integ) {
        return e.json(400, { error: 'Credencial OpenAI não configurada para esta empresa.' })
      }
      const credRec = $app.findFirstRecordByFilter(
        'integration_credentials',
        'integration = {:i}',
        {
          i: integ.id,
        },
      )
      // encryptedPayload é campo json: ler com getString + JSON.parse.
      let cipherTxt = String(credRec.getString('encryptedPayload') || '')
      try {
        const parsed = JSON.parse(cipherTxt)
        if (typeof parsed === 'string' && parsed) cipherTxt = parsed
      } catch (_) {}
      // Decrypt resiliente: env fixa primeiro, derivada como fallback.
      const envKey = $os.getenv('MA_ENCRYPTION_KEY') || ''
      const derKey = $security.hs256('ma-enc', $app.settings().meta.appName + '::ma').slice(0, 32)
      let plainTxt = ''
      if (envKey.length === 32) {
        try {
          plainTxt = $security.decrypt(cipherTxt, envKey)
        } catch (_) {}
      }
      if (!plainTxt) plainTxt = $security.decrypt(cipherTxt, derKey)
      apiKey = String((JSON.parse(plainTxt) || {}).apiKey || '')
    } catch (err) {
      return e.json(400, {
        error:
          'Credencial OpenAI não salva ou ilegível. Salve a chave antes de testar. (' +
          String(err) +
          ')',
      })
    }
  }
  if (!apiKey) return e.json(400, { error: 'Sem API Key para testar (digitada ou salva).' })

  // Chamada REAL à OpenAI (listagem de models).
  let res = null
  try {
    res = $http.send({
      url: 'https://api.openai.com/v1/models',
      method: 'GET',
      headers: { Authorization: 'Bearer ' + apiKey },
      timeout: 20,
    })
  } catch (err) {
    return e.json(502, { ok: false, error: 'Falha de rede ao chamar a OpenAI: ' + String(err) })
  }

  if (res.statusCode >= 200 && res.statusCode < 300) {
    let models = 0
    try {
      const js = JSON.parse(String(res.raw || '{}'))
      models = (js.data && js.data.length) || 0
    } catch (_) {}
    try {
      const log = new Record($app.findCollectionByNameOrId('audit_logs'))
      log.set('collection', 'integrations')
      log.set('recordId', companyId)
      log.set('action', 'update')
      log.set('companyId', companyId)
      log.set('actorId', auth.id)
      log.set('actorEmail', auth.email())
      log.set('details', { operation: 'openai_key_tested', ok: true })
      $app.save(log)
    } catch (_) {}
    return e.json(200, { ok: true, models })
  }

  let oaiErr = String(res.raw || '').slice(0, 300)
  try {
    const pj = JSON.parse(String(res.raw || '{}'))
    if (pj.error && pj.error.message) {
      oaiErr = String(pj.error.message) + (pj.error.code ? ' (código ' + pj.error.code + ')' : '')
    }
  } catch (_) {}
  return e.json(200, {
    ok: false,
    status: res.statusCode,
    error: oaiErr || 'A OpenAI recusou a requisição.',
  })
})
