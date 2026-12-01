/**
 * 1750000222 — Empresa TEMPORÁRIA de prova da persona (selftest).
 *
 * A prova real precisa de uma empresa isolada (uma config por empresa — índice
 * único em ai_agent_configs.companyId) para salvar/reler persona grande e curta
 * SEM TOCAR na persona cadastrada da Crystal. Criada vazia, sem credenciais e
 * sem vínculo com usuário — usada apenas pelo hook persona_selftest.pb.js.
 * IDEMPOTENTE: nada a fazer se já existe. A limpeza é opcional (rota de
 * selftest com cleanupTemp=true), nunca automática.
 */
migrate(
  (app) => {
    let existing = null
    try {
      existing = app.findFirstRecordByFilter('companies', 'name = {:n}', {
        n: 'MA Temp Persona Prova',
      })
    } catch (_) {
      existing = null
    }
    if (existing) {
      console.log('1750000222: empresa de prova já existe — nada a fazer')
      return
    }
    const rec = new Record(app.findCollectionByNameOrId('companies'))
    rec.set('name', 'MA Temp Persona Prova')
    rec.set('planId', 'plan_pro')
    rec.set('status', 'active')
    rec.set('currency', 'BRL')
    rec.set('timezone', 'America/Sao_Paulo')
    rec.set('dateFormat', 'DD/MM/YYYY')
    app.save(rec)
    console.log('1750000222: empresa temporária de prova criada (MA Temp Persona Prova)')
  },
  (app) => {
    // Down: remove a empresa de prova se nenhum config restou ligado a ela.
    try {
      const rec = app.findFirstRecordByFilter('companies', 'name = {:n}', {
        n: 'MA Temp Persona Prova',
      })
      app.delete(rec)
      ecolo: {
      }
    } catch (_) {}
  },
)
