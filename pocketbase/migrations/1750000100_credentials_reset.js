/// <reference path="../pb_data/types.d.ts" />
//
// Credenciais de integração criptografadas NO SERVIDOR e tokens de
// redefinição de senha. Nenhum valor de credencial é exposto ao frontend:
// a coleção integração_credential tem todas as regras de API nulas e só é
// lida/gravada por hooks. Tokens de redefinição guardam apenas o hash.

migrate((app) => {
  // ------------------------------------------------- integração_credential
  let credCol
  try {
    credCol = app.findCollectionByNameOrId('integration_credentials')
  } catch {
    credCol = new Collection({
      name: 'integration_credentials',
      type: 'base',
      fields: [
        {
          type: 'relation',
          name: 'integration',
          required: true,
          collectionId: app.findCollectionByNameOrId('integrations').id,
          maxSelect: 1,
        },
        {
          type: 'relation',
          name: 'company',
          required: true,
          collectionId: app.findCollectionByNameOrId('companies').id,
          maxSelect: 1,
        },
        { type: 'json', name: 'encryptedPayload' },
        { type: 'text', name: 'encryptionAlgo', max: 40 },
        { type: 'autodate', name: 'created', onCreate: true },
        { type: 'autodate', name: 'updated', onUpdate: true },
      ],
      // Nenhuma regra: coleção inacessível via API pública (só hooks).
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
    })
    app.save(credCol)
  }

  // ------------------------------------------------------ senha_reset_token
  let tokenCol
  try {
    tokenCol = app.findCollectionByNameOrId('password_reset_tokens')
  } catch {
    tokenCol = new Collection({
      name: 'password_reset_tokens',
      type: 'base',
      fields: [
        {
          type: 'relation',
          name: 'user',
          required: true,
          collectionId: '_pb_users_auth_',
          maxSelect: 1,
        },
        { type: 'text', name: 'tokenHash', required: true, max: 200 },
        { type: 'bool', name: 'used' },
        { type: 'date', name: 'expiresAt' },
        { type: 'autodate', name: 'created', onCreate: true },
      ],
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
    })
    app.save(tokenCol)
  }
})
