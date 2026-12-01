# Disponibilidade comercial da IA

O contexto compartilhado do chat e WhatsApp agora distingue:

- Disponíveis: produto ativo com oferta ativa, preço positivo e checkout HTTPS.
- Indisponíveis: produto inativo; não enviar checkout nem recomendar a compra.
- A confirmar: status desconhecido, ausência de oferta válida ou falha na consulta.

O cadastro é a fonte de liberação comercial. Não há sincronização externa de
estoque nesse módulo. Inativo não é sinônimo de falta de estoque: a IA deve dizer
“indisponível para venda no momento”, sem inventar motivo ou prazo de reposição.
Materiais antigos, nomes de pastas e anúncios não alteram a disponibilidade.

Uma falha de banco não é apresentada como catálogo vazio. A consulta é paginada
e isolada por empresa. Produtos inativos aparecem apenas com nome e condição;
seus preços e links não entram no contexto.

Validação local: `node --test tests/*.test.cjs` (15 testes isolados passaram).
Os testes de catálogo usam registros fictícios; não comprovam respostas reais do
agente, dados de produção ou integração com estoque externo. Build e deploy Skip
continuam pendentes. Incluir `hooks/lib/catalog_context.js` no pacote de deploy.

Materiais externos devem ser associados ao registro existente após conferência
do nome e da empresa. Novos produtos identificados devem ser criados inativos,
sem inventar preço, checkout ou estoque. Não criar produtos a partir de nomes de
campanhas, logos ou referências a produtos ocultos sem identificação.
