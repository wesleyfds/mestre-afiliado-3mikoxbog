/// <reference path="../pb_data/types.d.ts" />
//
// 1750000219: re-libera os campos de texto da ai_agent_configs (sem max),
// porque a publicação da v0.0.39 recriou a coleção com max 5000 — a corrida
// g6 do autoatestado provou com POST de 32.736 caracteres rejeitado
// (validation_max_text_constraint em knowledge/rules/salesRules).
// Padrão idempotente da 1750000216/1750000218: zera o max de todo TextField.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('ai_agent_configs')
    let touched = 0
    for (const f of col.fields) {
      if (f.type === 'text' && f.max > 0) {
        f.max = 0
        touched++
      }
    }
    if (touched > 0) app.save(col)
    console.log('[1750000219] ai_agent_configs: ' + touched + ' campo(s) de texto liberado(s)')
  },
  (app) => {
    // reversão: volta o limite padrão de 5000
    const col = app.findCollectionByNameOrId('ai_agent_configs')
    for (const f of col.fields) {
      if (f.type === 'text') f.max = 5000
    }
    app.save(col)
  },
)
