# Atendimento da Clara — relatório para o Skip

## Alterações no código

- Política única em `pocketbase/hooks/lib/customer_care.js`, compartilhada pelas
  rotas `/ai/test-chat`, `/ai/agent/chat` e pelo processamento do webhook WhatsApp.
- Respostas curtas e naturais, apresentação como assistente virtual com identidade
  da persona, sem fingir ser humana ou funcionária de fabricantes.
- Pergunta genérica de catálogo: apenas nomes dos produtos ativos, sem acrescentar
  preços, descontos, kits, planos ou checkout.
- Valores e condições conforme a dúvida; checkout quando solicitado ou quando há
  intenção clara de finalizar. Sem links repetidos ou pressão após recusa.
- Texto simples no WhatsApp, emojis moderados e no máximo uma pergunta breve.
- Não inventar dados, condições, alegações médicas ou transferências concluídas.
- Persona e catálogo são reenviados a cada turno, inclusive em conversas existentes
  e em recuperação de conversa expirada. O histórico nativo continua sendo usado.
- Nenhuma migração redefine ou apaga o agente; nenhuma alteração sobrescreve a
  persona real. A política complementa a persona no envio ao agente.

## Correção de caracteres incluída no mesmo PR

`TextField.max=0` aplica 5000 no PocketBase. O schema e a migração 1750000220
definem 200000 por campo; as rotas POST não zeram mais esse limite. O frontend
valida o tamanho e preserva o texto digitado se a releitura divergir.

## Evidências e limites

11 testes locais isolados passaram: oito de persistência/permissões e três de
entrega da política/contexto e ligação do webhook ao módulo compartilhado.
Comando: `node --test tests/persona.test.cjs`.

O armazenamento é simulado e o agente é um spy. O teste do webhook verifica sua
ligação ao módulo, sem executar HTTP, autenticação Meta ou envio. Esses testes
não comprovam qualidade das respostas de um modelo real. A sintaxe dos hooks foi
verificada. Build completo e CI ainda precisam de confirmação.

Não houve alteração de dados reais, envio pelo WhatsApp, publicação em produção
ou enfraquecimento de autenticação. Os diagnósticos `selftest_temp.pb.js` e
`ai_probe.pb.js` preexistentes ainda precisam ser retirados do backend implantado,
preservando as evidências necessárias. Não executá-los sobre a persona real.

## Validação solicitada ao Skip

1. Confirmar o método oficial de importar a branch/PR e o commit implantado.
   Não reconstruir o aplicativo nem substituir dados ou integrações.
2. Incluir o módulo `hooks/lib/customer_care.js` no pacote de hooks e confirmar
   que `require(__hooks + '/lib/customer_care.js')` funciona no runtime do Skip.
3. Executar build e regressões; aplicar schema/migração 1750000220 e conferir os
   limites efetivos. Preservar a persona de produção.
4. Em empresa descartável: POST HTTP de persona acima de 25000 caracteres e GET
   independente, comparando integralmente todos os campos. Não confundir o teste
   isolado deste PR com essa prova real.
5. Testar o agente real com “com quem falo?”, “quais produtos temos no catálogo?”,
   “quanto custa [produto]?” e “quero comprar”. Conferir identidade, catálogo atual,
   ausência de preços/links na listagem genérica e checkout correto quando pedido.
6. Repetir numa conversa existente após atualizar persona e catálogo. Testar
   recuperação de conversa expirada e isolamento entre empresas.
7. Validar o webhook em ambiente isolado com transporte de saída interceptado ou
   bloqueado, mantendo a validação de assinatura. Não enviar mensagens a terceiros.
8. Verificar tempo, custo e limite de contexto do agente com personas longas. O
   envio atualizado por turno aumenta o volume de entrada; capacidade de salvar
   200000 caracteres não garante capacidade de contexto do modelo.
9. Informar URL, versão, commit, respostas observadas e pendências. Somente então
   confirmar funcionamento em produção.
