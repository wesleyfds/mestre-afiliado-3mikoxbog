/**
 * 1750000215 — Campo de MÍDIA (fotos/vídeos) na coleção `products`.
 *
 * A coleção `products` (migração 1750000210) não tem campo de arquivos; o
 * núcleo comercial prevê fotos/vídeos por produto para uso em conversas.
 * Migração IDEMPOTENTE e segura para reexecutar:
 *  - se a coleção não existir (banco novo a caminhar), nada é feito aqui —
 *    quem a cria é a 1750000210;
 *  - se o campo já existir, nada muda;
 *  - se existir com outro tipo (improvável), o campo é recriado corretamente.
 */
migrate(
  (app) => {
    let col
    try {
      col = app.findCollectionByNameOrId('products')
    } catch (_) {
      console.log('1750000215: coleção products não existe — nada a fazer')
      return
    }

    const existing = col.fields.getByName('media')
    if (existing) {
      if (existing.type === 'file') {
        console.log('1750000215: campo media já é file — nada a fazer')
        return
      }
      // Campo com tipo inesperado: remove para recriar como file
      col.fields.removeByName('media')
    }

    // Fotos e vídeos do produto (até 10 arquivos, 25 MB cada), enviados pela
    // tela /produtos via multipart (PocketBase files).
    col.fields.add(
      new FileField({
        name: 'media',
        maxSelect: 10,
        maxSize: 26214400,
        mimeTypes: [
          'image/jpeg',
          'image/png',
          'image/webp',
          'image/gif',
          'video/mp4',
          'video/webm',
        ],
      }),
    )
    app.save(col)
    console.log('1750000215: campo media (file, maxSelect 10) garantido em products')
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('products')
      if (col.fields.getByName('media')) {
        col.fields.removeByName('media')
        app.save(col)
      }
    } catch (_) {
      /* coleção não existe — nada a reverter */
    }
  },
)
