/**
 * 1750000221 — Persona sem limite prático + galeria de mídia descrita nos produtos.
 *
 * (a) ai_agent_configs: TextField.max=0 no PocketBase aplica o PADRÃO de 5000 —
 *     causa raiz do erro "Must be no more than 5000" (as curas ao vivo que zeravam
 *     max NÃO resolvem). Correção definitiva: max=200000 nos campos de texto.
 *     IDEMPOTENTE: reaplica o max=200000 sempre que uma publicação recriar a
 *     coleção com o padrão antigo (a publish religa o max — conferir a cada publish).
 * (b) products.media_info: JSON { nomeDoArquivo: "o que é a mídia e quando a IA
 *     deve usar" } — descrição POR mídia, cadastrada manualmente na tela /produtos.
 * (c) products.media: sobe o maxSize de 25 MB para 40 MB (o campo file da
 *     migração 1750000215 não pode ser editado — correção em migração nova).
 *
 * Down: no-op (os campos são aditivos; reverter apagaria descrições do usuário).
 */
migrate(
  (app) => {
    // (a) max=200000 nos textos da persona
    try {
      const col = app.findCollectionByNameOrId('ai_agent_configs')
      const names = ['agentName', 'tone', 'rules', 'knowledge', 'salesRules', 'handoffRules']
      let changed = false
      for (const n of names) {
        const f = col.fields.getByName(n)
        if (f && (f.max === undefined || f.max === null || f.max !== 200000)) {
          f.max = 200000
          changed = true
        }
      }
      if (changed) {
        app.save(col)
        console.log('1750000221: max=200000 aplicado aos textos de ai_agent_configs')
      } else {
        console.log('1750000221: ai_agent_configs já está com max=200000 — nada a fazer')
      }
    } catch (err) {
      console.warn('1750000221: ai_agent_configs indisponível nesta fase:', String(err))
    }

    // (b) + (c) mídia descrita e vídeo de até 40 MB
    try {
      const col = app.findCollectionByNameOrId('products')
      let changed = false

      const mi = col.fields.getByName('media_info')
      if (!mi) {
        col.fields.add(
          new JSONField({
            name: 'media_info',
            maxSize: 2000000,
          }),
        )
        changed = true
        console.log('1750000221: campo media_info (JSON) criado em products')
      } else if (mi.type !== 'json') {
        col.fields.removeByName('media_info')
        col.fields.add(
          new JSONField({
            name: 'media_info',
            maxSize: 2000000,
          }),
        )
        changed = true
        console.warn('1750000221: media_info tinha tipo inesperado — recriado como JSON')
      }

      const media = col.fields.getByName('media')
      if (media && media.type === 'file' && media.maxSize < 41943040) {
        media.maxSize = 41943040
        changed = true
        console.log('1750000221: products.media maxSize elevado para 40 MB')
      }

      if (changed) app.save(col)
    } catch (err) {
      console.warn('1750000221: products indisponível nesta fase:', String(err))
    }
  },
  (app) => {
    // Down: intencionalmente no-op — apagar media_info destruiria dados do usuário
    // e rebaixar o max reativaria o erro de 5.000.
  },
)
