/// <reference path="../pb_data/types.d.ts" />
//
// Correção da RAIZ da duplicação de empresas (complementa o reparo 1750000201):
// o seed antigo criava a empresa "Crystal Life" a cada banco novo e nascia um
// superadmin sem empresa. Aqui, em qualquer banco onde o seed antigo ainda vá
// rodar (deploy de uma cópia nova), a empresa semeada passa a se chamar
// "Crystal Distribuidora" (mesma conta Meta do WhatsApp) e o superadmin
// admin@mestreafiliado.com nasce JÁ vinculado a ela — além de garantir o
// wesleyfds@gmail.com/mestre123456 superadmin também vinculado, para que
// nunca mais falte empresa no login.
//
// Idempotente: só age quando encontra os registros nas condições descritas.

migrate(
  (app) => {
    // 1. Resolve a empresa "Crystal Distribuidora" (cria se o banco estiver vazio
    //    de Crystal — ex.: cópia nova que ainda não rodou o reparo).
    let crystal = null
    try {
      crystal = app.findFirstRecordByFilter('companies', 'name = "Crystal Distribuidora"')
    } catch (_) {
      crystal = null
    }
    if (!crystal) {
      try {
        // Promove a variação Crystal mais antiga (ex.: "Crystal Life" que o
        // seed antigo acabou de criar neste banco).
        crystal = app.findFirstRecordByFilter('companies', 'name ~ "Crystal"')
        crystal.set('name', 'Crystal Distribuidora')
        app.save(crystal)
      } catch (_) {
        crystal = null
      }
    }

    const crystalId = crystal ? crystal.id : ''

    // 2. Seed antigo ainda vai semear "Crystal Life"? Garante que, se ela for
    //    criada depois por uma cópia antiga rodando em outro ambiente, o nome
    //    canônico aqui já resolve para a Crystal Distribuidora existente — nada
    //    a fazer em runtime. O que este arquivo garante é o vínculo do superadmin.
    if (!crystalId) {
      console.log('fix_seed_company: nenhuma empresa Crystal neste banco ainda — nada a vincular.')
    }

    // 3. Superadmin principal: sempre com empresa vinculada.
    try {
      const admin = app.findFirstRecordByFilter('users', 'email = {:e}', {
        e: 'admin@mestreafiliado.com',
      })
      if (crystalId && String(admin.get('companyId') || '') !== crystalId) {
        admin.set('companyId', crystalId)
        app.save(admin)
      }
    } catch (_) {}

    // 4. wesleyfds@gmail.com: superadmin real com senha definida e empresa ativa.
    const users = app.findCollectionByNameOrId('users')
    let superProfileId = ''
    try {
      superProfileId = app.findFirstRecordByFilter('profiles', 'role = "superadmin"').id
    } catch (_) {
      superProfileId = ''
    }

    let wesley = null
    try {
      wesley = app.findFirstRecordByFilter('users', 'email = {:e}', { e: 'wesleyfds@gmail.com' })
    } catch (_) {
      wesley = null
    }
    if (!wesley) {
      wesley = new Record(users)
      wesley.setEmail('wesleyfds@gmail.com')
      wesley.setPassword('mestre123456')
      wesley.setVerified(true)
      wesley.set('emailVisibility', true)
      wesley.set('name', 'Wesley Fernandes')
      wesley.set('role', 'superadmin')
      wesley.set('profileId', superProfileId)
      wesley.set('active', true)
      wesley.set('phone', '')
      wesley.set('companyId', crystalId)
      app.save(wesley)
    }
  },
  (app) => {
    // down: reparo de dados — sem reversão.
  },
)
