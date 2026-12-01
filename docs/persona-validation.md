# Correção da persistência da persona

Base auditada: e072d04f8e86b474c1d4a490215fa3a9c590fee0 (0.0.40).

## Causa e correção

PocketBase TextField.max=0 aplica o limite padrão de 5000 caracteres; não
significa ilimitado. Referência: https://pocketbase.io/jsvm/classes/TextField.html#max
As migrações antigas e a tentativa de reparo durante o POST zeravam esse valor.

O schema de publicação e uma nova migração definem 200000 caracteres por campo.
A migração não altera registros, regras de acesso, credenciais ou integrações.
As duas rotas POST deixam de modificar o schema durante uma requisição, validam
o limite antes da gravação e continuam comparando a releitura campo a campo.
O frontend preserva o rascunho quando a releitura diverge.

## Testes isolados

Execute `node --test tests/persona.test.cjs`.

O harness executa os callbacks reais das rotas em uma VM com armazenamento
serializado em memória e um validador que reproduz o limite documentado.
Testa criação e atualização, quatro campos simultâneos acima de 25000 caracteres,
Unicode, releitura exata, limpeza das regras, limite 200000/200001, autenticação,
papéis, isolamento por empresa e idempotência da migração.

Esses testes NÃO são um servidor PocketBase, um POST HTTP real ou o agente Skip.
Não comprovam chat real nem webhook real. Nenhum dado de produção é usado.

## Validação necessária no Skip antes de concluir

1. Confirmar a importação da branch/PR pelo mecanismo oficial do Skip.
2. Executar build, aplicar schema e migração 1750000220; verificar os limites.
3. Em empresa e usuário descartáveis, fazer POST HTTP com campos acima de 25000
   e GET independente, comparando todos os caracteres. Preservar a persona real.
4. Executar chat nativo com “Olá” e consulta de produtos; conferir com o catálogo
   dessa empresa. Repetir o processamento do webhook em ambiente isolado com
   transporte de saída bloqueado. Não enviar mensagens a contatos reais.
5. Confirmar versão/commit realmente implantado e somente então declarar produção.

Salvar 200000 caracteres não garante que o agente aceite ou use esse volume no
contexto. Esse limite é de armazenamento e precisa de validação separada no runtime.
