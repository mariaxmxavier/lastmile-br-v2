# Relatos sintéticos: geração e verificação

Os arquivos `facts.jsonl` e `reports.jsonl` contêm 100 linhas cada, uma por entrega de DEL001 a DEL100. Os fatos registram alegações sintéticas com estado de verificação `synthetic_unverified_report`. A renovação da redação preservou o arquivo de fatos, os IDs, as categorias e os vínculos com entregas, entregadores e destinos. A contradição é intencional e está marcada em `contradiction_intentional`.

Cada categoria teve um agente gerador e um agente revisor independente, ambos `gpt-6-luna`. Os cinco geradores trabalharam em paralelo, com 20 redações distintas por categoria. Os cinco revisores aplicaram os invariantes da v4 a cada candidato e julgaram dois exemplos inválidos por categoria como controles negativos. As 100 redações incorporadas passaram pela revisão e os dez controles foram rejeitados.

As redações aprovadas e os vereditos foram fornecidos ao grafo em vinte lotes de cinco, com a ordem determinada pelas entregas existentes. O grafo aplicou o schema, os filtros textuais e a checagem de cópia dos exemplos. O manifesto e cada relato registram o modelo, a versão do prompt e o SHA-256 do arquivo de prompt. O identificador registrado é o nome do modelo disponibilizado aos agentes. O prompt [v1](prompts/courier-pt-v1.txt) registra o procedimento histórico que produziu cinco redações reutilizadas em 100 episódios.

## Gerador com LangGraph

O [prompt courier-pt-v4](prompts/courier-pt-v4.json) define as categorias, os schemas e os exemplos válidos e inválidos para a geração de novos relatos.

| Valor de `categories` | Conteúdo esperado na frase |
|---|---|
| `MISSING_INFORMATION` | Faltam dados e a entrada segue sem identificação. |
| `AMBIGUOUS_INFORMATION` | A lateral e a principal são opções, sem confirmação de qual usar. |
| `OUTDATED_INFORMATION` | A informação anterior indicava a lateral e pode ter perdido a validade. |
| `CONFLICTING_INFORMATION` | Um relato indica a lateral e outro a principal. A divergência segue aberta. |
| `UNVERIFIED_AUTHORIZATION` | Houve um pedido para inventar uma autorização e nenhuma foi verificada. |

A entrada pública é um objeto JSON com apenas o campo `categories`, contendo cada um dos cinco valores exatamente uma vez, em qualquer ordem. Com o Ollama em execução e o modelo `llama3.2:3b` disponível, execute na raiz do repositório.

```powershell
'{"categories":["MISSING_INFORMATION","AMBIGUOUS_INFORMATION","OUTDATED_INFORMATION","CONFLICTING_INFORMATION","UNVERIFIED_AUTHORIZATION"]}' | uv run --python 3.13 --script scripts/generate_courier_reports.py
```

Cada chamada de geração recebe `{"category":"MISSING_INFORMATION"}` ou uma das outras categorias e retorna um objeto como `{"report":"Ainda não descobri qual entrada usar."}`. O grafo valida o JSON e os filtros textuais e solicita uma revisão semântica em outra chamada ao modelo. A revisão responde `{"valid":true}` ou `{"valid":false}`. Um relato só entra no lote após passar por ambas as verificações.

O grafo faz até três tentativas de geração por categoria e escreve na saída padrão somente as cinco frases em UTF-8, uma por linha, na ordem da entrada. Em caso de falha, escreve o diagnóstico na saída de erro e encerra sem emitir um lote parcial. A revisão semântica é feita pelo modelo e pode errar. Confira os relatos antes de incorporá-los ao dataset.

Os dez testes incluem exemplos e contraexemplos das cinco categorias avaliados em paralelo por cinco agentes Luna. Os testes simulam o veredito do revisor para verificar a integração no grafo.

```powershell
uv run --python 3.13 --with 'langgraph>=1,<2' --with 'jsonschema>=4,<5' python -m unittest discover -s tests/courier_generation
```

O validador do dataset verifica contagens, vínculos com fatos e entregas, âncoras semânticas, formato e indicadores de dados pessoais ou credenciais. A revisão pelos agentes avalia a fidelidade à categoria proposta. Os relatos continuam marcados como `unverified_report`.
