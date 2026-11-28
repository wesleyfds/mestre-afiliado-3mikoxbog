/// <reference path="../pb_data/types.d.ts" />
//
// Infraestrutura real do Mestre Afiliado:
// coleções persistentes, regras de acesso (isolamento multiempresa e
// permissões verificadas NO SERVIDOR) e dados-seed idempotentes.

migrate(
  (app) => {
    // ---------------------------------------------------------------- plans
    const plansCol = new Collection({
      name: 'plans',
      type: 'base',
      fields: [
        { type: 'text', name: 'name', required: true, max: 120 },
        { type: 'text', name: 'description' },
        { type: 'number', name: 'priceMonthly' },
        { type: 'json', name: 'enabledModules' },
        { type: 'number', name: 'maxUsers' },
        { type: 'number', name: 'maxBranches' },
        { type: 'bool', name: 'isPopular' },
        { type: 'bool', name: 'active' },
      ],
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: '@request.auth.role = "superadmin"',
      updateRule: '@request.auth.role = "superadmin"',
      deleteRule: '@request.auth.role = "superadmin"',
    })
    app.save(plansCol)
    const plansColId = plansCol.id

    // ------------------------------------------------------------ companies
    const companiesCol = new Collection({
      name: 'companies',
      type: 'base',
      fields: [
        { type: 'text', name: 'name', required: true, max: 160 },
        { type: 'text', name: 'legalName' },
        { type: 'text', name: 'cnpj' },
        { type: 'email', name: 'email' },
        { type: 'text', name: 'phone' },
        { type: 'select', name: 'status', values: ['active', 'inactive', 'trial'], maxSelect: 1 },
        { type: 'text', name: 'planId' },
        { type: 'json', name: 'customEnabledModules' },
        { type: 'json', name: 'branding' },
        { type: 'text', name: 'timezone' },
        { type: 'text', name: 'currency' },
        { type: 'text', name: 'dateFormat' },
      ],
      // Isolamento: cada usuário só vê a PRÓPRIA empresa; escrita só superadmin.
      listRule: '@request.auth.role = "superadmin" || id = @request.auth.companyId',
      viewRule: '@request.auth.role = "superadmin" || id = @request.auth.companyId',
      createRule: '@request.auth.role = "superadmin"',
      updateRule: '@request.auth.role = "superadmin"',
      deleteRule: '@request.auth.role = "superadmin"',
    })
    app.save(companiesCol)
    const companiesColId = companiesCol.id

    // ------------------------------------------------- branches / departments
    const makeOrgRules = () => ({
      listRule: '@request.auth.role = "superadmin" || company = @request.auth.companyId',
      viewRule: '@request.auth.role = "superadmin" || company = @request.auth.companyId',
      createRule:
        '@request.auth.role = "superadmin" || (@request.auth.companyId = company && (@request.auth.role = "company_admin" || @request.auth.role = "manager"))',
      updateRule:
        '@request.auth.role = "superadmin" || (@request.auth.companyId = company && (@request.auth.role = "company_admin" || @request.auth.role = "manager"))',
      deleteRule:
        '@request.auth.role = "superadmin" || (@request.auth.companyId = company && @request.auth.role = "company_admin")',
    })

    const branchesCol = new Collection({
      name: 'branches',
      type: 'base',
      fields: [
        {
          type: 'relation',
          name: 'company',
          required: true,
          collectionId: companiesColId,
          maxSelect: 1,
        },
        { type: 'text', name: 'name', required: true, max: 160 },
        { type: 'text', name: 'code', max: 40 },
        { type: 'text', name: 'city', max: 80 },
        { type: 'text', name: 'state', max: 40 },
        { type: 'text', name: 'address' },
        { type: 'text', name: 'phone' },
        { type: 'bool', name: 'isHeadquarter' },
        { type: 'bool', name: 'active' },
        { type: 'autodate', name: 'created', onCreate: true },
      ],
      ...makeOrgRules(),
    })
    app.save(branchesCol)

    const departmentsCol = new Collection({
      name: 'departments',
      type: 'base',
      fields: [
        {
          type: 'relation',
          name: 'company',
          required: true,
          collectionId: companiesColId,
          maxSelect: 1,
        },
        { type: 'text', name: 'name', required: true, max: 120 },
        { type: 'text', name: 'description' },
        { type: 'bool', name: 'active' },
        { type: 'autodate', name: 'created', onCreate: true },
      ],
      ...makeOrgRules(),
    })
    app.save(departmentsCol)

    // ------------------------------------------------------------ profiles
    const profilesCol = new Collection({
      name: 'profiles',
      type: 'base',
      fields: [
        { type: 'text', name: 'name', required: true, max: 120 },
        { type: 'text', name: 'description' },
        {
          type: 'select',
          name: 'role',
          values: [
            'superadmin',
            'company_admin',
            'manager',
            'support_supervisor',
            'attendant',
            'sales',
            'marketing',
            'financial',
            'custom',
          ],
          maxSelect: 1,
        },
        { type: 'json', name: 'permissions' },
        { type: 'bool', name: 'isSystemDefault' },
        { type: 'autodate', name: 'created', onCreate: true },
      ],
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: '@request.auth.role = "superadmin" || @request.auth.role = "company_admin"',
      updateRule: '@request.auth.role = "superadmin" || @request.auth.role = "company_admin"',
      deleteRule: '@request.auth.role = "superadmin"',
    })
    app.save(profilesCol)

    // --------------------------------------------------------- integrations
    const integrationsCol = new Collection({
      name: 'integrations',
      type: 'base',
      fields: [
        {
          type: 'relation',
          name: 'companyId',
          required: true,
          collectionId: companiesColId,
          maxSelect: 1,
        },
        {
          type: 'select',
          name: 'provider',
          values: [
            'whatsapp_cloud',
            'instagram',
            'facebook',
            'hest',
            'openai',
            'n8n',
            'gmail',
            'google_calendar',
            'google_drive',
            'meta_ads',
            'google_ads',
          ],
          maxSelect: 1,
        },
        { type: 'text', name: 'name', required: true, max: 160 },
        {
          type: 'select',
          name: 'category',
          values: ['mensageria', 'ia_automacao', 'produtividade', 'anuncios'],
          maxSelect: 1,
        },
        { type: 'text', name: 'description' },
        {
          type: 'select',
          name: 'status',
          values: ['not_configured', 'in_development', 'connected', 'error'],
          maxSelect: 1,
        },
        { type: 'bool', name: 'credentialsConfigured' },
        { type: 'text', name: 'credentialsSummary' },
        { type: 'date', name: 'lastSyncAt' },
        { type: 'url', name: 'docsUrl' },
        { type: 'text', name: 'notes' },
        { type: 'autodate', name: 'created', onCreate: true },
      ],
      listRule: '@request.auth.role = "superadmin" || companyId = @request.auth.companyId',
      viewRule: '@request.auth.role = "superadmin" || companyId = @request.auth.companyId',
      createRule:
        '@request.auth.role = "superadmin" || (@request.auth.companyId = companyId && @request.auth.role = "company_admin")',
      updateRule:
        '@request.auth.role = "superadmin" || (@request.auth.companyId = companyId && @request.auth.role = "company_admin")',
      deleteRule: '@request.auth.role = "superadmin"',
    })
    app.save(integrationsCol)

    // ----------------------------------------------------------- audit_logs
    const auditCol = new Collection({
      name: 'audit_logs',
      type: 'base',
      fields: [
        { type: 'text', name: 'collection', required: true, max: 60 },
        { type: 'text', name: 'recordId', required: true, max: 60 },
        { type: 'select', name: 'action', values: ['create', 'update', 'delete'], maxSelect: 1 },
        { type: 'text', name: 'companyId' },
        { type: 'text', name: 'actorId' },
        { type: 'text', name: 'actorEmail' },
        { type: 'json', name: 'details' },
        { type: 'autodate', name: 'created', onCreate: true },
      ],
      // Ninguém cria/edita pela API; hooks do servidor registram. Consulta: só superadmin.
      listRule: '@request.auth.role = "superadmin"',
      viewRule: '@request.auth.role = "superadmin"',
      createRule: null,
      updateRule: null,
      deleteRule: null,
    })
    app.save(auditCol)

    // ------------------------------------------------- users (auth) fields
    const users = app.findCollectionByNameOrId('users')
    users.fields.add(new TextField({ name: 'companyId', max: 40 }))
    users.fields.add(new TextField({ name: 'branchId', max: 40 }))
    users.fields.add(new TextField({ name: 'departmentId', max: 40 }))
    users.fields.add(
      new SelectField({
        name: 'role',
        values: [
          'superadmin',
          'company_admin',
          'manager',
          'support_supervisor',
          'attendant',
          'sales',
          'marketing',
          'financial',
          'custom',
        ],
        maxSelect: 1,
      }),
    )
    users.fields.add(new TextField({ name: 'profileId', max: 40 }))
    users.fields.add(new BoolField({ name: 'active' }))
    users.fields.add(new TextField({ name: 'phone', max: 40 }))

    // Isolamento e permissões de usuários verificados no servidor:
    users.listRule = '@request.auth.role = "superadmin" || @request.auth.companyId = companyId'
    users.viewRule = '@request.auth.role = "superadmin" || @request.auth.companyId = companyId'
    users.createRule =
      '@request.auth.role = "superadmin" || (@request.auth.role = "company_admin" && @request.auth.companyId = @request.body.companyId)'
    users.updateRule =
      '@request.auth.role = "superadmin" || @request.auth.id = id || (@request.auth.role = "company_admin" && @request.auth.companyId = companyId)'
    users.deleteRule =
      '@request.auth.role = "superadmin" || (@request.auth.role = "company_admin" && @request.auth.companyId = companyId)'
    app.save(users)

    // --------------------------------------------------------------- seed
    const seedPassword = $os.getenv('MA_SEED_PASSWORD') || 'Mestre@2024'

    const seedPlans = [
      {
        key: 'plan_starter',
        name: 'Plano Básico',
        description: 'Essencial para pequenas operações e início de automação',
        priceMonthly: 197,
        maxUsers: 3,
        maxBranches: 1,
        isPopular: false,
        enabledModules: ['dashboard', 'attendance', 'crm', 'settings'],
      },
      {
        key: 'plan_pro',
        name: 'Plano Pro Crescimento',
        description: 'Atendimento completo com IA, automações e relatórios de vendas',
        priceMonthly: 497,
        maxUsers: 10,
        maxBranches: 3,
        isPopular: true,
        enabledModules: [
          'dashboard',
          'attendance',
          'ai',
          'crm',
          'automations',
          'sales_orders',
          'settings',
          'integrations',
        ],
      },
      {
        key: 'plan_enterprise',
        name: 'Plano Enterprise Escala',
        description: 'Todos os módulos liberados, múltiplos canais, tráfego e suporte prioritário',
        priceMonthly: 997,
        maxUsers: 50,
        maxBranches: 10,
        isPopular: false,
        enabledModules: [
          'dashboard',
          'attendance',
          'ai',
          'crm',
          'automations',
          'sales_orders',
          'social_media',
          'paid_traffic',
          'advanced_reports',
          'settings',
          'integrations',
        ],
      },
    ]
    seedPlans.forEach((p) => {
      try {
        app.findFirstRecordByFilter('plans', 'name = {:name}', { name: p.name })
      } catch {
        const rec = new Record(plansCol)
        rec.set('name', p.name)
        rec.set('description', p.description)
        rec.set('priceMonthly', p.priceMonthly)
        rec.set('enabledModules', p.enabledModules)
        rec.set('maxUsers', p.maxUsers)
        rec.set('maxBranches', p.maxBranches)
        rec.set('isPopular', p.isPopular)
        rec.set('active', true)
        app.save(rec)
      }
    })

    const enterprisePlan = (() => {
      try {
        return app.findFirstRecordByFilter('plans', 'name = "Plano Enterprise Escala"')
      } catch {
        return app.findFirstRecordByFilter('plans', 'name = "Plano Básico"')
      }
    })()
    const proPlan = (() => {
      try {
        return app.findFirstRecordByFilter('plans', 'name = "Plano Pro Crescimento"')
      } catch {
        return enterprisePlan
      }
    })()

    const seedUsersRef = { ids: {} }

    // Perfis do sistema (templates globais de permissão)
    const ALL = [
      'dashboard',
      'attendance',
      'ai',
      'crm',
      'automations',
      'sales_orders',
      'social_media',
      'paid_traffic',
      'advanced_reports',
      'companies',
      'users',
      'plans',
      'settings',
      'integrations',
    ]
    const perm = (m, v, c, e, d, a) => ({
      module: m,
      canView: v,
      canCreate: c,
      canEdit: e,
      canDelete: d,
      canAdmin: a,
    })
    const full = () => ALL.map((m) => perm(m, true, true, true, true, true))
    const profilesSeed = [
      {
        role: 'superadmin',
        name: 'Superadministrador da Plataforma',
        description:
          'Acesso irrestrito a todas as empresas, planos, faturamento e módulos do sistema',
        permissions: full(),
      },
      {
        role: 'company_admin',
        name: 'Administrador da Empresa',
        description: 'Gestão total da empresa, usuários, configurações e canais da sua organização',
        permissions: ALL.map((m) =>
          perm(
            m,
            true,
            true,
            true,
            !['companies', 'plans'].includes(m),
            !['companies', 'plans'].includes(m),
          ),
        ),
      },
      {
        role: 'manager',
        name: 'Gerente Geral',
        description: 'Supervisão de operações, métricas, atendimento, CRM e vendas',
        permissions: ALL.map((m) =>
          perm(
            m,
            !['companies', 'plans'].includes(m),
            ['attendance', 'crm', 'automations', 'sales_orders', 'users'].includes(m),
            ['attendance', 'crm', 'automations', 'sales_orders', 'users'].includes(m),
            false,
            false,
          ),
        ),
      },
      {
        role: 'support_supervisor',
        name: 'Supervisor de Atendimento',
        description:
          'Gestão da fila de atendimento, respostas automáticas, IA e agentes de suporte',
        permissions: ALL.map((m) =>
          perm(
            m,
            ['dashboard', 'attendance', 'ai', 'advanced_reports'].includes(m),
            ['attendance', 'ai'].includes(m),
            ['attendance', 'ai'].includes(m),
            false,
            false,
          ),
        ),
      },
      {
        role: 'attendant',
        name: 'Atendente / Operador',
        description: 'Acesso focado na caixa de entrada de conversas e clientes',
        permissions: ALL.map((m) =>
          perm(
            m,
            ['dashboard', 'attendance'].includes(m),
            ['attendance'].includes(m),
            ['attendance'].includes(m),
            false,
            false,
          ),
        ),
      },
      {
        role: 'sales',
        name: 'Vendedor / Closer',
        description: 'Gestão de leads, funil de CRM, propostas e pedidos de vendas',
        permissions: ALL.map((m) =>
          perm(
            m,
            ['dashboard', 'crm', 'sales_orders', 'attendance'].includes(m),
            ['crm', 'sales_orders', 'attendance'].includes(m),
            ['crm', 'sales_orders'].includes(m),
            false,
            false,
          ),
        ),
      },
      {
        role: 'marketing',
        name: 'Especialista de Marketing',
        description: 'Campanhas, automações, redes sociais e tráfego pago',
        permissions: ALL.map((m) =>
          perm(
            m,
            [
              'dashboard',
              'automations',
              'social_media',
              'paid_traffic',
              'advanced_reports',
            ].includes(m),
            ['automations', 'social_media', 'paid_traffic'].includes(m),
            ['automations', 'social_media', 'paid_traffic'].includes(m),
            false,
            false,
          ),
        ),
      },
      {
        role: 'financial',
        name: 'Analista Financeiro',
        description: 'Acompanhamento de pedidos, faturamento e relatórios financeiros',
        permissions: ALL.map((m) =>
          perm(
            m,
            ['dashboard', 'sales_orders', 'advanced_reports'].includes(m),
            ['sales_orders'].includes(m),
            ['sales_orders'].includes(m),
            false,
            false,
          ),
        ),
      },
    ]
    const profileIds = {}
    profilesSeed.forEach((p) => {
      try {
        const found = app.findFirstRecordByFilter('profiles', 'name = {:name}', { name: p.name })
        profileIds[p.role] = found.id
      } catch {
        const rec = new Record(profilesCol)
        rec.set('name', p.name)
        rec.set('description', p.description)
        rec.set('role', p.role)
        rec.set('permissions', p.permissions)
        rec.set('isSystemDefault', true)
        app.save(rec)
        profileIds[p.role] = rec.id
      }
    })

    const createUserRecord = (data) => {
      const rec = new Record(users)
      rec.set('email', data.email)
      rec.set('password', data.password)
      rec.set('name', data.name)
      rec.set('role', data.role)
      rec.set('profileId', profileIds[data.role] || '')
      rec.set('companyId', data.companyId || '')
      rec.set('branchId', data.branchId || '')
      rec.set('departmentId', data.departmentId || '')
      rec.set('active', true)
      rec.set('phone', data.phone || '')
      rec.set('emailVisibility', true)
      app.save(rec)
      return rec
    }

    // Superadmin da plataforma
    try {
      app.findFirstRecordByFilter('users', 'email = admin@mestreafiliado.com')
    } catch {
      createUserRecord({
        email: 'admin@mestreafiliado.com',
        password: $os.getenv('MA_SUPERADMIN_PASSWORD') || seedPassword,
        name: 'Superadministrador Mestre Afiliado',
        role: 'superadmin',
        phone: '(11) 99999-0001',
      })
    }

    // Empresa Crystal Life (primeira empresa) + filiais + departamentos + integrações
    let crystal = null
    try {
      crystal = app.findFirstRecordByFilter('companies', 'name = "Crystal Life"')
    } catch {
      crystal = new Record(companiesCol)
      crystal.set('name', 'Crystal Life')
      crystal.set('legalName', 'Crystal Life Suplementos e Vitaminas Distribuidora Ltda')
      crystal.set('cnpj', '48.912.384/0001-92')
      crystal.set('email', 'contato@crystallife.com.br')
      crystal.set('phone', '(11) 98844-2200')
      crystal.set('status', 'active')
      crystal.set('planId', enterprisePlan.id)
      crystal.set('customEnabledModules', [
        'dashboard',
        'attendance',
        'ai',
        'crm',
        'automations',
        'sales_orders',
        'social_media',
        'paid_traffic',
        'advanced_reports',
        'settings',
        'integrations',
      ])
      crystal.set('branding', {
        primaryColor: '#0284c7',
        accentColor: '#0ea5e9',
        logoUrl: 'https://img.usecurling.com/i?q=capsule&color=azure',
        slogan: 'Distribuidora Premium de Vitaminas, Suplementos e Bem-estar',
      })
      crystal.set('timezone', 'America/Sao_Paulo')
      crystal.set('currency', 'BRL')
      crystal.set('dateFormat', 'DD/MM/YYYY')
      app.save(crystal)
    }

    const crystalBranchIds = {}
    ;[
      {
        name: 'Matriz - Centro de Distribuição SP',
        code: 'CD-SP-01',
        city: 'São Paulo',
        state: 'SP',
        address: 'Av. Paulista, 1200 - Bela Vista',
        phone: '(11) 3211-9000',
        isHeadquarter: true,
      },
      {
        name: 'Filial Logística Campinas',
        code: 'FIL-CPS-02',
        city: 'Campinas',
        state: 'SP',
        address: 'Rod. Dom Pedro I, km 135',
        phone: '(19) 3881-4400',
        isHeadquarter: false,
      },
    ].forEach((b) => {
      const existing = (() => {
        try {
          return app.findFirstRecordByFilter('branches', 'company = {:c} && code = {:code}', {
            c: crystal.id,
            code: b.code,
          })
        } catch {
          return null
        }
      })()
      if (existing) {
        crystalBranchIds[b.code] = existing.id
        return
      }
      const rec = new Record(branchesCol)
      rec.set('company', crystal.id)
      rec.set('name', b.name)
      rec.set('code', b.code)
      rec.set('city', b.city)
      rec.set('state', b.state)
      rec.set('address', b.address)
      rec.set('phone', b.phone)
      rec.set('isHeadquarter', b.isHeadquarter)
      rec.set('active', true)
      app.save(rec)
      crystalBranchIds[b.code] = rec.id
    })

    ;[
      {
        name: 'Atendimento & SAC',
        description: 'Suporte ao cliente, pós-venda e dúvidas sobre pedidos',
      },
      {
        name: 'Vendas & Novos Negócios',
        description: 'Vendas B2B para revendedores e clientes diretos',
      },
      {
        name: 'Marketing & Tráfego',
        description: 'Gestão de campanhas, redes sociais e afiliados',
      },
      {
        name: 'Financeiro & Faturamento',
        description: 'Controle de pagamentos, boletos e conciliação',
      },
    ].forEach((d) => {
      try {
        app.findFirstRecordByFilter('departments', 'company = {:c} && name = {:name}', {
          c: crystal.id,
          name: d.name,
        })
      } catch {
        const rec = new Record(departmentsCol)
        rec.set('company', crystal.id)
        rec.set('name', d.name)
        rec.set('description', d.description)
        rec.set('active', true)
        app.save(rec)
      }
    })

    const depIds = {}
    ;['Atendimento & SAC', 'Vendas & Novos Negócios'].forEach((name) => {
      try {
        depIds[name] = app.findFirstRecordByFilter(
          'departments',
          'company = {:c} && name = {:name}',
          { c: crystal.id, name },
        ).id
      } catch {
        depIds[name] = ''
      }
    })

    // Usuários de teste reais (senhas devem ser trocadas — seed idempotente)
    const seedAccounts = [
      {
        email: 'carlos@crystallife.com.br',
        name: 'Carlos Oliveira (Crystal Life)',
        role: 'company_admin',
        companyId: crystal.id,
        branchId: crystalBranchIds['CD-SP-01'] || '',
        departmentId: depIds['Vendas & Novos Negócios'] || '',
        phone: '(11) 98844-2201',
      },
      {
        email: 'beatriz@crystallife.com.br',
        name: 'Beatriz Santos (Atendimento)',
        role: 'attendant',
        companyId: crystal.id,
        branchId: crystalBranchIds['CD-SP-01'] || '',
        departmentId: depIds['Atendimento & SAC'] || '',
        phone: '(11) 98844-2202',
      },
    ]
    seedAccounts.forEach((u) => {
      try {
        app.findFirstRecordByFilter('users', 'email = {:email}', { email: u.email })
      } catch {
        createUserRecord({ ...u, password: seedPassword })
      }
    })

    // Catálogo de integrações da Crystal Life (honesto: nada configurado)
    const integrationsSeed = [
      {
        provider: 'whatsapp_cloud',
        name: 'WhatsApp Cloud API Oficial',
        category: 'mensageria',
        description:
          'Envio e recebimento de mensagens oficiais via Meta Business API com suporte a bot e atendentes múltiplos.',
        status: 'in_development',
        credentialsSummary: 'Token e Phone Number ID não configurados',
        docsUrl: 'https://developers.facebook.com/docs/whatsapp',
        notes:
          'Conexão direta oficial via API Meta Graph. Requer número limpo sem WhatsApp instalado.',
      },
      {
        provider: 'instagram',
        name: 'Instagram Direct & Comentários',
        category: 'mensageria',
        description:
          'Responda DMs, stories e comentários de publicações automaticamente com IA ou atendentes.',
        status: 'not_configured',
        credentialsSummary: 'Página Meta não vinculada',
        docsUrl: 'https://developers.facebook.com/docs/instagram-api',
      },
      {
        provider: 'facebook',
        name: 'Facebook Messenger',
        category: 'mensageria',
        description: 'Centralização de conversas originadas em páginas comerciais do Facebook.',
        status: 'not_configured',
        credentialsSummary: 'Meta App ID não informado',
      },
      {
        provider: 'hest',
        name: 'HEST Hub / Webhook Crystal Life',
        category: 'ia_automacao',
        description:
          'Ponto de conexão de webhook externo para sincronização operacional (n8n.crystallife.com.br/webhook/hest).',
        status: 'in_development',
        credentialsSummary: 'Webhook endpoint registrado mas inativo',
        notes: 'Preparado para escuta de eventos n8n de faturamento e disparos da Crystal Life.',
      },
      {
        provider: 'openai',
        name: 'OpenAI (GPT-4o & Assistants API)',
        category: 'ia_automacao',
        description:
          'Motor de Inteligência Artificial para respostas em linguagem natural, qualificação de leads e busca semântica.',
        status: 'not_configured',
        credentialsSummary: 'API Key não configurada',
      },
      {
        provider: 'n8n',
        name: 'n8n Workflow Automation',
        category: 'ia_automacao',
        description: 'Integração de fluxos avançados de automação e triggers bidirecionais de CRM.',
        status: 'not_configured',
        credentialsSummary: 'API Token n8n ausente',
      },
      {
        provider: 'gmail',
        name: 'Gmail & Google Workspace',
        category: 'produtividade',
        description:
          'Envio de confirmações de pedidos, orçamentos e relatórios por e-mail profissional.',
        status: 'not_configured',
        credentialsSummary: 'OAuth Google pendente',
      },
      {
        provider: 'google_calendar',
        name: 'Google Agenda',
        category: 'produtividade',
        description:
          'Agendamento sincronizado de demonstrações comerciais e reuniões de atendimento.',
        status: 'not_configured',
        credentialsSummary: 'Calendário não vinculado',
      },
      {
        provider: 'google_drive',
        name: 'Google Drive',
        category: 'produtividade',
        description:
          'Armazenamento de catálogos em PDF, laudos laboratoriais e comprovantes de clientes.',
        status: 'not_configured',
        credentialsSummary: 'Pasta de destino não vinculada',
      },
      {
        provider: 'meta_ads',
        name: 'Meta Ads (Facebook & Instagram Ads)',
        category: 'anuncios',
        description: 'Atribuição de leads de anúncios Clique para WhatsApp e mensuração de ROAS.',
        status: 'in_development',
        credentialsSummary: 'Pixel / Conta de Anúncios pendente',
      },
      {
        provider: 'google_ads',
        name: 'Google Ads',
        category: 'anuncios',
        description:
          'Conversões offline e sincronização de público-alvo com base em fechamento de vendas.',
        status: 'not_configured',
        credentialsSummary: 'ID de conversão ausente',
      },
    ]
    integrationsSeed.forEach((i) => {
      try {
        app.findFirstRecordByFilter('integrations', 'companyId = {:c} && name = {:name}', {
          c: crystal.id,
          name: i.name,
        })
      } catch {
        const rec = new Record(integrationsCol)
        rec.set('companyId', crystal.id)
        rec.set('provider', i.provider)
        rec.set('name', i.name)
        rec.set('category', i.category)
        rec.set('description', i.description)
        rec.set('status', i.status)
        rec.set('credentialsConfigured', false)
        rec.set('credentialsSummary', i.credentialsSummary || '')
        rec.set('docsUrl', i.docsUrl || '')
        rec.set('notes', i.notes || '')
        app.save(rec)
      }
    })
  },
  (app) => {
    // Reversão: remove coleções criadas (seed é parte da infraestrutura dev/demo)
    ;[
      'audit_logs',
      'integrations',
      'profiles',
      'departments',
      'branches',
      'companies',
      'plans',
    ].forEach((name) => {
      try {
        app.delete(app.findCollectionByNameOrId(name))
      } catch {}
    })
  },
)
