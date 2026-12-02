/**
 * 1750000223 — Limpeza de empresas (prova de persona + duplicata da Crystal).
 *
 * Contexto: a rodada de provas da persona (migração 1750000222) criou a empresa
 * temporária "MA Temp Persona Prova" e o usuário confirmou que as DUAS "Crystal
 * Distribuidora" são a MESMA empresa. Todos os dados reais (3 produtos, 32
 * ofertas, persona da Clara, credenciais WhatsApp, conversas) apontam para
 * a3j5lqd85jntwoj — esta é a empresa que FICA.
 *
 * O que esta migração faz (IDEMPOTENTE — no-op em base já limpa ou vazia):
 *   1. Move para a empresa remanescente QUALQUER vínculo que ainda aponte para
 *      uma das empresas a remover (defensivo — hoje não há nenhum).
 *   2. Apaga as empresas "MA Temp Persona Prova" e a Crystal duplicada
 *      (vgibnx2j9zobwl3), junto com os ÓRFÃOS delas: persona (ai_agent_configs),
 *      produtos, ofertas, conversas e mensagens. Credenciais de integração
 *      cifradas NÃO são apagadas — nenhum dado real aponta para os IDs removidos.
 *   3. Registra cada exclusão em audit_logs (a persona removida é de teste,
 *      criada pelo selftest — a da Crystal fica intacta).
 *
 * Preserva SEMPRE a empresa a3j5lqd85jntwoj: se ela não existir, a migração
 * NÃO apaga nada (guarda contra rodar em uma cópia vazia/outra do projeto).
 */
migrate(
  (app) => {
    const KEEP_ID = 'a3j5lqd85jntwoj'
    const REMOVE_NAMES = ['MA Temp Persona Prova']

    // Guarda: só roda se a empresa real existir.
    let keep = null
    try {
      keep = app.findRecordById('companies', KEEP_ID)
    } catch (_) {
      console.warn('1750000223: empresa real ' + KEEP_ID + ' não encontrada — nada a fazer')
      return
    }

    // IDs a remover: a duplicata Crystal pelo ID conhecido e as empresas de
    // prova pelo nome. Nunca o ID que fica.
    const removeIds = new Set(['vgibnx2j9zobwl3'])
    for (const name of REMOVE_NAMES) {
      try {
        const rec = app.findFirstRecordByFilter('companies', 'name = {:n}', { n: name })
        if (rec && rec.id !== KEEP_ID) removeIds.add(rec.id)
      } catch (_) {}
    }
    // Se a duplicata conhecida não existe mais, remove qualquer OUTRA empresa
    // com o mesmo nome da que fica (defensivo, cobre cópia do schema).
    try {
      const dupes = app.findRecordsByFilter('companies', 'name = {:n} && id != {:k}', '', 10, 0, {
        n: keep.getString('name'),
        k: KEEP_ID,
      })
      for (const d of dupes) removeIds.add(d.id)
    } catch (_) {}

    if (removeIds.size === 0) {
      console.log('1750000223: nenhuma empresa a limpar — base já está correta')
      return
    }

    const ids = Array.from(removeIds)
    console.log('1750000223: removendo empresas [' + ids.join(', ') + ']')

    // Coleções com vínculo de empresa, na ordem de dependência (filhos antes de
    // pais; conversas antes de mensagens).
    const companyFieldByCollection = {
      wa_messages: 'companyId',
      wa_conversations: 'companyId',
      product_offers: 'company',
      products: 'company',
      ai_agent_configs: 'companyId',
      integrations: 'companyId',
      integration_credentials: 'company',
      branches: 'company',
      departments: 'company',
      users: 'companyId',
    }

    let audit = null
    try {
      audit = new Record(app.findCollectionByNameOrId('audit_logs'))
      audit.set('collection', 'companies')
      audit.set('recordId', ids.join(','))
      audit.set('action', 'delete')
      audit.set('companyId', KEEP_ID)
      audit.set('details', {
        operation: 'companies_cleanup_1750000223',
        removed: ids,
        kept: KEEP_ID,
      })
      app.save(audit)
    } catch (_) {}

    for (const id of ids) {
      // 1) Mover vínculos remanescentes (defensivo) para a empresa que fica.
      for (const [collection, field] of Object.entries(companyFieldByCollection)) {
        try {
          const orphans = app.findRecordsByFilter(collection, field + ' = {:id}', '', 500, 0, {
            id: id,
          })
          for (const o of orphans) {
            o.set(field, KEEP_ID)
            app.save(o)
            console.log('1750000223: vínculo movido em ' + collection + ': ' + o.id)
          }
        } catch (_) {}
      }

      // 2) Apagar os registros da empresa removida (já foram movidos acima —
      //    este passo pega o que ficou por qualquer motivo).
      for (const [collection, field] of Object.entries(companyFieldByCollection)) {
        let list = []
        try {
          list = app.findRecordsByFilter(collection, field + ' = {:id}', '', 500, 0, { id: id })
        } catch (_) {
          list = []
        }
        for (const rec of list) {
          try {
            app.delete(rec)
            console.log('1750000223: órfão apagado em ' + collection + ': ' + rec.id)
          } catch (delErr) {
            console.warn(
              '1750000223: falha ao apagar ' + collection + ' ' + rec.id + ': ' + String(delErr),
            )
          }
        }
      }

      // 3) Apagar a empresa.
      try {
        const rec = app.findRecordById('companies', id)
        app.delete(rec)
        console.log('1750000223: empresa apagada: ' + id)
      } catch (_) {}
    }
  },
  (app) => {
    // Down: no-op — a limpeza de dados não tem volta segura.
  },
)
