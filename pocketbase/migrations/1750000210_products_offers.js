/// <reference path="../pb_data/types.d.ts" />
//
// 1750000210: catálogo de produtos (núcleo comercial — Produtos).
// Coleções products e product_offers, ambas com isolamento por empresa
// (relation -> companies) e regras de API que bloqueiam leitura/escrita entre
// empresas. Campos autodate created/updated desde a criação (o frontend ordena
// por sort=-created). Campos de texto longos SEM limite (a base de conhecimento
// do produto pode passar de 5000 chars). Idempotente: coleções e registros só
// são criados quando ainda não existem.
migrate(
  (app) => {
    const ISOLATION =
      '@request.auth.id != "" && (@request.auth.role = "superadmin" || company = @request.auth.companyId)'
    const OFFER_ISOLATION =
      '@request.auth.id != "" && (@request.auth.role = "superadmin" || product.company = @request.auth.companyId)'

    // ------------------------------------------------------------- products
    let productsCol = null
    try {
      productsCol = app.findCollectionByNameOrId('products')
    } catch (e) {
      productsCol = null
    }
    if (!productsCol) {
      productsCol = new Collection({
        name: 'products',
        type: 'base',
        fields: [
          {
            type: 'relation',
            name: 'company',
            required: true,
            collectionId: app.findCollectionByNameOrId('companies').id,
            maxSelect: 1,
          },
          { type: 'text', name: 'name', required: true, max: 200 },
          { type: 'text', name: 'description' },
          { type: 'text', name: 'presentation' },
          { type: 'text', name: 'composition' },
          { type: 'text', name: 'warranty', max: 200 },
          { type: 'select', name: 'status', maxSelect: 1, values: ['active', 'inactive'] },
          { type: 'text', name: 'category', max: 120 },
          { type: 'text', name: 'notes' },
          { type: 'text', name: 'knowledge' },
          { type: 'autodate', name: 'created', onCreate: true },
          { type: 'autodate', name: 'updated', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_products_company ON products (company)',
          'CREATE INDEX idx_products_company_name ON products (company, name)',
        ],
        listRule: ISOLATION,
        viewRule: ISOLATION,
        createRule:
          '@request.auth.id != "" && (@request.auth.role = "superadmin" || @request.body.company = @request.auth.companyId)',
        updateRule: ISOLATION,
        deleteRule: ISOLATION,
      })
      app.save(productsCol)
      console.log('1750000210: coleção products criada')
    }

    // -------------------------------------------------------- product_offers
    let offersCol = null
    try {
      offersCol = app.findCollectionByNameOrId('product_offers')
    } catch (e) {
      offersCol = null
    }
    if (!offersCol) {
      offersCol = new Collection({
        name: 'product_offers',
        type: 'base',
        fields: [
          {
            type: 'relation',
            name: 'company',
            required: true,
            collectionId: app.findCollectionByNameOrId('companies').id,
            maxSelect: 1,
          },
          {
            type: 'relation',
            name: 'product',
            required: true,
            collectionId: productsCol.id,
            maxSelect: 1,
          },
          { type: 'text', name: 'name', required: true, max: 200 },
          { type: 'number', name: 'price', required: false, min: 0 },
          {
            type: 'select',
            name: 'type',
            required: true,
            maxSelect: 1,
            values: ['regular', 'combo', 'discount', 'main'],
          },
          { type: 'url', name: 'checkoutUrl' },
          { type: 'text', name: 'installments' },
          { type: 'select', name: 'status', maxSelect: 1, values: ['active', 'inactive'] },
          { type: 'autodate', name: 'created', onCreate: true },
          { type: 'autodate', name: 'updated', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_offers_product ON product_offers (product)',
          'CREATE INDEX idx_offers_company ON product_offers (company)',
        ],
        listRule: OFFER_ISOLATION,
        viewRule: OFFER_ISOLATION,
        createRule:
          '@request.auth.id != "" && (@request.auth.role = "superadmin" || @request.body.product.company = @request.auth.companyId)',
        updateRule: OFFER_ISOLATION,
        deleteRule: OFFER_ISOLATION,
      })
      app.save(offersCol)
      console.log('1750000210: coleção product_offers criada')
    }

    // ---- seed idempotente: 3 produtos e 32 ofertas da base HEST ----
    const CRYSTAL = 'a3j5lqd85jntwoj'
    let crystal = null
    try {
      crystal = app.findRecordById('companies', CRYSTAL)
    } catch (e) {
      crystal = null
    }
    if (!crystal) {
      console.log('1750000210: empresa da Crystal não encontrada — seed pulado')
      return
    }

    const SEED = [
      {
        name: 'Creatina Gummy',
        category: 'Suplemento alimentar',
        warranty: '30 dias',
        description:
          'Suplemento alimentar em pastilhas de goma; 3 g de creatina por porção; sabor tutti-frutti, sem açúcar e sem glúten; associada a força, resistência e desempenho nos treinos.',
        presentation: '',
        composition: '',
        notes:
          'Regras de conduta: não prometer resultado; não ofertar itens fora do catálogo; parcelas só valem para a oferta principal. Pagamento: cartão, Pix e boleto (com acréscimo no parcelado — NÃO anunciar "sem juros"). Adicionais dos checkouts (opcionais, NÃO incluídos no preço, sem links próprios): cloreto de magnésio R$ 49,90; Edit - Vídeos que faturam milhões R$ 49,90; 1k em 7 dias R$ 97,00; PACK VIRAL R$ 19,90. Produtos FORA DO CATÁLOGO ativo — não oferecer sem confirmação: Velmo Power SB, Domma Celina, Domma Glammor Intense, Creatina Gummy Abacaxi, Body Splash, KIT Domma. Comissões: não localizadas.',
        knowledge:
          'BASE DE CONHECIMENTO COMERCIAL — HEST (consulta 30/11/2026, moeda BRL). 3 produtos afiliados ativos, 32 ofertas.\n\nPRODUTO 1 — CREATINA GUMMY: vendedora VELMORA; suplemento alimentar em pastilhas de goma; 3 g de creatina por porção; sabor tutti-frutti, sem açúcar e sem glúten; associada a força, resistência e desempenho nos treinos; garantia 30 dias.\nOfertas:\n- "Creatina Gummy - 1 Mês" R$ 197,00 https://pay.hest.com.br/5e8754b1-244b-41a0-a342-403b085323c1 (OFERTA PRINCIPAL)\n- "Creatina Gummy - 3 Meses" R$ 459,00 https://pay.hest.com.br/cfa47329-b9a8-4512-abe2-f2db595318dd\n- "Creatina Gummy - 5 Meses" R$ 630,00 https://pay.hest.com.br/9fdb9da2-855d-435f-b905-59391947b767\n- "Creatina Gummy 1+1" R$ 327,90 https://pay.hest.com.br/1ac69a3d-4a5f-469a-b810-fca82685d5c7 (combo)\n- "Creatina Gummy 2+2" R$ 533,90 https://pay.hest.com.br/c3b92159-a28d-4308-828f-5bb0f9a44770 (combo)\n- "Creatina Gummy 3+3" R$ 788,90 https://pay.hest.com.br/6050d720-7954-45de-8acc-b05908480899 (combo)\nDescontos:\n- "1 Mês - 10%" R$ 177,30 https://pay.hest.com.br/88241d1b-e886-406e-a7b9-7191e90eb314\n- "1 Mês - 20%" R$ 157,60 https://pay.hest.com.br/9ba259bb-0796-4afe-97b7-76c49ca74bbc\n- "1 Mês - 30%" R$ 137,90 https://pay.hest.com.br/53d8df61-6f87-4302-9711-38eed500a9bd\n- "3 Meses - 10%" R$ 413,10 https://pay.hest.com.br/5adc8086-287f-4977-9924-874948296230\n- "3 Meses - 20%" R$ 367,20 https://pay.hest.com.br/a1ad3770-dc8e-45da-9e3f-9184ba6d42b7\n- "3 Meses - Promoção" R$ 351,20 https://pay.hest.com.br/93b542d0-767a-43aa-a973-a637b1e686ed\n- "5 Meses - 10%" R$ 567,00 https://pay.hest.com.br/8a034923-7381-4a97-900b-d33567cdcc1e\n- "5 Meses - 20%" R$ 504,00 https://pay.hest.com.br/ef835096-533e-4bb7-bbb9-1d141fb88d2b\n- "5 Meses - Promoção" R$ 470,90 https://pay.hest.com.br/548ea27a-f937-43c1-a6de-b374f5b6bad3\nParcelamento da oferta principal R$ 197,00 (cartão): 1x 197,00; 2x 107,92 (215,84); 3x 72,76 (218,28); 4x 54,99 (219,96); 5x 44,34 (221,70); 6x 37,24 (223,44); 7x 32,18 (225,26); 8x 28,96 (231,68); 9x 25,95 (233,55); 10x 23,76 (237,60); 11x 21,77 (239,47); 12x 20,29 (243,48).\nPagamento: cartão, Pix, boleto (com acréscimo no parcelado — NÃO anunciar "sem juros").\nAdicionais dos checkouts (opcionais, NÃO incluídos no preço, sem links próprios): cloreto de magnésio R$ 49,90; Edit - Vídeos que faturam milhões R$ 49,90; 1k em 7 dias R$ 97,00; PACK VIRAL R$ 19,90.\nFora do catálogo ativo — não oferecer sem confirmação: Velmo Power SB, Domma Celina, Domma Glammor Intense, Creatina Gummy Abacaxi, Body Splash, KIT Domma.\nComissões da Creatina e do Quero+: não localizadas.',
        mainInstallments:
          '1x 197,00; 2x 107,92 (215,84); 3x 72,76 (218,28); 4x 54,99 (219,96); 5x 44,34 (221,70); 6x 37,24 (223,44); 7x 32,18 (225,26); 8x 28,96 (231,68); 9x 25,95 (233,55); 10x 23,76 (237,60); 11x 21,77 (239,47); 12x 20,29 (243,48)',
        offers: [
          [
            'Creatina Gummy - 1 Mês',
            197.0,
            'main',
            'https://pay.hest.com.br/5e8754b1-244b-41a0-a342-403b085323c1',
          ],
          [
            'Creatina Gummy - 3 Meses',
            459.0,
            'regular',
            'https://pay.hest.com.br/cfa47329-b9a8-4512-abe2-f2db595318dd',
          ],
          [
            'Creatina Gummy - 5 Meses',
            630.0,
            'regular',
            'https://pay.hest.com.br/9fdb9da2-855d-435f-b905-59391947b767',
          ],
          [
            'Creatina Gummy 1+1',
            327.9,
            'combo',
            'https://pay.hest.com.br/1ac69a3d-4a5f-469a-b810-fca82685d5c7',
          ],
          [
            'Creatina Gummy 2+2',
            533.9,
            'combo',
            'https://pay.hest.com.br/c3b92159-a28d-4308-828f-5bb0f9a44770',
          ],
          [
            'Creatina Gummy 3+3',
            788.9,
            'combo',
            'https://pay.hest.com.br/6050d720-7954-45de-8acc-b05908480899',
          ],
          [
            '1 Mês - 10%',
            177.3,
            'discount',
            'https://pay.hest.com.br/88241d1b-e886-406e-a7b9-7191e90eb314',
          ],
          [
            '1 Mês - 20%',
            157.6,
            'discount',
            'https://pay.hest.com.br/9ba259bb-0796-4afe-97b7-76c49ca74bbc',
          ],
          [
            '1 Mês - 30%',
            137.9,
            'discount',
            'https://pay.hest.com.br/53d8df61-6f87-4302-9711-38eed500a9bd',
          ],
          [
            '3 Meses - 10%',
            413.1,
            'discount',
            'https://pay.hest.com.br/5adc8086-287f-4977-9924-874948296230',
          ],
          [
            '3 Meses - 20%',
            367.2,
            'discount',
            'https://pay.hest.com.br/a1ad3770-dc8e-45da-9e3f-9184ba6d42b7',
          ],
          [
            '3 Meses - Promoção',
            351.2,
            'discount',
            'https://pay.hest.com.br/93b542d0-767a-43aa-a973-a637b1e686ed',
          ],
          [
            '5 Meses - 10%',
            567.0,
            'discount',
            'https://pay.hest.com.br/8a034923-7381-4a97-900b-d33567cdcc1e',
          ],
          [
            '5 Meses - 20%',
            504.0,
            'discount',
            'https://pay.hest.com.br/ef835096-533e-4bb7-bbb9-1d141fb88d2b',
          ],
          [
            '5 Meses - Promoção',
            470.9,
            'discount',
            'https://pay.hest.com.br/548ea27a-f937-43c1-a6de-b374f5b6bad3',
          ],
        ],
      },
      {
        name: 'Quero+',
        category: 'Bem-estar feminino',
        warranty: '7 dias',
        description:
          'Pó para preparo de bebida; goma xantana e feno-grego; bem-estar e prazer feminino, disposição, lubrificação natural e sensibilidade (informações comerciais, sem promessa de resultado). Sabor: descrição menciona frutas vermelhas e a embalagem morango — CONFIRMAR antes de afirmar.',
        presentation: 'Nome principal do produto: "Quero + 1 Mês".',
        composition: 'Goma xantana e feno-grego.',
        notes:
          'Regras de conduta: não prometer resultado; NÃO afirmar o sabor (descrição menciona frutas vermelhas e a embalagem morango) sem confirmar; não ofertar itens fora do catálogo; parcelas só valem para a oferta principal. Adicionais dos checkouts (opcionais, NÃO incluídos no preço, sem links próprios): cloreto de magnésio R$ 49,90; Edit - Vídeos que faturam milhões R$ 49,90; 1k em 7 dias R$ 97,00; PACK VIRAL R$ 19,90. Comissões: não localizadas.',
        knowledge:
          'BASE DE CONHECIMENTO COMERCIAL — HEST (consulta 30/11/2026, moeda BRL).\n\nPRODUTO 2 — QUERO+ (nome principal "Quero + 1 Mês"): vendedora VELMORA; pó para preparo de bebida; goma xantana e feno-grego; bem-estar e prazer feminino, disposição, lubrificação natural e sensibilidade (informações comerciais, sem promessa de resultado); sabor: descrição menciona frutas vermelhas e a embalagem morango — CONFIRMAR antes de afirmar; garantia 7 dias.\nOfertas:\n- "Quero + 1 Mês" R$ 209,90 https://pay.hest.com.br/c488ae44-a0a3-4c89-ae55-c25b761cda69 (OFERTA PRINCIPAL)\n- "Quero + 3 Meses" R$ 335,70 https://pay.hest.com.br/f54f6e0e-7b34-48dc-9428-f17fa82886c9\n- "Quero + 5 Meses" R$ 461,50 https://pay.hest.com.br/43e9fcfe-88c4-4261-bd14-fe95db275d76\n- "Quero + 12 Meses" R$ 851,00 https://pay.hest.com.br/befd5d53-a207-4efc-82ba-f5802e21898c\n- "Quero + 1+1" R$ 239,80 https://pay.hest.com.br/a2ee9aea-9d1d-4d73-ab38-d42876267c70 (combo)\n- "Quero + 2+2" R$ 365,60 https://pay.hest.com.br/47df8100-aeca-48fc-aa3a-93eb8ece4962 (combo)\n- "Quero + 3+3" R$ 491,40 https://pay.hest.com.br/ae955e4e-e6fe-4bd3-937f-5703f532e527 (combo)\nDescontos:\n- "1 Mês 10%" R$ 188,91 https://pay.hest.com.br/b0823bf0-769e-407c-9269-708726214e6b\n- "1 Mês 20%" R$ 167,92 https://pay.hest.com.br/ddaa1c6c-f596-4e87-bc7f-f6dfbbd46729\n- "1 Mês - 30%" R$ 146,93 https://pay.hest.com.br/9ed73aa5-6d8e-46dc-82df-b9cc0a40d3e5\n- "3 Meses 10%" R$ 302,13 https://pay.hest.com.br/16e21223-e240-4cc6-9b77-ee8536154b5b\n- "3 Meses 20%" R$ 268,56 https://pay.hest.com.br/a35d9fbd-3fb3-41bf-a36a-a69f4ad57167\n- "3 Meses - Promoção" R$ 264,89 https://pay.hest.com.br/813c4168-9f2b-46d4-8165-e11f7ed1f83a\n- "5 Meses 10%" R$ 415,35 https://pay.hest.com.br/07084e1c-583f-4a14-97e7-3e59877e6163\n- "5 Meses 20%" R$ 369,20 https://pay.hest.com.br/1d1dc946-d9d8-4a39-96ba-3dc1f71173c4\n- "5 Meses - Promoção" R$ 352,95 https://pay.hest.com.br/2c43ddab-c27a-470f-a8f4-3dbbacd0f74a\nParcelamento da oferta principal R$ 209,90: 1x 209,90; 2x 114,91 (229,82); 3x 77,48 (232,44); 4x 58,55 (234,20); 5x 47,21 (236,05); 6x 39,66 (237,96); 7x 34,27 (239,89); 8x 30,84 (246,72); 9x 27,63 (248,67); 10x 25,30 (253,00); 11x 23,18 (254,98); 12x 21,61 (259,32).',
        mainInstallments:
          '1x 209,90; 2x 114,91 (229,82); 3x 77,48 (232,44); 4x 58,55 (234,20); 5x 47,21 (236,05); 6x 39,66 (237,96); 7x 34,27 (239,89); 8x 30,84 (246,72); 9x 27,63 (248,67); 10x 25,30 (253,00); 11x 23,18 (254,98); 12x 21,61 (259,32)',
        offers: [
          [
            'Quero + 1 Mês',
            209.9,
            'main',
            'https://pay.hest.com.br/c488ae44-a0a3-4c89-ae55-c25b761cda69',
          ],
          [
            'Quero + 3 Meses',
            335.7,
            'regular',
            'https://pay.hest.com.br/f54f6e0e-7b34-48dc-9428-f17fa82886c9',
          ],
          [
            'Quero + 5 Meses',
            461.5,
            'regular',
            'https://pay.hest.com.br/43e9fcfe-88c4-4261-bd14-fe95db275d76',
          ],
          [
            'Quero + 12 Meses',
            851.0,
            'regular',
            'https://pay.hest.com.br/befd5d53-a207-4efc-82ba-f5802e21898c',
          ],
          [
            'Quero + 1+1',
            239.8,
            'combo',
            'https://pay.hest.com.br/a2ee9aea-9d1d-4d73-ab38-d42876267c70',
          ],
          [
            'Quero + 2+2',
            365.6,
            'combo',
            'https://pay.hest.com.br/47df8100-aeca-48fc-aa3a-93eb8ece4962',
          ],
          [
            'Quero + 3+3',
            491.4,
            'combo',
            'https://pay.hest.com.br/ae955e4e-e6fe-4bd3-937f-5703f532e527',
          ],
          [
            '1 Mês 10%',
            188.91,
            'discount',
            'https://pay.hest.com.br/b0823bf0-769e-407c-9269-708726214e6b',
          ],
          [
            '1 Mês 20%',
            167.92,
            'discount',
            'https://pay.hest.com.br/ddaa1c6c-f596-4e87-bc7f-f6dfbbd46729',
          ],
          [
            '1 Mês - 30%',
            146.93,
            'discount',
            'https://pay.hest.com.br/9ed73aa5-6d8e-46dc-82df-b9cc0a40d3e5',
          ],
          [
            '3 Meses 10%',
            302.13,
            'discount',
            'https://pay.hest.com.br/16e21223-e240-4cc6-9b77-ee8536154b5b',
          ],
          [
            '3 Meses 20%',
            268.56,
            'discount',
            'https://pay.hest.com.br/a35d9fbd-3fb3-41bf-a36a-a69f4ad57167',
          ],
          [
            '3 Meses - Promoção',
            264.89,
            'discount',
            'https://pay.hest.com.br/813c4168-9f2b-46d4-8165-e11f7ed1f83a',
          ],
          [
            '5 Meses 10%',
            415.35,
            'discount',
            'https://pay.hest.com.br/07084e1c-583f-4a14-97e7-3e59877e6163',
          ],
          [
            '5 Meses 20%',
            369.2,
            'discount',
            'https://pay.hest.com.br/1d1dc946-d9d8-4a39-96ba-3dc1f71173c4',
          ],
          [
            '5 Meses - Promoção',
            352.95,
            'discount',
            'https://pay.hest.com.br/2c43ddab-c27a-470f-a8f4-3dbbacd0f74a',
          ],
        ],
      },
      {
        name: 'MSA TURBO',
        category: 'Curso / Mentoria',
        warranty: '7 dias',
        description:
          '"Musa Select Academy - MSA"; produtor DHRG T LTDA; R$ 397,00; oferta única; garantia 7 dias.',
        presentation: '',
        composition: '',
        notes:
          'Regras de conduta: não prometer aulas, módulos, acompanhamento, acesso vitalício ou ganhos financeiros. Comissão anunciada no marketplace: TETO de até R$ 218,35 (não confirma comissão líquida). Adicionais dos checkouts (opcionais, NÃO incluídos no preço, sem links próprios): cloreto de magnésio R$ 49,90; Edit - Vídeos que faturam milhões R$ 49,90; 1k em 7 dias R$ 97,00; PACK VIRAL R$ 19,90.',
        knowledge:
          'BASE DE CONHECIMENTO COMERCIAL — HEST (consulta 30/11/2026, moeda BRL).\n\nPRODUTO 3 — MSA TURBO: "Musa Select Academy - MSA"; produtor DHRG T LTDA; R$ 397,00; oferta única; garantia 7 dias; link https://pay.hest.com.br/9a72a9d4-1c94-432c-8681-4ccecf3c1504 ; comissão anunciada no marketplace: TETO de até R$ 218,35 (não confirma comissão líquida). Sem prometer aulas, módulos, acompanhamento, acesso vitalício ou ganhos financeiros.\nParcelamento: 1x 397,00; 2x 216,42 (432,84); 3x 145,92 (437,76); 4x 110,28 (441,12); 5x 88,92 (444,60); 6x 74,69 (448,14); 7x 64,54 (451,78); 8x 58,09 (464,72); 9x 52,05 (468,45); 10x 47,64 (476,40); 11x 43,66 (480,26); 12x 40,70 (488,40).',
        mainInstallments:
          '1x 397,00; 2x 216,42 (432,84); 3x 145,92 (437,76); 4x 110,28 (441,12); 5x 88,92 (444,60); 6x 74,69 (448,14); 7x 64,54 (451,78); 8x 58,09 (464,72); 9x 52,05 (468,45); 10x 47,64 (476,40); 11x 43,66 (480,26); 12x 40,70 (488,40)',
        offers: [
          [
            'Musa Select Academy - MSA',
            397.0,
            'main',
            'https://pay.hest.com.br/9a72a9d4-1c94-432c-8681-4ccecf3c1504',
          ],
        ],
      },
    ]

    for (const s of SEED) {
      let product = null
      try {
        product = app.findFirstRecordByFilter(
          productsCol,
          'company = {:company} && name = {:name}',
          {
            company: CRYSTAL,
            name: s.name,
          },
        )
      } catch (e) {
        product = null
      }
      if (!product) {
        product = new Record(productsCol)
        product.set('company', CRYSTAL)
        product.set('name', s.name)
        product.set('description', s.description)
        product.set('presentation', s.presentation)
        product.set('composition', s.composition)
        product.set('warranty', s.warranty)
        product.set('status', 'active')
        product.set('category', s.category)
        product.set('notes', s.notes)
        product.set('knowledge', s.knowledge)
        app.save(product)
        console.log('1750000210: produto criado — ' + s.name)
      }

      for (const o of s.offers) {
        let offer = null
        try {
          offer = app.findFirstRecordByFilter(offersCol, 'product = {:product} && name = {:name}', {
            product: product.id,
            name: o[0],
          })
        } catch (e) {
          offer = null
        }
        if (!offer) {
          offer = new Record(offersCol)
          offer.set('company', CRYSTAL)
          offer.set('product', product.id)
          offer.set('name', o[0])
          offer.set('price', o[1])
          offer.set('type', o[2])
          offer.set('checkoutUrl', o[3])
          offer.set('installments', o[2] === 'main' ? s.mainInstallments : '')
          offer.set('status', 'active')
          app.save(offer)
        }
      }
    }
    console.log('1750000210: seed de produtos/ofertas concluído')
  },
  (app) => {
    // Reverso só remove as coleções inteiras (nunca dados de outra origem).
    try {
      app.delete(app.findCollectionByNameOrId('product_offers'))
    } catch (e) {}
    try {
      app.delete(app.findCollectionByNameOrId('products'))
    } catch (e) {}
  },
)
