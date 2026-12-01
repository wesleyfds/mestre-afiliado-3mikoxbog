/// <reference path="../pb_data/types.d.ts" />
// PocketBase TextField.max=0 means DEFAULT 5000, not unlimited.
// Match the deployment schema; change validators only, never persona data.
migrate((app) => {
  const collection = app.findCollectionByNameOrId('ai_agent_configs')
  for (const name of ['agentName', 'tone', 'rules', 'salesRules', 'handoffRules', 'knowledge']) {
    const field = collection.fields.getByName(name)
    if (!field || field.type !== 'text') throw new Error('Campo de persona ausente: ' + name)
    // Do not reduce a larger limit already configured by an administrator.
    if (!field.max || field.max < 200000) field.max = 200000
  }
  app.save(collection)
}, () => {
  // Keep capacity on rollback: reducing it can invalidate saved personas.
})
