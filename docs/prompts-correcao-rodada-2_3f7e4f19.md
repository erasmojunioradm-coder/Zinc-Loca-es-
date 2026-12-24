# ZiNC Decor & Festas — prompts da 2ª rodada

Análise de 24/12/2026 sobre o ZIP corrigido (zinc-_-decor-_-festas_1.zip). O seu sistema original não foi alterado.

## Como usar

Use o mesmo **Prompt de regras** do arquivo anterior (prompts-correcao-zinc.md), uma tarefa por vez e fazendo antes uma cópia do ZIP. Marcações: **[testado]** = reproduzi na prática; **[código]** = encontrei lendo o código.

---

## Tarefa A — Modo Treinamento pode apagar os dados reais [testado]

**Gravidade: alta.** Ao entrar no treinamento, o sistema guarda uma cópia dos dados reais e troca tudo por dados de exemplo. Se não conseguir guardar a cópia (armazenamento cheio, por exemplo), ele entra no treinamento mesmo assim. Nesse caso os dados reais somem do disco e a única cópia fica na memória, perdendo-se ao fechar o programa. No meu teste, o cliente real desapareceu.

```
Em src/modules/ajuda/trainingMode.ts, enterTrainingMode troca os dados reais por dados de exemplo mesmo quando a gravação da cópia de segurança (zinc_training_real_snapshot_v1) falha. A função writeControlValue ignora o erro e guarda só em memória.
Corrija assim:
1. Antes de trocar qualquer dado, grave a cópia e leia de volta para conferir que foi gravada por inteiro. Se falhar, NÃO entre no treinamento e mostre a mensagem "Não foi possível proteger seus dados; o treinamento não foi iniciado".
2. Guarde a cópia no mesmo lugar dos dados reais (banco de dados), não apenas no localStorage.
3. Exija, antes de entrar, um backup em arquivo bem-sucedido.
4. Se o programa for fechado durante o treinamento, ao reabrir devem aparecer os dados reais ou um aviso claro para sair do treinamento, nunca dados de exemplo como se fossem reais.
5. Bloqueie ou identifique como "treinamento" qualquer backup (manual ou automático) feito enquanto o modo estiver ativo.
Mantenha o comportamento de sucesso atual. Crie testes para: falha ao gravar a cópia, fechamento durante o treinamento e backup durante o treinamento.
```

Como testar: use uma cópia do sistema. Entre no treinamento, saia, e confira se seus cadastros voltaram.

---

## Tarefa B — Datas fixas que sobraram [código]

Os arquivos que citei na primeira rodada foram corrigidos, mas ficaram quatro pontos com “19/12/2026”.

```
Troque a data fixa '2026-12-19' pela data atual (todayLocal, de src/shared/utils/dates) em:
- src/modules/clientes/CustomerModal.tsx: o consentimento LGPD de um cliente novo nasce com a data 19/12/2026. Deve usar a data do cadastro.
- src/modules/clientes/CustomersView.tsx: a lista de clientes inativos usa TODAY_DEMO.
- src/modules/estoque/StockTabsPrimary.tsx: TODAY_DEMO, o dia selecionado e o início do período de disponibilidade.
Não altere datas de registros já gravados nem os dados de exemplo. Crie um teste que simule uma data diferente.
```

Como testar: cadastre um cliente novo e confira a data do consentimento LGPD.

---

## Tarefa C — Permissões liberadas quando não há usuários [código]

```
Em src/modules/acesso/permissions.ts, getActivePermissionContext considera "modo de teste" (isHeadlessTest) quando não existem usuários, e nesse caso hasSensitivePermission libera tudo. Em produção, isso é um risco se a lista de usuários ficar vazia por dado corrompido ou restauração incompleta.
Restrinja esse modo a testes automatizados (por exemplo, import.meta.env.MODE === 'test' ou uma função só chamada pelos testes). Em produção, sem usuário autenticado, tudo deve ser negado.
Ajuste os testes existentes para ativarem o modo de teste de forma explícita, sem enfraquecer nenhum teste.
```

Como testar: o sistema deve continuar pedindo a criação do administrador no primeiro uso e funcionar normalmente depois.

---

## Tarefa D — Detalhes de qualidade [código]

```
1. tests/scaleBenchmark.test.ts falhou uma vez por 3 ms (253 ms contra o limite de 250 ms) e passou na repetição. Dê uma folga maior ao limite para o teste não falhar à toa.
2. Os arquivos do Guia Mestre e dos prompts de correção estão em public/assets/aistudio e vão dentro do instalador. Mova-os para docs/ (que não vai no instalador), sem apagá-los.
3. Rode npm audit, explique os 9 alertas restantes (8 moderados e 1 alto) e corrija somente os compatíveis, sem --force, um grupo por vez.
```

---

## Prompt de reauditoria (depois das tarefas A a D)

```
Não altere nada. Faça uma nova auditoria independente: perda de dados (inclusive Modo Treinamento, restauração e migração SQLite), cálculos de dinheiro, datas, permissões e botões que não fazem o que prometem. Para cada problema, mostre o arquivo, como reproduzir e a gravidade. Separe o que foi testado do que é suspeita e diga o que não foi verificado.
```
