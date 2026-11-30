/// <reference path="../pb_data/types.d.ts" />
//
// 1750000207: campos INDEPENDENTES da persona em ai_agent_configs
// (salesRules e handoffRules, limite 10.000) + recuperação dos dados que o
// bug antigo mesclava: o POST de /ai/agent/persona acumulava as regras de
// transferência para humano dentro de "rules" com o prefixo
// "Quando escalar para humano:", duplicando o bloco a cada salvamento.
//
// Recuperação (idempotente): só roda quando salesRules e handoffRules estão
// vazios e "rules" tem conteúdo — remove APENAS as linhas com o prefixo
// conhecido (dedup de blocos repetidos) e guarda o restante como salesRules.
// Nenhuma instrução legítima é apagada; nada é substituído por padrão.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('ai_agent_configs')
    let changed = false
    if (!col.fields.getByName('salesRules')) {
      col.fields.add(new TextField({ name: 'salesRules', max: 10000 }))
      changed = true
    }
    if (!col.fields.getByName('handoffRules')) {
      col.fields.add(new TextField({ name: 'handoffRules', max: 10000 }))
      changed = true
    }
    if (changed) {
      app.save(col)
      console.log('ai_agent_configs: campos salesRules/handoffRules criados (max 10000)')
    }

    const HANDOFF_PREFIX = 'Quando escalar para humano:'
    const records = app.findRecordsByFilter('ai_agent_configs', 'id != ""', '-created', 500, 0)
    for (const rec of records) {
      const sales = String(rec.getString('salesRules') || '')
      const handoff = String(rec.getString('handoffRules') || '')
      if (sales.trim() || handoff.trim()) continue // já migrado — nada a fazer
      const legacy = String(rec.getString('rules') || '')
      if (!legacy.trim()) continue

      const handoffParts = []
      const seen = {}
      const salesLines = []
      for (const rawLine of legacy.split('\n')) {
        const line = rawLine.trim()
        if (line.startsWith(HANDOFF_PREFIX)) {
          const part = line.slice(HANDOFF_PREFIX.length).trim()
          if (part && !seen[part]) {
            seen[part] = true
            handoffParts.push(part)
          }
          continue
        }
        salesLines.push(rawLine)
      }
      const cleanedSales = salesLines
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
      rec.set('salesRules', cleanedSales)
      rec.set('handoffRules', handoffParts.join('\n'))
      // Campo legado "rules": fica igual às regras de venda recuperadas
      // (sem handoff, sem duplicação) para compatibilidade com leituras antigas.
      rec.set('rules', cleanedSales)
      app.save(rec)
      console.log('1750000207: persona da empresa ' + rec.getString('companyId') + ' recuperada')
    }
  },
  (app) => {
    const col = app.findCollectionByNameOrId('ai_agent_configs')
    if (col.fields.getByName('salesRules')) col.fields.removeByName('salesRules')
    if (col.fields.getByName('handoffRules')) col.fields.removeByName('handoffRules')
    app.save(col)
  },
)
