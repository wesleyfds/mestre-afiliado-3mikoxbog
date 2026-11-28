/// <reference path="../pb_data/types.d.ts" />
//
// Reparo de dados (idempotente) — deduplicação de empresas e superadmin real:
// 1. Mantém a empresa "Crystal Distribuidora" (a ativa, usada no webhook do
//    WhatsApp) e REMOVE as duplicatas ("Crystal Life", "Crystal Life
//    Distribuidora") criadas pelo seed antigo e por cadastros repetidos.
//    Credenciais/integrações de whatsapp_cloud das duplicadas são re-vinculadas
//    à empresa mantida (mantém o que já estava configurado); registros sem
//    dono válido caem junto com o delete da duplicata.
// 2. Cria o usuário superadmin wesleyfds@gmail.com (senha mestre123456,
//    verified) já vinculado à "Crystal Distribuidora", e vincula também o
//    admin@mestreafiliado.com à mesma empresa — assim os módulos abrem
//    liberados em qualquer login superadmin.
// 3. Deleta os audit_logs órfãos que apontavam para as duplicatas removidas.
//
// Seguro em qualquer cópia do projeto: nada é assumido por ID fixo — as
// empresas são resolvidas por NOME e os vínculos por filtro, na ordem certa.

migrate(
  (app) => {
    // ---------------------------------------------------------- 1. resolver alvo
    let target = null
    const candidates = app.findRecordsByFilter(
      'companies',
      'name = "Crystal Distribuidora"',
      '',
      50,
      0,
    )
    if (candidates.length > 0) {
      // Mantém a mais antiga entre as homônimas (dedup defensivo).
      target = candidates[0]
    }
    if (!target) {
      // Se a homônima não existe, promove a mais antiga das variações Crystal.
      const variations = app.findRecordsByFilter('companies', 'name ~ "Crystal"', '', 50, 0)
      if (variations.length > 0) {
        target = variations[0]
        target.set('name', 'Crystal Distribuidora')
        app.save(target)
      }
    }
    if (!target) {
      console.log('Nenhuma empresa Crystal encontrada — nada a deduplicar neste banco.')
    }

    const targetId = target ? target.id : ''

    // ------------------------------------- 2. re-vincular dependências da duplicata
    if (target) {
      const duplicates = app.findRecordsByFilter(
        'companies',
        'id != {:id} && name ~ "Crystal"',
        '',
        50,
        0,
        {
          id: targetId,
        },
      )

      duplicates.forEach((dup) => {
        const dupId = dup.id

        // 2a. integrações que apontam para a duplicata
        try {
          const integs = app.findRecordsByFilter('integrations', 'companyId = {:c}', '', 200, 0, {
            c: dupId,
          })
          integs.forEach((it) => {
            const provider = it.getString('provider')
            // Já existe integração do mesmo provider na empresa mantida?
            let kept = null
            try {
              kept = app.findFirstRecordByFilter(
                'integrations',
                'companyId = {:c} && provider = {:p}',
                {
                  c: targetId,
                  p: provider,
                },
              )
            } catch (_) {}
            try {
              if (kept) {
                app.delete(it)
              } else {
                it.set('companyId', targetId)
                app.save(it)
              }
            } catch (err) {
              console.warn('integrations: falha ao re-vincular/remover', String(err))
            }
          })
        } catch (err) {
          console.warn('integrations: leitura falhou', String(err))
        }

        // 2b. credenciais criptografadas da duplicata → empresa mantida
        try {
          const creds = app.findRecordsByFilter(
            'integration_credentials',
            'company = {:c}',
            '',
            200,
            0,
            {
              c: dupId,
            },
          )
          creds.forEach((cr) => {
            try {
              cr.set('company', targetId)
              app.save(cr)
            } catch (err) {
              console.warn('integration_credentials: falha ao re-vincular', String(err))
            }
          })
        } catch (err) {
          console.warn('integration_credentials: leitura falhou', String(err))
        }

        // 2c. conversas e mensagens de WhatsApp da duplicata → empresa mantida
        ;['wa_conversations', 'wa_messages'].forEach((colName) => {
          try {
            const rows = app.findRecordsByFilter(colName, 'companyId = {:c}', '', 500, 0, {
              c: dupId,
            })
            rows.forEach((r) => {
              try {
                r.set('companyId', targetId)
                app.save(r)
              } catch (err) {
                console.warn(colName + ': falha ao re-vincular', String(err))
              }
            })
          } catch (err) {
            console.warn(colName + ': leitura falhou', String(err))
          }
        })

        // 2d. usuários vinculados à duplicata → empresa mantida
        try {
          const us = app.findRecordsByFilter('users', 'companyId = {:c}', '', 200, 0, { c: dupId })
          us.forEach((u) => {
            try {
              u.set('companyId', targetId)
              app.save(u)
            } catch (err) {
              console.warn('users: falha ao re-vincular', String(err))
            }
          })
        } catch (err) {
          console.warn('users: leitura falhou', String(err))
        }

        // 2e. filiais e departamentos da duplicata → empresa mantida
        ;['branches', 'departments'].forEach((colName) => {
          try {
            const rows = app.findRecordsByFilter(colName, 'company = {:c}', '', 200, 0, {
              c: dupId,
            })
            rows.forEach((r) => {
              try {
                r.set('company', targetId)
                app.save(r)
              } catch (err) {
                console.warn(colName + ': falha ao re-vincular', String(err))
              }
            })
          } catch (err) {
            console.warn(colName + ': leitura falhou', String(err))
          }
        })

        // 2f. por fim, remove a empresa duplicada (e o que sobrar dependente cai)
        try {
          app.delete(dup)
        } catch (err) {
          console.warn(
            'companies: falha ao remover duplicata ' + dup.getString('name'),
            String(err),
          )
        }
      })
    }

    // ------------------------------------------------- 3. superadmin wesleyfds
    const users = app.findCollectionByNameOrId('users')

    const superProfileId = (() => {
      try {
        return app.findFirstRecordByFilter('profiles', 'role = "superadmin"').id
      } catch (_) {
        return ''
      }
    })()

    // wesleyfds@gmail.com — superadmin real, vinculado à empresa ativa
    let wesley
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
    }
    // Vincula/repara o vínculo à empresa mantida (idempotente).
    wesley.set('companyId', targetId)
    wesley.set('role', 'superadmin')
    wesley.set('active', true)
    wesley.setVerified(true)
    app.save(wesley)

    // admin@mestreafiliado.com — superadmin seed, também vinculado à mesma empresa
    try {
      const admin = app.findFirstRecordByFilter('users', 'email = {:e}', {
        e: 'admin@mestreafiliado.com',
      })
      admin.set('companyId', targetId)
      admin.set('role', 'superadmin')
      admin.set('active', true)
      app.save(admin)
    } catch (_) {}

    // ----------------- 4. limpeza de audit_logs órfãos das duplicatas removidas
    if (targetId) {
      try {
        const existingCompanies = app.findRecordsByFilter('companies', '', '', 200, 0)
        const alive = {}
        existingCompanies.forEach((c) => {
          alive[c.id] = true
        })
        const logs = app.findRecordsByFilter(
          'audit_logs',
          'collection = "companies" && recordId != {:id}',
          '',
          500,
          0,
          { id: targetId },
        )
        logs.forEach((l) => {
          const rid = l.getString('recordId')
          if (!alive[rid]) {
            try {
              app.delete(l)
            } catch (err) {
              console.warn('audit_logs: falha ao remover log órfão', String(err))
            }
          }
        })
      } catch (err) {
        console.warn('audit_logs: limpeza falhou', String(err))
      }
    }
  },
  (app) => {
    // down: reparo de dados — sem reversão (a deduplicação é permanente).
  },
)
