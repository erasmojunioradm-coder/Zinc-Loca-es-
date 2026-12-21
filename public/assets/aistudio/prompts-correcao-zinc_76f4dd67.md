# ZiNC Decor & Festas — prompts de correção

Análise de 21/12/2026 sobre o ZIP enviado. O seu sistema original não foi alterado.

## Leia antes de tudo

1. **NÃO clique em “Limpar dados de demonstração”.** Esse botão apaga também orçamentos, vendas e lançamentos financeiros verdadeiros (tarefa 1).
2. **Faça uma cópia do ZIP atual.** Se já houver dados reais, exporte também um backup e guarde fora do sistema. A restauração tem defeito (tarefa 3), mas não jogue o arquivo fora.
3. **NÃO deixe a IA rodar `npm audit fix --force`.** Isso troca versões importantes e pode quebrar o programa.
4. Ainda não use com clientes e dinheiro reais.

## Como usar

- Cole o **Prompt de regras** no começo de cada conversa com a IA.
- Depois envie **uma tarefa por vez**, na ordem.
- Faça o “Como testar”. Funcionou? Salve uma nova cópia do ZIP. Quebrou? Volte à cópia anterior.
- **[testado]** = reproduzi o erro na prática. **[código]** = encontrei lendo o código.

## Alcance da análise

Li o Guia Mestre, a memória do projeto, o relatório de segurança, o guia de publicação e a parte mais recente do histórico de mudanças. A memória e o relatório marcam como prontas coisas que não funcionam assim no código, por isso a IA não deve confiar neles.

O sistema compila e os 165 testes existentes passam (depois de gerar os ícones), mas eles não pegam os erros abaixo. Não cliquei nas telas, não testei o instalador e não li todos os arquivos linha por linha. **Nenhuma análise garante que achou todos os erros.** Depois das correções, use o prompt de auditoria do final.

**Correção do meu relatório anterior:** a assinatura na tela de contratos **calcula sim** um SHA-256 verdadeiro. O número sorteado é um segundo código, gravado no histórico da locação (tarefa 26). O que é falso no relatório de segurança do projeto é a parte das senhas.

---

## Prompt de regras

```
Atue como engenheiro de software sênior. Este sistema usa React, TypeScript e Electron. A prioridade é NÃO QUEBRAR o que funciona nem perder dados.

REGRAS PARA TODAS AS TAREFAS:
1. Faça somente a tarefa enviada. Não refatore, não renomeie, não troque bibliotecas e não mude o visual.
2. Primeiro confirme no código que o problema existe. Se não existir ou já estiver corrigido, diga e pare.
3. Antes de alterar, explique em linguagem simples o plano, os arquivos afetados e os riscos. Espere eu responder "pode fazer".
4. Não apague nem mude dados já salvos. Não renomeie as chaves "zinc_*". Dados antigos precisam continuar abrindo.
5. Crie um teste que falhe antes da correção e passe depois. Quando envolver dados, confira o que foi realmente gravado, não só o que está na memória.
6. Ao terminar, rode: node scripts/ensure-icons.mjs && npm run typecheck && npm test && npm run build
7. Se não puder rodar comandos, diga claramente. Nunca afirme que testou sem ter testado.
8. Não altere nem apague um teste só para ele passar.
9. No final, liste o que mudou e o que devo testar na tela.
10. Estas regras valem acima do Guia Mestre se houver conflito. Não confie nos "concluído" de docs/MEMORIA_DO_PROJETO.md nem em docs/RELATORIO_DE_SEGURANCA.md: confira no código.
11. Não crie novos dados de demonstração.
12. Não aumente a versão nem envie para o GitHub até eu pedir: uma versão nova publicada é oferecida como atualização ao programa instalado.
```

---

## Fase 1 — Parar a perda de dados

### Tarefa 1 — Limpeza de demonstração apaga dados reais [testado]

```
Em src/modules/acesso/demoCleanup.ts, a limpeza apaga TODOS os orçamentos, vendas, caixa, financeiro, estoque, compras, logística, WhatsApp, agenda, checklists, fidelização e fechamentos contábeis, inclusive os reais.
Corrija para remover somente registros comprovadamente de demonstração (marcados como demonstração ou com os IDs dos dados de exemplo). Na dúvida, preserve o registro.
Antes de limpar, gere um backup. Na confirmação, mostre quantos registros de cada tipo serão apagados.
Teste: crie um orçamento, uma venda e uma conta reais, limpe a demonstração e confirme que continuam gravados.
```

Como testar: use só uma cópia de teste, com um orçamento e uma venda inventados por você.

### Tarefa 2 — Aditivo de contrato não é salvo [testado]

```
Em src/modules/locacao/advanced/advancedStore.ts, as ações usam useRentalsStore.setState e useContractsStore.setState sem gravar. O novo total ou a nova data se perdem ao fechar o sistema.
Grave essas alterações usando o mesmo mecanismo de salvamento de cada módulo. Confira todas as ações do arquivo (aditivo, reagendamento e outras).
O aditivo também nasce como "assinado" sem ninguém assinar: deixe como pendente até haver assinatura. Ao estender datas, confira a disponibilidade.
Não recalcule contratos antigos automaticamente; apenas liste os que parecem inconsistentes.
```

Como testar: crie um aditivo, feche e reabra o sistema, e confira o valor. **Faça as tarefas 11 e 12 quando chegar nelas, pois são ligadas a esta.**

### Tarefa 3 — Restaurar backup não funciona [testado]

```
Após restaurar um backup (src/modules/backup), os dados que estavam na memória regravam por cima dos restaurados.
Corrija a restauração e a importação: bloqueie gravações durante o processo e recarregue o aplicativo logo depois, antes de qualquer salvamento. Valide o arquivo antes de substituir dados. Se falhar, mantenha os dados atuais.
Confirme também que o arquivo exportado pelo sistema pode ser importado de volta.
```

Como testar: faça backup, mude o nome da empresa, restaure. O nome antigo deve voltar.

### Tarefa 4 — Salvamento pode falhar sem aviso [código]

```
Os módulos gravam em localStorage, que tem limite pequeno, e os erros são ignorados em blocos catch vazios. O histórico de backups guarda cópias completas no mesmo espaço (com 7 cópias dos dados de exemplo ocupou cerca de 8 vezes o tamanho dos dados). Não há backup automático funcionando, e a pasta extra padrão é um caminho incompleto.
Faça:
a) alerta visível sempre que um salvamento falhar;
b) backups gravados como arquivos em uma pasta escolhida pelo usuário, guardando no localStorage só as informações de cada um (sem apagar backups antigos antes de exportá-los);
c) backup automático diário de verdade, respeitando as configurações existentes;
d) se um dado salvo estiver corrompido, NÃO carregar dados de demonstração nem gravar por cima: preserve o original e avise.
```

Como testar: faça um backup e veja se o arquivo aparece na pasta escolhida.

### Tarefa 5 — Lixeira apaga em vez de restaurar [testado]

```
Em src/modules/acesso/accessStore.ts, restoreTrashItem apenas remove o item da lixeira. Guarde o registro completo ao excluir e reinsira-o ao restaurar. Se um item antigo não tiver o registro completo, avise e mantenha-o na lixeira.
```

Como testar: exclua um usuário de teste e restaure.

---

## Fase 2 — Datas (urgente: o ano vira em poucos dias)

### Tarefa 6 — Datas travadas em 19/12/2026 [código]

```
Procure todas as datas fixas '2026-12-19' e '19/12/2026' usadas como "hoje", fora dos arquivos de dados de exemplo: NewRentalWizard, PaymentPanelModal, QuickAvailabilityModal, rentalAvailabilityEngine, advancedStore, contractsStore, quotesStore, pdvStore, AgendaView, agendaHelpers, OperationsView, operationHelpers, dashboardEngine e useLiveDashboardData.
Use a data atual com as funções de src/shared/utils/dates (horário local, não UTC). Nos testes, informe a data por parâmetro.
Não altere datas de registros já gravados.
```

Como testar: nova locação, pagamento e orçamento devem mostrar a data de hoje.

### Tarefa 7 — Agenda só mostra dezembro de 2026 [código]

```
AgendaView.tsx usa uma lista fixa de dezembro/2026 e a semana fixa de 14 a 20/12. Crie o calendário a partir da data atual, com botões de mês/semana anterior, próximo e "Hoje". Calcule os feriados do ano exibido. Mantenha o visual.
```

Como testar: avance para janeiro de 2027 e confira uma locação marcada lá.

### Tarefa 8 — Ano fixo e números repetidos [testado]

```
Os códigos LOC, ORC, CTR, PDV, ADT e OS usam "2026" fixo. O número do orçamento é calculado pela quantidade de registros e pode se repetir depois de uma remoção.
Use o ano atual e gere o próximo número a partir do maior já existente. Nunca renumere registros antigos.
```

Como testar: peça à IA para mostrar um teste simulando 02/01/2027.

---

## Fase 3 — Dinheiro

### Tarefa 9 — Pix da locação e do orçamento é inválido [testado]

```
buildPixCopyPastePayload em src/modules/locacao/rentalPricing.ts gera tamanhos errados e CRC fixo "ABCD". Use a lógica de buildPixBrCodeWithCrc (pdvStore.ts), que calcula o CRC corretamente.
Remova as chaves Pix de exemplo do código e das configurações padrão. Sem chave cadastrada, não gere Pix e peça o cadastro. Valide o tipo de chave (telefone com +55). Use nome e cidade cadastrados da empresa, respeitando os limites do padrão Pix.
No PaymentPanelModal, o "QR Code" é só um ícone: gere um QR real ou retire o desenho.
```

Como testar: gere um Pix de R$ 0,01 e confira o nome do recebedor no app do banco.

### Tarefa 10 — Fechamento de caixa errado [testado]

```
computeExpectedRegisterCash (pdvStore.ts) soma vendas em dinheiro de todos os caixas anteriores. Considere somente a sessão aberta, sem apagar vendas antigas e tratando o caixa que já estiver aberto.
Inclua os recebimentos de locação em dinheiro e defina o efeito de estornos.
No fechamento, deixe o campo "valor contado" vazio, em vez de já preenchido com o esperado.
```

Como testar: venda em dinheiro, feche e abra com R$ 0. O esperado deve ser R$ 0.

### Tarefa 11 — Devolução apaga a cobrança do aditivo [testado]

```
Em rentalsStore.performReturn, o total é recalculado só pelos itens e taxas, descartando valores de aditivos (no teste, caiu de R$ 1.200 para R$ 1.000). Preserve os valores dos aditivos e apenas acrescente os danos.
```

Como testar: faça um aditivo, registre a devolução e confira o total.

### Tarefa 12 — Financeiro conta o aditivo duas vezes [testado]

```
Em financeStore.buildAllReceivables, o valor do aditivo entra no saldo do contrato e também como conta separada (contrato de R$ 1.200 aparece como R$ 1.400). Conte uma única vez, respeitando contas já marcadas como pagas.
```

Como testar: a soma a receber deve ser igual ao total do contrato.

### Tarefa 13 — Comissão soma vendas de todos os meses [testado]

```
computeSellerCommissions (financeStore.ts) não filtra as vendas do PDV pelo mês. Filtre pelo mês escolhido e identifique o vendedor pelo ID ou nome completo, não pelo primeiro nome. Não altere comissões já pagas.
```

Como testar: um mês sem vendas deve dar comissão zero.

### Tarefa 14 — Devolução aceita quantidades impossíveis [testado]

```
performReturn aceita, por exemplo, 500 peças quebradas de um item com 2, e cobra por todas. Valide na tela e no store: inteiros, não negativos, e soma de boas, quebradas e perdidas sem passar da quantidade retirada. Impeça registrar a mesma devolução duas vezes.
```

Como testar: tente digitar um número maior que o alugado.

### Tarefa 15 — Armadilhas em locação e pagamento [código]

```
Em NewRentalWizard e PaymentPanelModal:
a) qualquer valor pago confirma a locação: confirme apenas ao atingir o sinal (ou com autorização explícita);
b) o frete vem preenchido com R$ 120,00: iniciar em zero;
c) o primeiro cliente vem selecionado: exigir a escolha;
d) aceita devolução antes da retirada: bloquear;
e) aceita pagar mais que o saldo e valores negativos em frete/desconto: bloquear;
f) no pagamento dividido, a primeira parte é sempre registrada como Pix: permitir escolher.
Mostre um plano separado para cada letra.
```

Como testar: tente cada situação acima.

---

## Fase 4 — Estoque e reservas

### Tarefa 16 — Kit alugado não reserva as peças [testado]

```
rentalAvailabilityEngine ignora linhas do tipo "kit". Ao calcular disponibilidade, expanda os kits em seus componentes, tanto na nova locação quanto nas existentes, e some linhas repetidas do mesmo produto. Considere o mesmo na devolução (danos, perdas e manutenção).
```

Como testar: alugue um kit e veja a disponibilidade de uma peça dele na mesma data.

### Tarefa 17 — Não existe como cancelar uma locação [código]

```
advanceStatus existe no rentalsStore, mas nenhuma tela o usa. Crie "Cancelar locação" com confirmação e motivo, liberando o estoque e mantendo o histórico. Não apague a locação nem pagamentos; trate multa ou devolução de valores conforme as regras cadastradas e peça minha decisão nos casos não definidos.
```

Como testar: cancele uma locação de teste e confira se as peças ficaram livres.

### Tarefa 18 — Reservas que não seguram o estoque [código]

```
Hoje: a falta de estoque só gera aviso na nova locação e na conversão de orçamento; a conversão pelo funil do WhatsApp cria locação sem itens e com cliente fora do cadastro; a "reserva de 24h" do orçamento não bloqueia peças.
Faça: impedir conflito (exceção só para administrador, registrada), considerar reservas de 24h ainda válidas, e exigir cliente e itens na conversão do funil. Impeça converter orçamento recusado ou vencido e converter duas vezes.
```

Como testar: tente alugar a mesma peça duas vezes na mesma data.

### Tarefa 19 — Inventário por código de barras conta errado [testado]

```
No stockStore, a contagem começa preenchida com o esperado, e cada leitura soma mais 1 (160 vira 161 ao bipar a primeira peça). Na leitura por código, a contagem deve começar em zero e itens não contados não podem ser ajustados sem confirmação. Compare o código de forma exata.
```

Como testar: bipe uma peça; o contado deve ser 1.

### Tarefa 20 — Caixa vende mais que o estoque [código]

```
No PDV, impeça quantidade acima do estoque disponível, também na finalização. No estorno, devolva somente o que realmente foi baixado.
```

Como testar: tente vender 5 de um item que tem 1.

---

## Fase 5 — Acesso e segurança

### Tarefa 21 — Não há login de verdade [código]

```
O sistema abre direto como administrador; a tela de login fecha no X e vem preenchida; há contas de demonstração com senhas conhecidas; o bloqueio por inatividade não funciona.
Exija login ao abrir, crie o primeiro administrador com senha própria, remova preenchimentos e atalhos de demonstração e implemente a inatividade. Planeje como não trancar o usuário atual para fora e como recuperar a senha. Teste antes em uma cópia.
```

Como testar: feche e reabra; nada deve aparecer sem senha.

### Tarefa 22 — Senhas mal protegidas [testado]

```
src/modules/acesso/crypto.ts usa um método caseiro cujo "salt" revela parte da senha. Use PBKDF2 ou scrypt com salt aleatório. Aceite o formato antigo só para convertê-lo no próximo login. Proteja também o PIN.
```

Como testar: entre com um usuário antigo e um novo.

### Tarefa 23 — Permissões sem efeito [código]

```
Permissões sensíveis (limite de desconto, cancelar contrato, ajustar estoque, fechar caixa, entre outras) são exibidas mas não aplicadas, e o PIN do caixa não é pedido. Aplique cada uma na ação e no store correspondentes. Entregue uma tabela do que foi aplicado.
```

Como testar: entre como atendente e tente uma ação proibida.

---

## Fase 6 — Coisas que parecem funcionar, mas não

### Tarefa 24 — Regras e cupons sem efeito [código]

```
Estas regras são configuráveis, mas não encontrei uso delas: devolucaoModo, permitirRetiradaSemSinal, caucaoAtiva, caucaoPercent, fechamentoQuantidadesDias, validadeOrcamentoDias, folgaHigienizacaoTextilHoras. Os cupons têm validação (validateCouponForRental), mas nenhuma tela a usa.
Para cada item, proponha implementar ou esconder. Aguarde minha escolha e faça um por vez.
```

Como testar: mude a regra e veja se o comportamento muda.

### Tarefa 25 — Botões de teste visíveis [código]

```
Esconda da versão final os botões "Simular 1.0.1" (backup/atualização) e "Simular alteração externa do PDF" (contrato), que altera um contrato assinado. Mantenha-os apenas em desenvolvimento.
```

### Tarefa 26 — Problemas no registro de contratos [código]

```
a) signRentalContract (rentalsStore) grava um número sorteado como "Hash de integridade". Grave o mesmo SHA-256 calculado pelo contractsStore e não altere registros antigos, apenas identifique-os.
b) Ao anexar o contrato assinado, só o nome e o tamanho do arquivo são guardados. Salve o arquivo de verdade em disco e inclua-o no backup.
```

Como testar: anexe um arquivo, reabra o sistema e tente abri-lo.

### Tarefa 27 — WhatsApp rejeita o DDD 55 [testado]

```
normalizeBrPhoneForWa confunde o DDD 55 com o código do Brasil. Adicione o 55 quando o número tiver 10 ou 11 dígitos. Teste (55) 99999-8888, um número com +55 e números de outros DDDs.
```

### Tarefa 28 — Imagem de login e documentação [código]

```
A imagem do login vem da internet e é bloqueada na versão instalada: use um arquivo local, sem afrouxar a segurança.
Corrija docs/RELATORIO_DE_SEGURANCA.md para descrever só o que o código realmente faz.
```

### Tarefa 29 — Bibliotecas com alertas de segurança [testado]

O verificador apontou 14 alertas (13 moderados e 1 alto).

```
Rode npm audit e explique cada alerta. NÃO use --force. Atualize apenas o que for compatível, um grupo por vez, rodando testes e build. Liste o que ficar pendente.
```

---

## Fase 6B — Achados ao comparar com o Guia Mestre

Faça as tarefas 31 a 33 antes da tarefa 30.

### Tarefa 31 — “Fechar mês” não trava nada [código]

```
O accountantStore marca o mês como fechado, mas nenhum outro módulo consulta isMonthClosed. Bloqueie, nos stores, criação, edição, baixa, estorno e exclusão de lançamentos com data em mês fechado, com mensagem clara. A reabertura continua exigindo permissão e justificativa.
```

Como testar: feche um mês de teste e tente alterar um lançamento dele.

### Tarefa 32 — Saída liberada sem as travas previstas [código]

```
Em RentalOperationsModal e rentalsStore.performCheckout: qualquer usuário pode marcar a liberação excepcional, e um pagamento parcial abaixo do sinal já passa como regular. Exija contrato assinado e sinal atingido, também no store. A exceção deve exigir a permissão correspondente e ficar auditada.
```

Como testar: pague menos que o sinal e tente registrar a saída.

### Tarefa 33 — Conferir o que o Guia Mestre pede

```
Não altere nada. Compare o código com o Guia Mestre (public/assets/aistudio/ZiNC_Guia_Mestre_v2_32c0796c.md), do Prompt 0 ao 31. Use a numeração do Guia: a memória do projeto numera diferente do Prompt 24 em diante. Para cada requisito, marque: FUNCIONA, PELA METADE, NÃO EXISTE ou NÃO VERIFICADO, com o arquivo que comprova. Não considere pronto só porque há uma tela ou um botão.
Depois proponha a correção de docs/MEMORIA_DO_PROJETO.md, do relatório de segurança e das notas de versão para refletirem a realidade.
```

---

## Fase 7 — Mudança grande (só com o resto estável)

### Tarefa 30 — Guardar os dados no banco SQLite

```
Os cadastros ficam em localStorage, embora o app tenha SQLite. O Prompt 0 do Guia Mestre proíbe guardar dados do negócio em localStorage. NÃO altere nada ainda. Apresente um plano em etapas, um módulo por vez, com backup obrigatório, migração que possa ser repetida sem duplicar, conferência de quantidades e valores, e forma de voltar atrás.
```

Como testar: compare clientes, contratos e totais antes e depois.

---

## Prompt de auditoria final

```
Não altere nada. Revise o sistema como um auditor independente: perda de dados, cálculos de dinheiro, datas, disponibilidade, permissões e botões que não fazem o que prometem.
Para cada problema, mostre o arquivo, como reproduzir e a gravidade. Separe o que foi testado do que é suspeita. Diga o que não foi verificado.
```

---

## Fase 8 — Prompts do Guia que ficaram de fora (só no fim)

Você me disse que foi até o Prompt 31, e a IA também dá como feito. Mas a IA mudou a numeração a partir do Prompt 24 e criou módulos que o Guia não pedia: Checklists, Simulador de lucro, Compras e Rotas e romaneio (que o Guia deixou fora de propósito). Não apague nada disso, pois pode já estar em uso.

Não encontrei no código estes prompts do Guia, pela numeração do Guia:

- 25 Layout do salão
- 27 Assistente inteligente
- 29 Ajuda, tutorial e modo treinamento (nem o botão “?” existe)
- 30 Dossiê para revisão profissional (os arquivos DOSSIE_TECNICO.md e ROTEIRO_REVISAO_PROFISSIONAL.md não existem)
- 31 O guia COMO_LIGAR_WHATSAPP_API.md não existe. O Guia pedia explicar e esperar sua decisão antes de construir, e na versão instalada a API só funciona com variáveis de ambiente configuradas no computador.

### Tarefa 34 — Dossiê para o programador (só documentos, baixo risco)

Faça logo depois da Tarefa 33. O Guia recomenda pagar poucas horas de um programador para revisar dinheiro, estoque e backup, e este dossiê ajuda nisso.

```
Execute somente o Prompt 30 do Guia Mestre, com base no estado REAL do código. Crie apenas docs/DOSSIE_TECNICO.md e docs/ROTEIRO_REVISAO_PROFISSIONAL.md. Não altere código. Inclua uma seção com as falhas conhecidas ainda abertas.
```

### Tarefa 35 — Prompts 25, 27 e 29 do Guia (um por vez, só quando tudo acima estiver estável)

```
Execute somente o Prompt [25, 27 ou 29] do Guia Mestre. Antes de qualquer alteração, apresente o plano: o que será criado e o que será alterado em arquivos existentes. Não mude o que já funciona além do necessário. Aguarde minha autorização.
```

Como testar: o “Teste de 2 minutos” de cada prompt, no próprio Guia.

