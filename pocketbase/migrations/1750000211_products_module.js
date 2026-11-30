/// <reference path="../pb_data/types.d.ts" />
//
// 1750000211: libera o módulo 'products' (núcleo comercial — Produtos).
// Adiciona 'products' à lista enabledModules de todos os planos e à
// customEnabledModules das empresas que usam override customizado (a Crystal
// tem lista própria sem 'products'). Idempotente: só altera listas que ainda
// não contêm o módulo; nunca remove dados.
migrate(
  (app) => {
    const MODULE = 'products'

    const addTo = (rec, field) => {
      const raw = rec.get(field)
      const list = Array.isArray(raw) ? raw.map(String) : []
      if (list.includes(MODULE)) return false
      list.push(MODULE)
      rec.set(field, list)
      return true
    }

    // Planos: todo plano passa a incluir o módulo de produtos.
    let plans = []
    try {
      plans = app.findRecordsByFilter('plans', '')
    } catch (e) {
      plans = []
    }
    for (const plan of plans) {
      if (addTo(plan, 'enabledModules')) {
        app.save(plan)
        console.log('1750000211: products liberado no plano ' + plan.get('name'))
      }
    }

    // Empresas com override customizado (a lista vazia cai no plano, que já
    // terá o módulo): inclui 'products' para manter a paridade.
    let companies = []
    try {
      companies = app.findRecordsByFilter('companies', '')
    } catch (e) {
      companies = []
    }
    for (const company of companies) {
      const raw = company.get('customEnabledModules')
      if (!Array.isArray(raw) || raw.length === 0) continue
      if (addTo(company, 'customEnabledModules')) {
        app.save(company)
        console.log('1750000211: products liberado na empresa ' + company.get('name'))
      }
    }
  },
  (app) => {
    // Reverso: remove 'products' das mesmas listas, sem tocar no resto.
    const MODULE = 'products'
    const removeFrom = (rec, field) => {
      const raw = rec.get(field)
      if (!Array.isArray(raw)) return false
      const list = raw.map(String).filter(function (m) {
        return m !== MODULE
      })
      if (list.length === raw.length) return false
      rec.set(field, list)
      return true
    }
    try {
      const plans = app.findRecordsByFilter('plans', '')
      for (const plan of plans) {
        if (removeFrom(plan, 'enabledModules')) app.save(plan)
      }
    } catch (e) {}
    try {
      const companies = app.findRecordsByFilter('companies', '')
      for (const company of companies) {
        if (removeFrom(company, 'customEnabledModules')) app.save(company)
      }
    } catch (e) {}
  },
)
