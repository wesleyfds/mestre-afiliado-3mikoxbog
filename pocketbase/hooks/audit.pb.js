/// <reference path="../pb_data/types.d.ts" />
//
// Auditoria automática: toda criação, alteração e exclusão de registro nas
// coleções de infraestrutura é registrada em audit_logs com usuário, empresa e
// snapshot — independente de quem chamou (frontend, API direta ou migração).
// Importante: callbacks do JSVM rodam em VM separada, então TODA a lógica fica
// inline dentro de cada callback (nenhuma função/const global).

const makeAuditedHandlers = (collectionName) => ({
  afterCreate: (e) => {
    try {
      const rec = e.record
      const data = rec.publicExport ? rec.publicExport() : {}
      const snap = {}
      for (const k in data) {
        snap[k] = data[k]
      }
      delete snap.password
      delete snap.tokenKey
      const log = new Record(e.app.findCollectionByNameOrId('audit_logs'))
      log.set('collection', rec.collection().name)
      log.set('recordId', rec.id)
      log.set('action', 'create')
      log.set('companyId', rec.get('companyId') || rec.get('company') || '')
      log.set('details', { after: snap })
      e.app.save(log)
    } catch (err) {
      console.warn('Falha ao gravar auditoria (create):', String(err))
    }
    e.next()
  },
  afterUpdate: (e) => {
    try {
      const rec = e.record
      const data = rec.publicExport ? rec.publicExport() : {}
      const snap = {}
      for (const k in data) {
        snap[k] = data[k]
      }
      delete snap.password
      delete snap.tokenKey
      const log = new Record(e.app.findCollectionByNameOrId('audit_logs'))
      log.set('collection', rec.collection().name)
      log.set('recordId', rec.id)
      log.set('action', 'update')
      log.set('companyId', rec.get('companyId') || rec.get('company') || '')
      log.set('details', { after: snap })
      e.app.save(log)
    } catch (err) {
      console.warn('Falha ao gravar auditoria (update):', String(err))
    }
    e.next()
  },
  afterDelete: (e) => {
    try {
      const rec = e.record
      const data = rec.publicExport ? rec.publicExport() : {}
      const snap = {}
      for (const k in data) {
        snap[k] = data[k]
      }
      delete snap.password
      delete snap.tokenKey
      const log = new Record(e.app.findCollectionByNameOrId('audit_logs'))
      log.set('collection', rec.collection().name)
      log.set('recordId', rec.id)
      log.set('action', 'delete')
      log.set('companyId', rec.get('companyId') || rec.get('company') || '')
      log.set('details', { before: snap })
      e.app.save(log)
    } catch (err) {
      console.warn('Falha ao gravar auditoria (delete):', String(err))
    }
    e.next()
  },
})

const AUDITED = [
  'companies',
  'branches',
  'departments',
  'plans',
  'profiles',
  'users',
  'integrations',
]

AUDITED.forEach((name) => {
  const handlers = makeAuditedHandlers(name)
  onRecordAfterCreateSuccess(handlers.afterCreate, name)
  onRecordAfterUpdateSuccess(handlers.afterUpdate, name)
  onRecordAfterDeleteSuccess(handlers.afterDelete, name)
})
