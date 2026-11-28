///
// Companies e plans foram criadas sem os campos de autodate created/updated —
// o frontend ordena as listagens por sort=-created e o PocketBase responde 400
// ("unknown field"). Esta migração adiciona os dois campos em ambas as coleções.
// Idempotente: pula se o campo já existir.

migrate(
  (app) => {
    const targets = ['companies', 'plans']
    for (let i = 0; i < targets.length; i++) {
      const col = app.findCollectionByNameOrId(targets[i])

      if (!col.fields.getByName('created')) {
        col.fields.add(new AutodateField({ name: 'created', onCreate: true, onUpdate: false }))
      }
      if (!col.fields.getByName('updated')) {
        col.fields.add(new AutodateField({ name: 'updated', onCreate: true, onUpdate: true }))
      }

      app.save(col)

      // Preenche os registros existentes (a coluna nasce vazia; usa agora como marca).
      app
        .db()
        .newQuery(
          'UPDATE ' +
            targets[i] +
            ' SET created = COALESCE(created, CURRENT_TIMESTAMP), updated = COALESCE(updated, CURRENT_TIMESTAMP)',
        )
        .execute()
    }
  },
  (app) => {
    const targets = ['companies', 'plans']
    for (let i = 0; i < targets.length; i++) {
      const col = app.findCollectionByNameOrId(targets[i])
      if (col.fields.getByName('updated')) col.fields.removeByName('updated')
      if (col.fields.getByName('created')) col.fields.removeByName('created')
      app.save(col)
    }
  },
)
