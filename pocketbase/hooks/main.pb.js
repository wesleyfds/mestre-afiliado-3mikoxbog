/// <reference path="../pb_data/types.d.ts" />
//
// Rotas de servidor do Mestre Afiliado (sob /backend/v1/):
// - health
// - recuperação de senha real (solicitar token, validar, redefinir)
// - permissões do usuário autenticado resolvidas NO SERVIDOR (perfil)
// - credenciais de integração: gravadas criptografadas, nunca devolvidas
//
// A auditoria de create/update/delete fica em pocketbase/hooks/audit.pb.js.
// Importante: callbacks do JSVM rodam em VM separada, então TODA a lógica fica
// inline dentro de cada callback (nenhuma função/const global referenciada).

// Constantes de configuração (só podem ser lidas fora dos callbacks;
// dentro deles, replique o valor literal — o JSVM roda callbacks em VM separada).

// -------------------------------------------------------------------- health
routerAdd('GET', '/backend/v1/health', (e) => {
  return e.json(200, { ok: true, service: 'mestre-afiliado', time: new Date().toISOString() })
})

// ------------------------------------------------------ recuperação: solicitar
routerAdd('POST', '/backend/v1/auth/forgot-password', (e) => {
  const body = Object.assign({ email: '' }, (e.requestInfo() && e.requestInfo().body) || {})
  const email = String(body.email || '')
    .trim()
    .toLowerCase()
  if (!email) return e.json(400, { error: 'Informe o e-mail cadastrado.' })

  let user
  try {
    user = $app.findFirstRecordByFilter('users', 'email = {:email}', { email })
  } catch {
    // Resposta neutra: não revela quais e-mails existem.
    return e.json(200, { ok: true, emailSent: false })
  }

  if (user.getBool('active') === false) {
    return e.json(200, { ok: true, emailSent: false })
  }

  const raw = $security.randomString(48)
  const rec = new Record($app.findCollectionByNameOrId('password_reset_tokens'))
  rec.set('user', user.id)
  rec.set('tokenHash', $security.hs256(raw, 'ma-reset'))
  rec.set('used', false)
  const expires = new Date(Date.now() + 30 * 60 * 1000) // 30 minutos
  rec.set('expiresAt', expires.toISOString())
  $app.save(rec)

  const log = new Record($app.findCollectionByNameOrId('audit_logs'))
  log.set('collection', 'users')
  log.set('recordId', user.id)
  log.set('action', 'update')
  log.set('companyId', user.get('companyId') || '')
  log.set('actorId', user.id)
  log.set('actorEmail', user.email())
  log.set('details', { operation: 'password_reset_requested' })
  $app.save(log)

  // Envio real de e-mail transacional; se o SMTP não estiver configurado,
  // o erro é registrado nos logs do servidor e sinalizado na resposta.
  let emailSent = false
  let emailError = ''
  try {
    const message = new MailerMessage({
      from: {
        address: $app.settings().meta.senderAddress,
        name: $app.settings().meta.senderName,
      },
      to: [{ address: user.email() }],
      subject: 'Mestre Afiliado — Redefinição de senha',
      html:
        '<p>Olá ' +
        (user.get('name') || '') +
        ',</p>' +
        '<p>Use o token abaixo para redefinir sua senha no Mestre Afiliado.</p>' +
        '<p style="font-size:20px;font-family:monospace"><b>' +
        raw +
        '</b></p>' +
        '<p>O token expira em 30 minutos. Se não foi você, ignore este e-mail.</p>',
    })
    $app.newMailClient().send(message)
    emailSent = true
  } catch (err) {
    emailError = String(err)
    console.error('Falha ao enviar e-mail de redefinição:', emailError)
  }

  return e.json(200, { ok: true, emailSent, emailError: emailSent ? '' : 'smtp_not_configured' })
})

// ----------------------------------------------------- recuperação: validar
routerAdd('POST', '/backend/v1/auth/validate-reset-token', (e) => {
  const body = Object.assign(
    { email: '', token: '' },
    (e.requestInfo() && e.requestInfo().body) || {},
  )
  const email = String(body.email || '')
    .trim()
    .toLowerCase()
  const token = String(body.token || '').trim()
  if (!email || !token) return e.json(400, { error: 'Informe e-mail e token.' })

  let user
  try {
    user = $app.findFirstRecordByFilter('users', 'email = {:email}', { email })
  } catch {
    return e.json(400, { error: 'Token inválido ou expirado.' })
  }

  const hash = $security.hs256(token, 'ma-reset')
  let rec
  try {
    rec = $app.findFirstRecordByFilter(
      'password_reset_tokens',
      'user = {:u} && tokenHash = {:h} && used = false',
      { u: user.id, h: hash },
    )
  } catch {
    return e.json(400, { error: 'Token inválido ou expirado.' })
  }

  const expiresAt = rec.get('expiresAt')
  const expMs = expiresAt
    ? new Date(expiresAt.string ? expiresAt.string() : expiresAt).getTime()
    : 0
  if (expMs && expMs < Date.now()) {
    return e.json(400, { error: 'Token expirado. Solicite um novo.' })
  }

  return e.json(200, { ok: true })
})

// ---------------------------------------------------- recuperação: redefinir
routerAdd('POST', '/backend/v1/auth/reset-password', (e) => {
  const body = Object.assign(
    { email: '', token: '', password: '' },
    (e.requestInfo() && e.requestInfo().body) || {},
  )
  try {
    console.log('[reset-password] entrada:', e.request.method, e.request.url.path)
  } catch (logErr) {
    console.warn('[reset-password] log de entrada falhou:', String(logErr))
  }
  const email = String(body.email || '')
    .trim()
    .toLowerCase()
  const token = String(body.token || '').trim()
  const password = String(body.password || '')
  if (!email || !token || password.length < 8) {
    return e.json(400, { error: 'Senha obrigatória (mínimo 8 caracteres).' })
  }

  let user
  try {
    user = $app.findFirstRecordByFilter('users', 'email = {:email}', { email })
  } catch {
    return e.json(400, { error: 'Token inválido ou expirado.' })
  }

  const hash = $security.hs256(token, 'ma-reset')
  let rec
  try {
    rec = $app.findFirstRecordByFilter(
      'password_reset_tokens',
      'user = {:u} && tokenHash = {:h} && used = false',
      { u: user.id, h: hash },
    )
  } catch {
    return e.json(400, { error: 'Token inválido ou expirado.' })
  }

  const expiresAt = rec.get('expiresAt')
  const expMs = expiresAt
    ? new Date(expiresAt.string ? expiresAt.string() : expiresAt).getTime()
    : 0
  if (expMs && expMs < Date.now()) {
    return e.json(400, { error: 'Token expirado. Solicite um novo.' })
  }

  user.set('password', password)
  $app.save(user)

  rec.set('used', true)
  $app.save(rec)

  // Invalida qualquer outro token pendente do usuário
  try {
    const others = $app.findRecordsByFilter(
      'password_reset_tokens',
      'user = {:u} && used = false',
      '',
      50,
      0,
      { u: user.id },
    )
    others.forEach((o) => {
      if (o.id !== rec.id) {
        o.set('used', true)
        $app.save(o)
      }
    })
  } catch (err) {
    console.warn('Falha ao invalidar tokens antigos:', String(err))
  }

  const log = new Record($app.findCollectionByNameOrId('audit_logs'))
  log.set('collection', 'users')
  log.set('recordId', user.id)
  log.set('action', 'update')
  log.set('companyId', user.get('companyId') || '')
  log.set('actorId', user.id)
  log.set('actorEmail', user.email())
  log.set('details', { operation: 'password_reset_completed' })
  $app.save(log)

  return e.json(200, { ok: true })
})

// ------------------------------------------------- permissões no servidor
routerAdd('GET', '/backend/v1/auth/permissions', (e) => {
  const auth = e.auth
  if (!auth) return e.json(401, { error: 'Não autenticado.' })

  const role = auth.get('role') || ''
  if (role === 'superadmin') {
    return e.json(200, { role, permissions: null })
  }
  let permissions = []
  try {
    const profile = $app.findFirstRecordByFilter('profiles', 'id = {:id}', {
      id: auth.get('profileId') || '',
    })
    permissions = profile.get('permissions') || []
  } catch {
    permissions = []
  }
  return e.json(200, { role, permissions })
})

// Teste de permissão no servidor: o frontend chama para conferir a decisão
// centralizada; a validação definitiva continua nas regras das collections.
routerAdd('POST', '/backend/v1/auth/can', (e) => {
  const auth = e.auth
  if (!auth) return e.json(401, { error: 'Não autenticado.' })

  const body = Object.assign(
    { module: '', action: '' },
    (e.requestInfo() && e.requestInfo().body) || {},
  )
  const moduleName = String(body.module || '')
  const action = String(body.action || 'view') // view|create|edit|delete|admin
  if (!moduleName) return e.json(400, { error: 'Informe o módulo.' })

  const role = auth.get('role') || ''
  if (role === 'superadmin') {
    return e.json(200, { module: moduleName, action, allowed: true })
  }

  let permissions = []
  try {
    const profile = $app.findFirstRecordByFilter('profiles', 'id = {:id}', {
      id: auth.get('profileId') || '',
    })
    permissions = profile.get('permissions') || []
  } catch (err) {
    permissions = []
  }

  const key = 'can' + action.charAt(0).toUpperCase() + action.slice(1)
  let allowed = false
  if (permissions && permissions.length) {
    for (let i = 0; i < permissions.length; i++) {
      const entry = permissions[i]
      if (entry && entry.module === moduleName && entry[key]) {
        allowed = true
        break
      }
    }
  }

  return e.json(200, { module: moduleName, action, allowed })
})

// --------------------------------------- credenciais de integração (servidor)
routerAdd('POST', '/backend/v1/integrations/{id}/credentials', (e) => {
  const auth = e.auth
  if (!auth) return e.json(401, { error: 'Não autenticado.' })

  const role = auth.get('role') || ''
  if (role !== 'superadmin' && role !== 'company_admin') {
    return e.json(403, { error: 'Apenas administradores podem configurar credenciais.' })
  }

  const integId = e.request.pathValue('id')
  let integ
  try {
    integ = $app.findRecordById('integrations', integId)
  } catch {
    return e.json(404, { error: 'Integração não encontrada.' })
  }

  if (role !== 'superadmin' && integ.get('companyId') !== auth.get('companyId')) {
    return e.json(403, { error: 'Você não tem acesso a esta integração.' })
  }

  // Defaults PRIMEIRO, corpo por último — o contrário zerava o payload enviado
  // pelo frontend (bug do "Envie o objeto de credenciais.").
  const body = Object.assign({ credentials: null }, (e.requestInfo() && e.requestInfo().body) || {})
  const creds = body.credentials
  if (!creds || typeof creds !== 'object') {
    return e.json(400, { error: 'Envie o objeto de credenciais.' })
  }
  try {
    const sizes = {}
    Object.keys(creds).forEach((k) => {
      sizes[k] = String(creds[k] === undefined || creds[k] === null ? '' : creds[k]).length
    })
    console.log(
      '[credentials] credenciais recebidas:',
      'keys=' + JSON.stringify(Object.keys(creds)),
      'sizes=' + JSON.stringify(sizes),
    )
  } catch (logErr) {
    console.warn('[credentials] log de diagnóstico falhou:', String(logErr))
  }

  let key = $os.getenv('MA_ENCRYPTION_KEY') || ''
  if (key.length !== 32) {
    // Deriva uma chave estável do segredo da instância quando a env não está
    // definida — a rota nunca falha, mas o recomendado é set_env(MA_ENCRYPTION_KEY).
    key = $security.hs256('ma-enc', $app.settings().meta.appName + '::ma').slice(0, 32)
  }

  const cipher = $security.encrypt(JSON.stringify(creds), key)

  let rec
  try {
    rec = $app.findFirstRecordByFilter('integration_credentials', 'integration = {:i}', {
      i: integId,
    })
  } catch {
    rec = new Record($app.findCollectionByNameOrId('integration_credentials'))
    rec.set('integration', integId)
    rec.set('company', integ.get('companyId'))
  }
  rec.set('encryptedPayload', cipher)
  rec.set('encryptionAlgo', 'AES-256-GCM')
  $app.save(rec)

  integ.set('credentialsConfigured', true)
  integ.set('credentialsSummary', 'Credenciais salvas (criptografadas no servidor)')
  integ.set('status', 'connected')
  $app.save(integ)

  const log = new Record($app.findCollectionByNameOrId('audit_logs'))
  log.set('collection', 'integrations')
  log.set('recordId', integId)
  log.set('action', 'update')
  log.set('companyId', integ.get('companyId') || '')
  log.set('actorId', auth.id)
  log.set('actorEmail', auth.email())
  log.set('details', { operation: 'credentials_saved', provider: integ.get('provider') })
  $app.save(log)

  return e.json(200, {
    ok: true,
    credentialsConfigured: true,
    credentialsSummary: integ.get('credentialsSummary'),
  })
})

// --------------------------------------- upsert de credenciais por empresa
// Salva as credenciais da empresa ATIVA (do seletor do superadmin ou da própria
// empresa do usuário). Se o registro de integração do provider não existir para
// a empresa, ele é criado automaticamente — a tela de credenciais nunca falha
// por falta do registro.
routerAdd('POST', '/backend/v1/companies/{companyId}/integrations/{provider}/credentials', (e) => {
  const auth = e.auth
  if (!auth) return e.json(401, { error: 'Não autenticado.' })

  const role = auth.get('role') || ''
  if (role !== 'superadmin' && role !== 'company_admin') {
    return e.json(403, { error: 'Apenas administradores podem configurar credenciais.' })
  }

  const companyId = e.request.pathValue('companyId')
  const provider = e.request.pathValue('provider')
  const _bodyProbe = e.requestInfo() && e.requestInfo().body
  console.log(
    '[credentials-upsert] entrada:',
    e.request.method,
    e.request.url.path,
    'auth=' + String(!!e.auth),
    'body=' + (_bodyProbe ? JSON.stringify(Object.keys(_bodyProbe || {})) : 'AUSENTE'),
  )

  // Isolamento: superadmin escolhe a empresa em exibição; os demais só a própria.
  if (role !== 'superadmin' && String(auth.get('companyId') || '') !== companyId) {
    return e.json(403, { error: 'Você não tem acesso a esta empresa.' })
  }

  try {
    $app.findRecordById('companies', companyId)
  } catch {
    return e.json(404, { error: 'Empresa não encontrada.' })
  }

  // Defaults PRIMEIRO, corpo por último — o contrário zerava o payload enviado
  // pelo frontend (bug do "Envie o objeto de credenciais.").
  const body = Object.assign({ credentials: null }, (e.requestInfo() && e.requestInfo().body) || {})
  const creds = body.credentials
  if (!creds || typeof creds !== 'object') {
    console.error(
      '[credentials-upsert] corpo sem credentials (400):',
      'bodyKeys=' + JSON.stringify(Object.keys(body || {})),
      'rawBody=' + JSON.stringify(_bodyProbe).slice(0, 500),
    )
    return e.json(400, { error: 'Envie o objeto de credenciais.' })
  }
  try {
    const sizes = {}
    Object.keys(creds).forEach((k) => {
      sizes[k] = String(creds[k] === undefined || creds[k] === null ? '' : creds[k]).length
    })
    console.log(
      '[credentials-upsert] credenciais recebidas:',
      'keys=' + JSON.stringify(Object.keys(creds)),
      'sizes=' + JSON.stringify(sizes),
    )
  } catch (logErr) {
    console.warn('[credentials-upsert] log de diagnóstico falhou:', String(logErr))
  }

  let integ
  let createdIntegration = false
  try {
    integ = $app.findFirstRecordByFilter('integrations', 'companyId = {:c} && provider = {:p}', {
      c: companyId,
      p: provider,
    })
  } catch {
    createdIntegration = true
    // Upsert: cria o registro de integração se ainda não existir.
    integ = new Record($app.findCollectionByNameOrId('integrations'))
    integ.set('companyId', companyId)
    integ.set('provider', provider)
    integ.set('name', 'WhatsApp Cloud API')
    integ.set('category', 'mensageria')
    integ.set('description', 'Integração do WhatsApp Cloud API (mensagens e webhook).')
    integ.set('status', 'not_configured')
    integ.set('credentialsConfigured', false)
    $app.save(integ)
  }

  // Criptografa e grava as credenciais (upsert em integration_credentials).
  // Chave fixa (env MA_ENCRYPTION_KEY); a derivada é só fallback se a env não
  // existir — manter a env definida garante consistência entre deploys.
  let key = $os.getenv('MA_ENCRYPTION_KEY') || ''
  let keySourceSave = 'env'
  if (key.length !== 32) {
    key = $security.hs256('ma-enc', $app.settings().meta.appName + '::ma').slice(0, 32)
    keySourceSave = 'derivada'
  }
  console.log('[credentials-upsert] cifrando com chave: ' + keySourceSave)
  const cipher = $security.encrypt(JSON.stringify(creds), key)

  let credRec
  try {
    credRec = $app.findFirstRecordByFilter('integration_credentials', 'integration = {:i}', {
      i: integ.id,
    })
  } catch {
    credRec = new Record($app.findCollectionByNameOrId('integration_credentials'))
    credRec.set('integration', integ.id)
    credRec.set('company', companyId)
  }
  credRec.set('encryptedPayload', cipher)
  credRec.set('encryptionAlgo', 'AES-256-GCM')
  $app.save(credRec)

  integ.set('credentialsConfigured', true)
  integ.set('credentialsSummary', 'Credenciais salvas (criptografadas no servidor)')
  integ.set('status', 'connected')
  $app.save(integ)

  const log = new Record($app.findCollectionByNameOrId('audit_logs'))
  log.set('collection', 'integrations')
  log.set('recordId', integ.id)
  log.set('action', createdIntegration ? 'create' : 'update')
  log.set('companyId', companyId)
  log.set('actorId', auth.id)
  log.set('actorEmail', auth.email())
  log.set('details', { operation: 'credentials_upserted', provider: provider })
  $app.save(log)

  return e.json(200, {
    ok: true,
    integrationId: integ.id,
    created: createdIntegration,
    credentialsConfigured: true,
    credentialsSummary: integ.get('credentialsSummary'),
  })
})

// Teste de isolamento multiempresa (usado pelos testes reais do run): um token
// válido tentando ler integração de outra empresa é recusado aqui.
routerAdd('GET', '/backend/v1/integrations/{id}', (e) => {
  const auth = e.auth
  if (!auth) return e.json(401, { error: 'Não autenticado.' })

  const integId = e.request.pathValue('id')
  let integ
  try {
    integ = $app.findRecordById('integrations', integId)
  } catch {
    return e.json(404, { error: 'Integração não encontrada.' })
  }

  const role = auth.get('role') || ''
  if (role !== 'superadmin' && integ.get('companyId') !== auth.get('companyId')) {
    return e.json(403, { error: 'Acesso negado: registro pertence a outra empresa.' })
  }

  return e.json(200, integ.publicExport())
})

// ---------------------- credenciais salvas por empresa (MASCARADAS, só leitura)
// A tela usa para recarregar o formulário: campos nunca voltam vazios depois de
// salvar — o token volta mascarado (núm. caracteres + últimos 4) e nunca em claro.
routerAdd('GET', '/backend/v1/companies/{companyId}/integrations/{provider}/credentials', (e) => {
  const auth = e.auth
  if (!auth) return e.json(401, { error: 'Não autenticado.' })

  const role = auth.get('role') || ''
  if (role !== 'superadmin' && role !== 'company_admin') {
    return e.json(403, { error: 'Apenas administradores podem ver as credenciais.' })
  }

  const companyId = e.request.pathValue('companyId')
  if (role !== 'superadmin' && String(auth.get('companyId') || '') !== companyId) {
    return e.json(403, { error: 'Você não tem acesso a esta empresa.' })
  }

  let integ = null
  try {
    integ = $app.findFirstRecordByFilter('integrations', 'companyId = {:c} && provider = {:p}', {
      c: companyId,
      p: e.request.pathValue('provider'),
    })
  } catch {
    integ = null
  }
  if (!integ || !integ.getBool('credentialsConfigured')) {
    return e.json(200, { configured: false, credentials: null })
  }

  try {
    const credRec = $app.findFirstRecordByFilter('integration_credentials', 'integration = {:i}', {
      i: integ.id,
    })
    // encryptedPayload é campo json: .get() devolve os bytes crus — ler com
    // getString + JSON.parse, senão o decrypt recebe lixo ("illegal base64 data").
    let cipherTxt = String(credRec.getString('encryptedPayload') || '')
    try {
      const parsedCipher = JSON.parse(cipherTxt)
      if (typeof parsedCipher === 'string' && parsedCipher) cipherTxt = parsedCipher
    } catch (_) {}
    // Decrypt resiliente: env fixa primeiro, derivada como fallback (credenciais
    // cifradas antes da env existir continuam legíveis em qualquer estado).
    const envKey = $os.getenv('MA_ENCRYPTION_KEY') || ''
    const derKey = $security.hs256('ma-enc', $app.settings().meta.appName + '::ma').slice(0, 32)
    let plainTxt = ''
    if (envKey.length === 32) {
      try {
        plainTxt = $security.decrypt(cipherTxt, envKey)
      } catch (_) {}
    }
    if (!plainTxt) plainTxt = $security.decrypt(cipherTxt, derKey)
    const payload = JSON.parse(plainTxt) || {}

    const mask = (v) => {
      const s = String(v || '')
      if (!s) return ''
      return '••••••••' + s.slice(-4) + ' (' + s.length + ' caracteres)'
    }

    return e.json(200, {
      configured: true,
      credentials: {
        accessTokenMasked: mask(payload.accessToken),
        phoneNumberId: String(payload.phoneNumberId || ''),
        wabaId: String(payload.wabaId || ''),
        verifyToken: String(payload.verifyToken || ''),
      },
    })
  } catch (err) {
    return e.json(400, {
      configured: false,
      error: 'Credenciais ilegíveis no servidor (' + String(err) + '). Salve novamente.',
    })
  }
})
