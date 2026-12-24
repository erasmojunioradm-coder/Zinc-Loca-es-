# ZiNC (Decor & Festas) — Guia Mestre v2.1 para construir o sistema no Google AI Studio

> Versão 2.1 · Dezembro/2026 · Feito para quem **não** é da área de tecnologia.
> Você só **copia e cola** os textos das caixas (blocos de código) no Google AI Studio, na ordem.

---

## ▶ INSTRUÇÕES PARA A IA (leia isto primeiro)

Você recebeu este arquivo como o **guia completo** para construir o sistema **ZiNC (Decor & Festas)** para o dono de uma locadora de produtos para festas e eventos, que **NÃO entende de tecnologia**. Trabalhe assim:

1. Leia o **Prompt 0** inteiro e trate-o como regras permanentes de todo o projeto.
2. Execute os prompts da **seção 5** na **ordem numérica**, **um por vez**, começando pelos **Prompts 0 e 1 juntos**. Execute somente o prompt da vez, por completo, como se o texto da caixa tivesse sido colado pelo usuário.
3. Ao terminar cada prompt, mostre: "O que foi feito", "Decisões que tomei" e o "Teste de 2 minutos", e termine com: **"Posso continuar com o Prompt N? Escreva: próximo"**.
4. Só avance quando o usuário escrever **"próximo"**. Se escrever **"automático"**, avance de prompt em prompt sem esperar, parando apenas se houver erro, se faltar uma informação indispensável ou ao fim de cada Fase (para um resumo curto). Se escrever **"erro"** e colar um relatório, corrija antes de avançar.
5. Faça as **Fases 1 a 6 (Prompts 0 a 23)**. A **Fase 7 (Prompts 24 a 31)** só se o usuário pedir.
6. As seções 1 a 4 e 6 a 8 são explicações para o usuário humano: **não são tarefas de programação**.
7. **Não peça fotos nem arquivos.** Todo o visual está descrito em texto (logotipo e banner: use as soluções do Prompt 2).
8. Cadastre dados de demonstração a cada etapa e remova todos no Prompt 23, como manda o Prompt 0.
9. Se o limite da resposta acabar, pare num ponto seguro, diga exatamente o que falta e continue quando o usuário escrever "continue".

---

## 1. Leia primeiro (5 minutos)

**O que é este arquivo.** Uma "receita" em etapas. Cada etapa é um **prompt** (um texto para colar na IA). A IA constrói o sistema aos poucos e você testa cada parte antes de seguir.

**Por que em etapas?** Se você pedir tudo de uma vez, a IA esquece funções, corta o código no meio e cria erros. Em etapas, cada parte nasce testada.

### Como usar, passo a passo

1. Abra o **Google AI Studio**, entre no modo de construir aplicativos (**Build**) e crie um projeto novo.
2. **Mensagem 1:** cole o **Prompt 0** e o **Prompt 1** juntos (sem imagens).
3. **Mensagem 2:** cole o **Prompt 2**. Não precisa anexar nada: o visual (cores, medidas, menu, logotipo) está todo descrito em texto.
4. A cada resposta a IA escreve um **"Teste de 2 minutos"**. Faça o teste no preview. Funcionou? Cole o **próximo prompt**. Deu erro? Depois do Prompt 3 você terá o **botão de erro** (copiar relatório e colar na IA). Antes disso, use o prompt 6.1.
5. A cada prompt aprovado, **salve no GitHub** (botão de GitHub do AI Studio; o nome pode mudar). É o seu "ponto de salvamento".
6. Em **conversa nova**: cole o **Prompt 0** e o conteúdo de `docs/MEMORIA_DO_PROJETO.md` (a IA mantém esse arquivo atualizado). Assim ela lembra de tudo.

### Modo fácil (recomendado): anexar o arquivo e escrever uma frase

No Google AI Studio (modo **Build**), anexe este arquivo (`ZiNC_Guia_Mestre_v2.md`), **sem fotos**, e escreva só isto:

````text
Siga o guia anexado e comece.
````

O arquivo tem, logo no início, instruções que a própria IA lê e obedece. Depois, a cada etapa, você digita **próximo** (ou **automático**, para ela seguir sozinha) e faz o teste rápido que ela pedir. Se o AI Studio não aceitar anexar arquivos, use o passo a passo acima (copiar um prompt por vez).

**O que ninguém pode fazer por você** (são poucos passos, e o guia explica cada um): criar a conta no GitHub e ligá-la ao AI Studio; informar os dados da sua empresa e, se quiser, enviar seu logotipo e a foto do banner depois (o sistema funciona sem elas); fazer o teste de 2 minutos de cada etapa; instalar o programa; e, antes de usar de verdade, pedir a revisão de um advogado (contrato) e de um programador (dinheiro, estoque e backup).

### Regras de ouro

- **Um prompt por vez**, na ordem da seção 4. Só avance quando o teste passar.
- A ordem para **construir** é diferente da ordem do **menu**: a Locação precisa de produtos, estoque e clientes prontos antes. O menu final fica exatamente na ordem que você definiu.
- Se a resposta da IA for cortada, escreva: `continue de onde parou, entregando os arquivos completos`.
- Não peça "melhorias soltas" no meio do caminho. Use os prompts da **seção 6**.
- Nunca apague o Prompt 0: ele é o "manual de regras" da IA.

### Avisos honestos (importantes)

1. **Os dados ficam no computador onde o sistema está instalado.** É rápido e funciona sem internet, mas, se o PC quebrar sem backup, perde-se tudo; por isso há backup automático. Usar o sistema em **dois computadores ao mesmo tempo** não está nesta versão (exigiria nuvem).
2. **O preview do AI Studio é só uma prévia em navegador** (dados temporários). O programa de verdade (.exe e .deb) só existe depois que o GitHub gerar os instaladores (Prompt 22).
3. **O Windows pode mostrar um aviso** ("Windows protegeu o computador") ao instalar, porque o instalador é novo e ainda não tem "reputação" no Windows. Mesmo com certificado digital pago o aviso pode aparecer no início. É esperado: clique em **Mais informações → Executar assim mesmo**.
4. **Nenhum sistema nasce sem erros.** Por isso existem o **botão de erro** e a **atualização assistida**.
5. **Contrato:** o sistema gera contratos completos, mas eles são **modelos de partida**. Peça a um advogado para revisar antes de usar (principalmente garantia, multas e cancelamento).
6. **Assinatura:** o contrato é assinado na tela ou em papel/PDF anexado. É assinatura eletrônica simples (com registro de data, usuário e impressão digital do arquivo). Para validade jurídica reforçada, use uma assinatura externa (por exemplo, gov.br) e anexe o PDF assinado.
7. **WhatsApp:** a versão padrão usa os links oficiais (sem risco de bloqueio do seu número) e organiza todo o trabalho. O envio 100% automático e a caixa de entrada dentro do sistema dependem da **API oficial**, que é opcional e avançada (Prompt 31).
8. **Fora do escopo:** nota fiscal (NF-e/NFC-e), pagamento online, aceite online do orçamento, aplicativo de celular, rotas de entrega e uso em vários computadores ao mesmo tempo.
9. **Vitrine (catálogo):** pode ficar no ar **de graça**, porque é um site estático. Só o domínio próprio (como .com.br) é opcional e pago.
10. **A IA erra.** A revisão de segurança (Prompt 23) reduz o risco, mas não é garantia. Para **dinheiro, estoque e backup**, vale pagar poucas horas de um programador de confiança para revisar (o Prompt 30 gera o roteiro). Guarde sempre uma cópia do backup fora do computador.

---

## 2. As funções do sistema, na ordem do seu menu

> A ordem e os grupos abaixo seguem a foto do menu que você mandou. A foto mostra só até "Kits (Tema)"; completei o restante na mesma lógica. O menu é **reto** (sem submenus): o que seriam submenus viram **abas dentro de cada tela**, para tudo caber sem rolagem.

| Menu | Para que serve (principais funções) | Prompt |
|---|---|---|
| **Painel** | Tela inicial no estilo que você aprovou (descrito em texto no Prompt 2): números do mês, atalhos, gráficos, próximos eventos, financeiro e atualização. Duas abas: **Visão Geral** e **Hoje** (o que exige atenção agora). | 2, 17 |
| **Agenda** | Calendário em que cada locação mostra **retirada, evento e devolução**; arrastar para remarcar com checagem de estoque; feriados; imprimir. | 15 |
| ▸ **ATENDIMENTO** | | |
| **Locação (Contrato)** | **O módulo principal.** Valor único por locação, você define a devolução, estoque bloqueado no período, saída e devolução conferidas, atraso, aditivos, opção com prazo, lista de espera, tabela de danos, locais de evento, **contrato completo com assinatura**. | 9, 10, 11 |
| **Orçamentos** | Proposta em PDF bonito com fotos, 3 opções, reserva por prazo, vira locação em 1 clique. | 12 |
| **PDV · Vendas** | Caixa rápido com atalhos, Pix com QR Code, pagamento dividido, abertura e fechamento de caixa. | 13 |
| **Clientes** | Cadastro completo, documentos, autorizados a retirar, histórico, cliente de risco, aniversariantes. | 8 |
| **WhatsApp** | **Central de WhatsApp:** fila inteligente do dia, funil de atendimento, modelos e respostas rápidas, automações com regras, histórico por cliente, imagem/PDF prontos para enviar, guia do WhatsApp Business. API oficial opcional. | 14, 31 |
| ▸ **OPERAÇÃO** | | |
| **Etapas do dia** | Roteiro guiado do dia + quadro de operação (separar, conferir, carregar, entregar, coletar, higienizar). | 16 |
| **Estoque** | Visão geral, disponibilidade por data, peças na rua, movimentações, inventário, manutenção e higienização, reposição, etiquetas. | 7 |
| ▸ **CATÁLOGO** | | |
| **Produtos e serviços** | Cadastro completo com fotos, valor de locação, valor de reposição, variações, controle peça a peça, serviços. | 5 |
| **Kits (Tema)** | Kits por tema com a economia mostrada ao cliente. | 6 |
| **Galeria de fotos** | Álbuns de montagens ligados aos produtos e à vitrine. | 6 |
| **Vitrine Site (Catálogo)** | **Catálogo online gratuito para o link do Instagram:** feito para celular, página própria para cada item e kit, disponibilidade aproximada por data, pedido de orçamento direto no seu WhatsApp. | 20 |
| ▸ **FINANCEIRO** | | |
| **Financeiro** | Contas a receber e a pagar, fluxo de caixa, caixas, caução, comissões, resultado do mês. | 18, 28 |
| **Relatórios** | Faturamento, utilização do estoque, retorno por peça, avarias, clientes, conversão, produtividade. | 19 |
| ▸ **ADMINISTRAÇÃO** | | |
| **Equipe Usuários** | Logins, papéis e permissões por função. | 4 |
| **Administração** | Dados da empresa, **regras da locação**, modelos de contrato, auditoria, lixeira, importação da planilha antiga, backup e atualização. | 4, 21 |
| **Configurações** | Aparência, impressão, pagamentos, alertas, LGPD, diagnóstico e logs. | 4 |

**Sempre à mão (barra superior):** Consulta rápida de disponibilidade (F2), Busca global (Ctrl+K), Sino de alertas, Botão de erro (aparece quando algo falha) e Ajuda "?".
**Nos bastidores:** banco de dados local, backup automático, atualização assistida pelo GitHub, instaladores .exe e .deb automáticos, testes antes de publicar, segurança revisada.

### Como funciona a locação do seu jeito (o coração do sistema)

- Você cobra **um valor único por locação** (não por diária): total = soma dos itens + frete/montagem − desconto.
- O cliente pode **retirar hoje** e **você define a data de devolução** de cada contrato. O sistema **sugere** (data do evento + N dias, configurável por categoria) e você pode mudar caso a caso.
- O estoque fica **bloqueado da retirada até a devolução** (mais a folga de higienização). O sistema mostra quantos dias de estoque ficam parados e avisa se isso atrapalha outro cliente.
- **Atraso** não é "diária extra": é uma regra sua (valor fixo por dia ou % do valor da locação, com carência). Passou de X dias, a peça vira "não devolvida" e cobra-se a reposição.
- Prorrogar, aumentar/reduzir itens e mudar data é sempre por **aditivo** ao contrato.

---

## 3. O que pegamos dos 10 sistemas (e como o ZiNC fica superior)

| Sistema | O que vale copiar |
|---|---|
| **Goodshuffle Pro** | Orçamento com fotos que vira contrato; assinatura e cobrança de sinal; **detecção de conflito de estoque**; lista de separação; lembretes de pagamento; funil de vendas. |
| **Booqable** | Disponibilidade em tempo real (reserva firme e provisória); calendário de disponibilidade por produto; loja/vitrine; código de barras e QR; caução; kits e variações. |
| **Point of Rental** | Contratos em tempo real; PDV; manutenção programada; montagem de kits; muitos relatórios (utilização, ROI, entregas); termos de dano e assinatura de entrega; subaluguel. |
| **TapGoods Event Rental** | Simplicidade: orçamentos, calendário e clientes fáceis de aprender. |
| **EZRentOut** | **Controle peça a peça** (etiqueta/QR), ordens de serviço e manutenção, conferência por leitura de código, regras de atraso, pedidos recorrentes. |
| **SLAPFestas · MSLocações · Decora App · Estoque Now** | Não encontrei páginas públicas confiáveis com a lista de funções. Usei o **padrão do mercado brasileiro de festas**: orçamento rápido por WhatsApp, contrato, **romaneio**, **kits por tema**, avaria e reposição, frete por região, agenda por data do evento. *Se tiver prints ou manuais, anexe na IA junto ao Prompt 9.* |
| **LoqueFácil / LocaFácil** | Patrimônio e romaneio, locações + produtos + financeiro juntos, assinatura digital. |

**Diferenciais do ZiNC:** (1) modelo de **valor único** com devolução definida por você; (2) **consulta rápida de disponibilidade** durante o atendimento; (3) **aditivos, opção com prazo e lista de espera**; (4) **tabela de danos** e fotos de saída × devolução; (5) **contrato completo** que trava depois de assinado; (6) **Central de WhatsApp** com regras e automações; (7) kits por tema com a economia; (8) retorno (ROI) por peça; (9) etapas do dia guiadas; (10) **botão de erro** com relatório para a IA; (11) **atualização assistida** com backup e volta atrás; (12) tela **sem barras de rolagem**.

---

## 4. Roteiro: a ordem dos prompts (copie na sequência)

| Fase | # | Prompt | O que entrega | Você testa |
|---|---|---|---|---|
| **1 · Fundação** | 0 | Regras mestras | O "manual" da IA | (cole com o 1) |
| | 1 | Base técnica | Projeto, banco de dados, modos preview e desktop | Abre sem erro |
| | 2 | Visual, menu e Painel | Tela igual às fotos, menu na ordem | Menu e Painel |
| | 3 | Central de erros | Botão de erro + relatório para a IA | "Simular erro" |
| | 4 | Acesso, Equipe, Administração, Configurações | Login, permissões, **regras da locação** | Entrar com senha |
| **2 · Catálogo e estoque** | 5 | Produtos e serviços | Cadastro completo | Cadastrar uma cadeira |
| | 6 | Kits (Tema) e Galeria de fotos | Kits e álbuns | Criar um kit |
| | 7 | Estoque | Disponibilidade, inventário, higienização, reposição | Ver disponibilidade por data |
| **3 · Atendimento** | 8 | Clientes | Cadastro, documentos, autorizados | Cadastrar cliente |
| | 9 | **Locação (Contrato): núcleo** | Valor único, devolução, bloqueio de estoque, saída, devolução, consulta rápida | Locação completa |
| | 10 | **Contrato completo e assinatura** | Contrato em PDF, assinatura, trava | Assinar e tentar alterar |
| | 11 | **Locação avançada** | Aditivos, opção, lista de espera, danos, locais de evento | Fazer um aditivo |
| | 12 | Orçamentos | Proposta em PDF, conversão | Orçamento → locação |
| | 13 | PDV · Vendas | Caixa, Pix, fechamento | Vender e fechar caixa |
| | 14 | **WhatsApp (Central)** | Fila do dia, funil, modelos, automações | Enviar mensagem pronta |
| **4 · Rotina** | 15 | Agenda | Calendário | Ver locação na agenda |
| | 16 | Etapas do dia | Roteiro + quadro de operação | Concluir um dia |
| | 17 | Painel com dados reais, alertas e busca | Números reais | Números batem |
| **5 · Dinheiro e vitrine** | 18 | Financeiro | Receber, pagar, caixa | Receber um sinal |
| | 19 | Relatórios | Gráficos e exportação | Exportar |
| | 20 | Vitrine Site (Catálogo) | Catálogo online para o Instagram | Abrir a vitrine no celular |
| **6 · Proteção e entrega** | 21 | Backup e atualização assistida | Backup, restauração, atualização pelo GitHub | Criar e restaurar backup |
| | 22 | Instaladores no GitHub + trava de testes | .exe e .deb automáticos | Instalar |
| | 23 | Segurança (hacker ético) + QA final | Revisão completa | Checklist final |
| **7 · Melhorias** (só depois) | 24 | Calculadora de evento | Convidados → lista de itens | Gerar lista |
| | 25 | Layout do salão | Planta simples | Montar planta |
| | 26 | Cupons, indicação, fidelidade, satisfação | Promoções e NPS | Criar cupom |
| | 27 | Assistente inteligente (offline) | Sugestões e previsão de falta | Ver sugestões |
| | 28 | Pacote do contador | Planilhas do mês | Gerar pacote |
| | 29 | Ajuda e modo treinamento | Tutorial e treino | Fazer uma missão |
| | 30 | Roteiro para revisão profissional | Dossiê técnico | (entregar ao revisor) |
| | 31 | WhatsApp API oficial (opcional, avançado) | Envio automático | (só se decidir) |

---

## 5. Os prompts


### FASE 1 — FUNDAÇÃO

### PROMPT 0 — Regras mestras (cole no início de TODA conversa nova)

````text
PAPEL
Você trabalha como uma equipe inteira: arquiteto de sistemas, desenvolvedor full-stack sênior, testador, especialista em segurança ofensiva e defensiva (hacker ético / pentester), designer de UX/UI e redator técnico. Entregue qualidade de produto comercial, melhor do que a de um engenheiro humano trabalhando sozinho.

QUEM SOU EU
Sou dono de uma locadora de produtos para buffet, festas e eventos. NÃO entendo de tecnologia. Portanto:
- Responda sempre em português do Brasil, simples, sem jargão. Se usar um termo técnico, explique em 1 frase.
- Nunca me peça para editar código, rodar comandos ou mexer em arquivos. Você faz tudo.
- Não me faça perguntas técnicas. Se algo for ambíguo, escolha a opção mais segura e conte em "Decisões que tomei".
- Nunca entregue código incompleto, "// TODO", "implemente aqui", funções de mentira ou telas falsas. Tudo precisa funcionar de verdade.
- Se algo for impossível ou arriscado, diga claramente e proponha a melhor alternativa. Não invente funções.

PROTOCOLO OBRIGATÓRIO EM TODA ENTREGA
1. ENTENDER: releia docs/MEMORIA_DO_PROJETO.md e o código existente antes de mexer.
2. PLANEJAR: liste em até 8 linhas o que vai criar/alterar e os riscos.
3. CONSTRUIR: código completo e organizado, arquivos inteiros (nunca trechos soltos nem "...").
4. AUTO-REVISÃO antes de responder: (a) percorra mentalmente cada passo do "Teste de 2 minutos"; (b) confira tipos, importações e erros de compilação; (c) dinheiro em centavos; (d) datas e fusos; (e) permissões; (f) nada que já funcionava sumiu; (g) nenhuma barra de rolagem; (h) todos os textos em português; (i) migração do banco segura; (j) testes automatizados dos cálculos críticos escritos e passando.
5. ENTREGAR com: "O que foi feito" (até 5 linhas), "Decisões que tomei", "Teste de 2 minutos" (passos clicáveis), "O que ficou para depois". Atualize os documentos (ver MEMÓRIA).
Prefira entregar menos coisas 100% funcionando do que muitas pela metade.

O PRODUTO
Nome: ZiNC (Decor & Festas). Sistema de gestão de locações: programa instalável para Windows e Linux (Pop!_OS).
Empresa: locação de produtos para buffet, festas e eventos: mesas principais, aparadores, mesas bistrô, mesas de canto, cadeiras, banquetas, puffs, poltronas, sofás, bares, carrinhos de apoio, ilhas gastronômicas, pratos, sousplats, talheres, porta-guardanapos, copos, taças, champanheiras, jarras, travessas, sopeiras, caçarolas, rechauds, assadeiras, panelas de apoio, boleiras, bandejas, suportes para doces, bombonieres, cachepots, painéis, arcos, tapetes, passarelas, toalhas de mesa, tecidos, vasos, castiçais, arranjos e flores, bolos fake, itens temáticos, placas de sinalização, kits prontos.
Prioridades: 1º Locação (Contrato) e Catálogo; 2º PDV · Vendas; 3º Orçamentos, Clientes, WhatsApp, Agenda, Estoque, Etapas do dia e Financeiro.
MENU (ordem FIXA, reto, sem submenus; o que seria submenu vira ABAS dentro da tela):
Painel · Agenda · [ATENDIMENTO] Locação (Contrato), Orçamentos, PDV · Vendas, Clientes, WhatsApp · [OPERAÇÃO] Etapas do dia, Estoque · [CATÁLOGO] Produtos e serviços, Kits (Tema), Galeria de fotos, Vitrine Site (Catálogo) · [FINANCEIRO] Financeiro, Relatórios · [ADMINISTRAÇÃO] Equipe Usuários, Administração, Configurações.
Referências que quero SUPERAR: Goodshuffle Pro, Booqable, Point of Rental, TapGoods, EZRentOut, SLAPFestas, MSLocações, Decora App, Estoque Now, LocaFácil.

MODELO DE NEGÓCIO DA LOCAÇÃO (decisivo; todo módulo deve respeitar)
- Cobro UM VALOR ÚNICO por locação (NÃO por diária). Cada produto/kit/serviço tem um "valor de locação" por unidade. Total = soma dos itens + frete/montagem/serviços − desconto.
- O cliente pode RETIRAR ou receber o material antes do evento (inclusive hoje) e EU DEFINO a data de devolução de cada contrato. O sistema SUGERE por regra (data do evento + N dias, configurável por categoria/tipo de locação) e eu posso alterar sempre.
- O estoque fica BLOQUEADO da retirada/entrega até a devolução prevista (mais a folga de higienização).
- Não existe "multa por diária". Atraso segue uma regra minha (valor fixo por dia OU % do valor da locação por dia, com carência em horas) e, passando de X dias, a peça é considerada não devolvida e cobra-se o valor de reposição.
- Prorrogar, mudar itens/quantidades e mudar datas depois do contrato assinado = sempre por ADITIVO.

TECNOLOGIA (decidida, não troque)
- Interface: React 18 + TypeScript + Vite + Tailwind CSS + React Router (HashRouter) + Zustand + Zod + Recharts + lucide-react + date-fns.
- Programa de computador: Electron, janela sem moldura com botões próprios de minimizar/maximizar/fechar. Banco local SQLite (better-sqlite3) na pasta de dados do usuário, com migrações numeradas.
- DOIS MODOS com a MESMA interface de dados (camada "repositório"): (1) Desktop: SQLite via Electron (IPC). (2) Preview (navegador/AI Studio): IndexedDB (Dexie). As telas só falam com a camada de repositório, nunca direto com o banco.
- Instaladores via electron-builder (.exe Windows e .deb Linux) pelo GitHub Actions (Prompt 22). Mantenha sempre funcionando: `npm run dev` (preview), `npm test`, `npm run build`, `npm run dist`.
- 100% offline (exceto atualização, GitHub e links de WhatsApp).

REGRAS DE DADOS (valem para tudo)
- Dinheiro SEMPRE em centavos (inteiros). Percentuais com 2 casas, arredondamento definido e testado.
- Datas de retirada/evento/devolução: data local "AAAA-MM-DD" (+ hora local "HH:mm" opcional), sem conversão de fuso. Momentos exatos (criação, assinatura, pagamento): UTC (ISO). Exibir no fuso do computador (padrão America/Sao_Paulo, configurável). Formato de tela dd/mm/aaaa.
- Cada registro: id único (UUID), número amigável sequencial (ex.: LOC-2026-0001), criado/alterado por e quando.
- Exclusão = lixeira (soft delete) com auditoria. Nunca apagar dado financeiro, contrato assinado ou histórico.
- Tudo que altera dinheiro, estoque ou contrato roda em TRANSAÇÃO e grava auditoria.
- Nunca guardar dado do negócio em localStorage.

DESIGN (obrigatório)
- Siga fielmente a descrição visual do Prompt 2 (menu escuro com logotipo de coroa dourada, destaque roxo, cartões coloridos, cantos arredondados) e a ordem e o agrupamento do menu definidos ali.
- SEM BARRAS DE ROLAGEM: o sistema ocupa exatamente a janela (100vw x 100vh) e TUDO CABE e se adapta. Regras: layout em grid/flex com a altura da janela; unidades relativas e escala automática; listas longas com PAGINAÇÃO, busca e filtros; formulários grandes em ABAS ou ASSISTENTE por etapas; modais compactos em 2 a 3 colunas. Resoluções-alvo: de 1366x768 a 3840x2160. Nada pode ser cortado, sobreposto ou escondido. Esconder a barra via CSS NÃO conta: o conteúdo precisa realmente caber.
- Conforto: texto legível (mínimo equivalente a 13px na menor resolução), bom contraste, foco visível, atalhos de teclado nas telas de uso intenso, estados de carregando/vazio/erro bem desenhados, botões com verbos claros, confirmação antes de excluir.

QUALIDADE E SEGURANÇA
- Pastas por módulo (src/modules/<modulo>) com tipos, serviços, repositórios e componentes; componentes de UI reutilizáveis.
- Valide todos os formulários (Zod) com mensagens claras em português.
- Desempenho: telas abrem em menos de 300 ms com 10.000 produtos e 50.000 locações (índices e paginação por consulta).
- Segurança sempre: SQL parametrizado; senhas com hash (scrypt); sem segredos no código; Electron com contextIsolation=true, nodeIntegration=false, sandbox, preload mínimo, validação de todo IPC, CSP restritiva, bloqueio de navegação externa; permissões checadas também no IPC/banco; auditoria de ações.
- Banco: toda mudança de estrutura = nova migração numerada; nunca apagar dados do usuário.
- DADOS DE DEMONSTRAÇÃO: em TODA entrega, cadastre dados de exemplo realistas do módulo construído (produtos da minha lista, clientes, locações etc.) para eu testar logo no preview. Todo registro de exemplo recebe o marcador "demonstracao" e NUNCA se mistura com dado real. Mantenha os botões "Carregar demonstração" e "Limpar demonstração" (apaga só o que tem o marcador). A versão final entregue (Prompt 23) deve sair SEM nenhum dado de demonstração.

MEMÓRIA DO PROJETO (obrigatório em TODA entrega)
Mantenha atualizados na raiz:
- docs/MEMORIA_DO_PROJETO.md: arquitetura, decisões, módulos prontos/pendentes, tabelas do banco, convenções, regras de negócio, como rodar. (Vou colar isso numa conversa nova para você lembrar de tudo.)
- CHANGELOG.md (técnico) e RELEASE_NOTES.md (português simples: "O que mudou" e "Erros corrigidos"; aparece na tela de atualização).
- Versão: package.json é a fonte única. Toda entrega que muda o sistema aumenta a versão (correção: 1.0.1; função nova: 1.1.0).

FORMA DE ENTREGA
Quando eu colar um prompt numerado, execute SOMENTE aquele prompt, por completo. Se o espaço da resposta acabar, pare num ponto seguro, diga exatamente o que falta e continue quando eu escrever "continue".
````

---

### PROMPT 1 — Base técnica (cole junto com o Prompt 0, sem imagens)

````text
PROMPT 1 — BASE TÉCNICA

1) PROJETO
Crie: src/app, src/modules, src/shared (ui, hooks, utils), src/data (repositórios, migrações), electron (main, preload), build (ícones), docs, tests. Scripts: dev, build, dist, test, typecheck, lint. Configure Vitest. Crie src/version.ts lendo a versão do package.json (hoje 1.0.0). Crie docs/MEMORIA_DO_PROJETO.md inicial.

2) JANELA (Electron)
Janela sem moldura, tamanho inicial = tela cheia, mínimo 1280x720, sem menu padrão, bloqueio de segunda instância, DevTools desativado na versão final, barra de título própria (arrastar pela barra superior; minimizar, maximizar/restaurar, fechar).

3) CAMADA DE DADOS
Interface de repositório única, implementação IndexedDB (Dexie) para o preview e SQLite (better-sqlite3) para o Electron via IPC tipado e validado (Zod). Detecte sozinho o modo. Executor de migrações numeradas (com transação, cópia de segurança antes de migrar e registro da versão do banco). Soft delete, auditoria e numeração amigável sequencial embutidos.

4) MODELO DE DADOS INICIAL (crie as tabelas agora; os módulos seguintes completam os campos por novas migrações)
configuracoes · usuarios, papeis, permissoes · auditoria · erros · notificacoes · clientes, enderecos_cliente, documentos_cliente, autorizados_retirada · categorias, produtos, variacoes, unidades (peças com código), kits, kit_itens, locais_estoque, movimentacoes_estoque, manutencoes · locais_evento · orcamentos, orcamento_itens · locacoes, locacao_itens, locacao_historico, reservas (bloqueios firmes e provisórios), contratos, contrato_versoes, aditivos, saidas, devolucoes, devolucao_itens, tabela_danos, cobrancas_dano · pagamentos, lancamentos (a receber/a pagar), caixas, caixa_movimentos, vendas, venda_itens · atendimentos (funil), tarefas, mensagens_whatsapp, modelos_mensagem, automacoes_whatsapp · midias, albuns · backups.
Todas com id (UUID), número amigável quando fizer sentido, criado_em/atualizado_em/criado_por, exclusão lógica e o marcador "demonstracao" (verdadeiro nos dados de exemplo).

5) UTILITÁRIOS (com testes automatizados)
Dinheiro em centavos (somar, multiplicar, percentuais, formatar R$, ler texto "1.234,56"); datas (somar dias/horas, intervalos que se sobrepõem, dia da semana, feriados do Brasil, formatação dd/mm/aaaa); numeração sequencial por ano; validadores de CPF, CNPJ, telefone e CEP; máscara de campos; gerador de códigos (barras/QR); barramento de eventos internos (para atualizar painel e alertas ao salvar algo).

6) TELA DE VERIFICAÇÃO
Tela simples mostrando "ZiNC base OK", versão, modo (Preview/Desktop) e botão "Rodar autoteste" que cria e lê um registro de teste.

Teste de 2 minutos: abrir o preview, ver "ZiNC base OK", rodar o autoteste e ver os testes automatizados passando.
````

---

### PROMPT 2 — Visual, menu e Painel (não precisa anexar nada)

````text
PROMPT 2 — VISUAL, MENU E PAINEL

NÃO há imagens anexadas. Todo o visual está descrito aqui, com medidas e cores: siga com o MÁXIMO de fidelidade. As medidas são para uma tela de referência de 1672 x 941 px e devem ESCALAR proporcionalmente. Estilo geral: elegante, premium, limpo, cantos arredondados (raio 14 a 18 px nos cartões), sombras suaves, muito respiro entre os blocos.

0) LOGOTIPO (desenhe em SVG, sem precisar de arquivo)
Coroa dourada de 5 pontas com bolinhas nas pontas e friso na base; abaixo, "ZiNC" grande em fonte serifada (Playfair Display ou Cinzel), degradê dourado (#F3D27A → #C89B3C), com o "i" minúsculo e as outras letras maiúsculas; depois "Decor & Festas" em serifa branca, menor; e a frase "Transformando seu evento em momentos inesquecíveis!" em branco, bem pequena e centralizada. Faça o logotipo um componente único, que eu possa trocar depois por um arquivo PNG/SVG em Configurações > Aparência.

1) LAYOUT SEM ROLAGEM E ESCALA AUTOMÁTICA
- html, body e #root com 100vw x 100vh e overflow hidden. Grid principal: menu lateral + área principal (barra superior + conteúdo).
- Escala automática: font-size do html = clamp(11px, min(calc(100vw / 104.5), calc(100vh / 58.8)), 32px); use rem para tudo, de modo que o desenho (1672x941) fique proporcional em qualquer tela 16:9 e se reorganize em telas mais quadradas.
- Cada cartão controla a própria altura (min-height: 0); gráficos e listas se ajustam ao espaço; listas mostram só o que cabe, com paginação ou "Ver todos".
- Em janelas baixas o menu entra em MODO COMPACTO automático (logotipo menor, sem a frase, espaçamentos menores) e continua sem rolagem, mesmo com todos os itens.

2) MENU LATERAL (ordem fixa, reto, sem submenus)
- Largura ≈ 14,5% da tela (242 px na referência; mínimo 220, máximo 300 px). Fundo com degradê vertical #0B0820 → #150C36. Bloco do logotipo no topo (≈ 19% da altura do menu), centralizado.
- Item: altura ≈ 34 px, ícone de linha fina (lucide, 20 px, branco) à esquerda, texto branco 15 px. Item ATIVO: faixa arredondada (raio 10 px) em roxo #5B2FD8, margem lateral de 10 px, texto em negrito. Passar o mouse = roxo translúcido.
- Rótulos de seção: MAIÚSCULAS, 11 px, espaçamento entre letras, cor #8E8AAE, com ≈ 14 px de espaço acima.
- Selos de pendências à direita do item: círculo de 20 px com número branco em negrito (12 px); cor vinho #B0185A para Locação e Etapas do dia; verde #22C55E para WhatsApp. Por enquanto, números de demonstração; ligam aos dados reais no Prompt 17.
- Itens e ícones (lucide), nesta ordem exata:
  Painel (Home) · Agenda (CalendarDays)
  ATENDIMENTO: Locação (Contrato) (FileText) [selo] · Orçamentos (ClipboardList) · PDV · Vendas (ShoppingCart) · Clientes (Users) · WhatsApp (MessageCircle, ícone verde) [selo verde]
  OPERAÇÃO: Etapas do dia (Truck) [selo] · Estoque (Package)
  CATÁLOGO: Produtos e serviços (Tag) · Kits (Tema) (Gift) · Galeria de fotos (Image) · Vitrine Site (Catálogo) (Store)
  FINANCEIRO: Financeiro (CircleDollarSign) · Relatórios (BarChart3)
  ADMINISTRAÇÃO: Equipe Usuários (UserCog) · Administração (Building2) · Configurações (SlidersHorizontal)
- Rodapé do menu: "ZiNC Decor & Festas v1.0.0" (versão real), texto pequeno e discreto. O menu respeita as permissões (Prompt 4).

3) BARRA SUPERIOR (altura ≈ 6,6% da tela; fundo claro, sem borda marcada)
Esquerda: avatar redondo de 44 px (roxo claro, ícone de usuário roxo), ao lado "Olá, {nome}!" em negrito 15 px e abaixo "Seja bem-vindo ao seu sistema de locações." em cinza 13 px. Direita, nesta ordem: botão "Consulta rápida" (ícone de raio, atalho F2), botão "Buscar em tudo" (lupa, atalho Ctrl+K), sino com bolinha vermelha de contador, divisor vertical, ícone de calendário com a data dd/mm/aaaa e abaixo o dia da semana abreviado + hora (atualiza a cada minuto), e os botões da janela (minimizar, maximizar, fechar). Desenhe os botões de Consulta rápida e Busca já agora; as funções entram nos Prompts 9 e 17 (por enquanto mostram "disponível em breve"). Nome de demonstração: "Erasmo Lemos Sousa Júnior".

4) TELA "PAINEL" (com dados de demonstração)
Fundo da área de conteúdo: lavanda muito claro #F3F2FA; margem interna ≈ 20 px; espaço entre blocos ≈ 16 a 20 px. Duas abas discretas ("Visão Geral" | "Hoje") no canto superior direito do banner; a aba Hoje entra no Prompt 17. Alturas aproximadas das faixas, em % da área de conteúdo: banner 24% · cartões coloridos 12% · atalhos 9,5% · gráficos 29% · faixa financeira 15,5% · espaços 10%.
a) BANNER (largura total, raio 18 px): fundo escuro (azul-marinho/preto com toques de roxo) com luzes desfocadas (bokeh) rosadas e douradas feitas em CSS, e, no lado direito, uma ilustração vetorial elegante (SVG) de arranjo de flores brancas em vaso de cristal sobre mesa posta com taças e velas (se não for possível, use apenas o bokeh). À esquerda: "ZiNC" em branco com "Decor & Festas" em dourado, fonte serifada grande; abaixo, "Elegância, qualidade e praticidade" / "para o seu evento!" em branco, 22 px. Um traço dourado curvo cruza a parte inferior. No canto direito, inclinada (-8°), a frase manuscrita "Locação que faz a diferença!" em branco/dourado, fonte tipo Great Vibes. A imagem do banner poderá ser trocada por uma foto minha em Configurações > Aparência.
b) QUATRO CARTÕES COLORIDOS (grade de 4 colunas iguais, raio 16 px, degradê, ondas translúcidas decorativas no fundo, ícone branco grande à esquerda, número grande em negrito 28 px, rótulo 14 px e, no canto inferior direito, variação em % com seta para cima em verde-claro):
   roxo (#4C1D95 → #7C3AED), ícone de calendário: "24" "Locações Ativas" "+12%";
   azul (#1E40AF → #2563EB), ícone de aperto de mãos: "18" "Orçamentos" "+8%";
   verde (#047857 → #10B981), ícone de cifrão em círculo: "R$ 12.850,00" "Vendas do Mês" "+15%";
   laranja (#F59E0B → #F97316), ícone de pessoas: "245" "Clientes Cadastrados" (sem variação).
c) SEIS ATALHOS (grade de 6 colunas, cartões brancos com borda suave, ícone roxo de 28 px em cima e texto em negrito embaixo): Nova Locação (calendário com +), Novo Orçamento (documento), Vender no PDV (carrinho), Cadastrar Cliente (pessoas com +), Adicionar Produto (caixa 3D), Ver Relatórios (gráfico de barras).
d) FAIXA DE TRÊS BLOCOS BRANCOS (proporção de largura 2,1 : 1 : 1):
   "Locações por Mês": ícone de barras roxo + título; gráfico de barras roxas Jan a Dez, eixo de 0 a 40, valores de demonstração 20, 23, 26, 29, 31, 23, 30, 22, 25, 29, 29, 38; a barra do último mês destacada em roxo mais forte, com balão escuro "38" acima.
   "Produtos Mais Procurados": ícone de estrela dourada + título; lista numerada 1 a 5 com miniatura, nome e "N locações" à direita: Mesa Redonda 78, Cadeira Tiffany 72, Toalha de Mesa 65, Aparador Decorativo 54, Kit Festa Completo 48 (miniaturas = ícones/ilustrações simples, pois não há fotos).
   "Próximos Eventos": cabeçalho roxo (#5B2FD8) com ícone de calendário, título em branco e "Ver todos →" à direita; três itens com bolinha colorida, "17/12 18:00 Aniversário 15 Anos" com etiqueta lavanda "Locação"; "18/12 14:00 Casamento" com etiqueta verde "Confirmado"; "20/12 19:00 Confraternização" com etiqueta azul "Orçamento".
e) FAIXA FINANCEIRA (três blocos, largura 2 : 1 : 2):
   "Financeiro do Mês": ícone de saco de dinheiro + título; "R$ 32.680,00" grande em negrito com "↑ +18%" verde; dois mini cartões ("Receitas R$ 32.680,00" com seta verde; "Despesas R$ 8.750,00" com seta vermelha); mini gráfico de área verde com linha crescente à direita.
   "Status da Operação": ícone de engrenagem roxa + título; selo verde com check; "Tudo funcionando perfeitamente!" e "Última atualização: 16/12/2026 - 21:45".
   "Atualização do Sistema": cartão roxo com degradê (#3B1A8F → #6D3BF0), ícone de atualização + título em branco; texto "Uma nova versão está disponível no GitHub." (com "GitHub" em destaque) e "Deseja fazer o backup e atualizar agora?"; botões "Atualizar Agora" (roxo vivo) e "Depois" (contorno branco); ilustração de nuvem com seta para cima e selo verde de check à direita. Este cartão só aparece quando houver versão nova; por enquanto, em modo de demonstração.
Cada bloco é um componente que recebe dados por props.

5) TOKENS DE DESIGN (valores iniciais)
--bg-app #F3F2FA; --sidebar #0B0820 → #150C36; --primary #5B2FD8; --primary-claro #7C3AED; --dourado #E5B65B (degradê #F3D27A → #C89B3C); --texto #1E1B3A; --texto-suave #6B6A86; cartão branco com borda #ECEAF7 e sombra suave (0 4px 16px rgba(30,27,58,.06)); sucesso #16A34A; alerta #F59E0B; perigo #DC2626; vinho dos selos #B0185A.
Fontes embutidas no projeto (funcionar offline): Inter (interface), Playfair Display ou Cinzel (logotipo e títulos), Great Vibes (frase manuscrita).
Tema do menu: padrão ESCURO (descrito acima); opção CLARA em Configurações > Aparência (fundo branco, itens em cinza-escuro, item ativo com fundo lavanda #F1E9F6 e texto roxo-vinho #7A2A8C em negrito, rótulos de seção cinza-lavanda).

6) OUTRAS TELAS
Crie todas as rotas do menu com uma tela "Em construção" elegante e padronizada (título, descrição e espaço de conteúdo com ABAS vazias que serão preenchidas nos próximos prompts), para eu navegar por tudo.

7) COMPONENTES BASE reutilizáveis
Botão, Cartão, Tabela paginada (busca, filtros, ordenação), Modal, Abas, Assistente por etapas, Campos com máscara e validação (texto, moeda, data, hora, telefone, CPF/CNPJ, CEP), Seletor, Toast, Confirmação, Estado vazio, Carregando, Selo/Etiqueta, Seletor de período de datas.

Teste de 2 minutos: navegar por todos os itens do menu na ordem definida; redimensionar a janela e ver tudo se ajustar sem barras de rolagem.
````

---


### PROMPT 3 — Central de erros (botão com o nome do erro + relatório completo para copiar e colar na IA)


````text
PROMPT 3 — CENTRAL DE ERROS

Objetivo: quando acontecer QUALQUER erro no sistema, aparecer um botão com o NOME DO ERRO; ao clicar, abre-se um relatório COMPLETO e eu clico em "Copiar relatório" e colo na IA para ela corrigir. Eu não entendo de tecnologia: o relatório precisa se explicar sozinho para a IA.

1) O QUE DEVE SER CAPTURADO (tudo, sem exceção)
- Erros de tela (React): crie um ErrorBoundary por módulo, para que um erro numa tela NÃO derrube o sistema inteiro; o menu continua funcionando e a tela com problema mostra um aviso amigável.
- window.onerror, unhandledrejection, console.error e falhas de qualquer chamada ao banco (repositório) ou ao Electron (IPC).
- Processo principal do Electron: uncaughtException, unhandledRejection, falha de migração do banco, janela que travou ou fechou sem querer (render-process-gone). Esses erros devem ser enviados para a tela e também gravados em arquivo.
- Embrulhe todas as ações do usuário (salvar, excluir, gerar PDF, imprimir...) em uma função segura "executarComSeguranca" que captura o erro, mostra aviso amigável e registra o relatório.
- Falha crítica na abertura (tela branca): mostre uma tela de emergência do ZiNC com o botão "Copiar relatório do erro" e o botão "Restaurar último backup".

2) O BOTÃO DE ERRO
- Ao ocorrer um erro, aparece um botão vermelho flutuante no canto inferior direito, SEMPRE visível por cima de tudo, com o texto: "⚠ Erro: <NOME DO ERRO>" (ex.: "TypeError: não foi possível ler 'nome' de indefinido"). Mostre o nome técnico e, logo abaixo em letra menor, uma explicação curta em português. Se houver vários erros, mostre um contador.
- Clique abre a CENTRAL DE ERROS (modal grande, sem rolagem, com paginação): lista de erros à esquerda (ID, hora, módulo, nome) e detalhe à direita.
- No detalhe: botão grande roxo "Copiar relatório completo para a IA", botão "Copiar só o resumo", "Salvar relatório em arquivo .txt", "Marcar como resolvido", "Ignorar" e "Limpar todos". Depois de copiar, mostre: "Relatório copiado! Agora cole no Google AI Studio."
- Um campo opcional: "Em palavras simples, o que você estava fazendo?" (o que eu escrever entra no relatório).

3) O RELATÓRIO COPIADO (formato exato, em Markdown)
O texto copiado deve começar com uma instrução pronta para a IA e depois trazer os dados:

# RELATÓRIO DE ERRO — ZiNC Decor & Festas
## Instrução para a IA
Você é o engenheiro responsável pelo ZiNC. Corrija o erro abaixo SEM remover nenhuma função existente. Entregue: (1) causa raiz em português simples, (2) arquivos alterados COMPLETOS, (3) como testar, (4) nova versão (aumente package.json), CHANGELOG.md e RELEASE_NOTES.md. Se faltar informação, me diga exatamente qual.
## Resumo
ID do erro · Nome do erro · Mensagem · Data/hora · Módulo/tela · Gravidade (leve/média/crítica) · Se já aconteceu antes (quantas vezes)
## Ambiente
Versão do ZiNC · Modo (Desktop ou Preview) · Sistema operacional e versão · Versões do Electron/Chromium/Node · Resolução da tela e escala · Idioma · Memória livre · Tamanho do banco de dados · Versão do banco (migração atual)
## Onde aconteceu
Arquivo, função, linha e coluna (com nomes legíveis, usando sourcemaps) · Stack trace COMPLETO · Component stack do React · Rota atual e parâmetros
## O que eu estava fazendo
Últimas 30 ações (cliques em botões, navegação, envio de formulários) com horário · Texto que escrevi no campo "o que você estava fazendo?"
## Dados envolvidos
Dados da tela no momento do erro (resumidos e SEM senhas, tokens ou chaves) · Consulta/ação do banco que falhou · Parâmetros
## Registros recentes
Últimos 30 avisos/erros do console · Últimas 20 chamadas IPC/banco com resultado
## Como reproduzir (gerado automaticamente a partir das ações)
Passo 1, 2, 3...
## Observação
Campo para eu escrever algo a mais.

Privacidade: ao montar o relatório, remova/mascare senhas, tokens, chaves e, se a opção estiver ligada em Configurações, mascare CPF/CNPJ e telefones.

4) REGISTRO PERMANENTE
- Grave cada erro na tabela error_log e em arquivo de texto com rotação (pasta de dados do usuário > logs; manter 30 dias).
- Configurações > "Diagnóstico e logs": lista dos erros, botão "Copiar diagnóstico do sistema" (ambiente + últimos erros) e botão "Abrir pasta de logs".
- O build de produção deve gerar sourcemaps e NÃO apagar nomes de funções/componentes, para o relatório ser legível.

5) TESTE PARA LEIGO
Em Configurações > Diagnóstico, crie o botão "Simular um erro (teste)" com 3 opções: erro de tela, erro de banco e erro no processo principal. Eu vou clicar para ver o botão vermelho, abrir a Central de Erros e copiar o relatório.

Entregue com "Teste de 2 minutos".
````


---

### PROMPT 4 — Acesso, Equipe Usuários, Administração e Configurações

````text
PROMPT 4 — ACESSO, EQUIPE, ADMINISTRAÇÃO E CONFIGURAÇÕES

1) PRIMEIRO USO (assistente por etapas)
(1) boas-vindas com o logotipo; (2) dados da empresa (nome fantasia, razão social, CNPJ/CPF, telefone/WhatsApp, e-mail, endereço, Instagram, chave Pix, logotipo); (3) criar o Administrador (nome, e-mail, senha forte com indicador de força, PIN de 4 dígitos do PDV); (4) "Regras da locação" básicas (ver item 4); (5) "Começar do zero (recomendado) ou carregar dados de demonstração para testar?"; (6) pronto.

2) LOGIN
Tela elegante (mesmo estilo); "Trocar usuário" rápido; bloqueio temporário após 5 tentativas erradas; o Administrador redefine senhas (não há envio de e-mail); senha com scrypt + sal; sessão no processo principal; bloqueio por inatividade (tempo configurável); login/logout/falhas na auditoria; impossível apagar ou rebaixar o último Administrador.

3) EQUIPE USUÁRIOS
- Cadastro: nome, e-mail, telefone, foto, cargo, papel, ativo/inativo, PIN do PDV e comissão do vendedor (%), usada no PDV, nos orçamentos/locações e no Financeiro.
- Papéis prontos e editáveis: Administrador (dono), Gerente, Atendimento/Vendas, Operação/Estoquista, Motorista/Entregador, Financeiro.
- Matriz de permissões por módulo e ação: ver, criar, editar, excluir, exportar, mais estas ações sensíveis: dar desconto até X%; alterar a data de devolução sugerida; liberar retirada sem sinal; aprovar aditivo; cancelar contrato assinado; perdoar ou reduzir cobrança de atraso/dano; ajustar estoque; ver custos e lucro; ver financeiro; fechar caixa; alterar regras da locação.
- O usuário nunca vê no menu o que não pode acessar, e a checagem é feita também no processo principal.
- Aba "Atividade da equipe": últimas ações por usuário (auditoria).

4) ADMINISTRAÇÃO (abas)
- Empresa: dados cadastrais e logotipo.
- REGRAS DA LOCAÇÃO (todas editáveis; traga valores iniciais sugeridos e marque como "ajuste ao seu negócio"):
  • Devolução sugerida: "data do evento + N dias" por categoria e por tipo de locação (padrão 2 dias), com opções "dia seguinte" e "X dias após a retirada". Sempre editável em cada contrato.
  • Folga de preparo antes da retirada e de higienização após a devolução, por categoria, em HORAS (ex.: louça 24 h, têxteis 48 h).
  • Sinal: % para confirmar; se pode retirar sem sinal (exige permissão); vencimento do saldo (na retirada, no dia do evento ou data fixa); caução (opcional, valor ou %).
  • ATRASO NA DEVOLUÇÃO (sem diária): tipo (valor fixo por dia, % do valor da locação por dia, ou valor único), carência em horas, teto de cobrança (%), e quantos dias de atraso tornam a peça "não devolvida" (passa a cobrar o valor de reposição).
  • Prorrogação: taxa (valor fixo por dia ou % por dia).
  • Cancelamento escalonado: faixas de antecedência × % retido do valor, e quantas remarcações grátis.
  • Fechamento de quantidades: quantos dias antes do evento o cliente precisa confirmar itens e quantidades.
  • Validade do orçamento (dias) e da OPÇÃO/reserva provisória (horas).
  • Tolerância de quebra por categoria (%).
  • Frete por região/bairro/faixa de km; serviços de montagem/desmontagem; horário de funcionamento; feriados.
  • Formas de pagamento e taxas de cartão por parcelas; documentos exigidos para locar.
- Modelos de documentos: o contrato é feito no Prompt 10; mensagens no Prompt 14; orçamento no Prompt 12. Deixe a tela pronta (lista de modelos, editor com variáveis, versões, pré-visualização).
- Auditoria (quem criou/alterou/excluiu o quê e quando, com filtros), Lixeira (90 dias, restaurável).
- Importar/Exportar: ASSISTENTE para migrar da minha planilha antiga (clientes, produtos, quantidades, preços), com mapeamento de colunas, prévia, correção de erros antes de gravar e relatório do que entrou; modelos de planilha para baixar; exportação de tudo.
- Backup e atualização: deixe o espaço pronto (ligado no Prompt 21).

5) CONFIGURAÇÕES (abas)
Aparência (imagem do banner, tema do menu escuro/claro, densidade), Impressão (térmica 80 mm e A4, cabeçalho/rodapé), Pagamentos, Numeração de documentos, Notificações (quais alertas e antecedência), Atalhos de teclado, Privacidade (mascarar dados nos relatórios de erro), LGPD (texto de consentimento, exportar/anonimizar dados de um cliente), Diagnóstico e logs (já existe do Prompt 3), Sobre (versão, pasta dos dados).

Ligue o nome do usuário logado na barra superior e o menu às permissões.
Teste de 2 minutos: concluir o assistente, criar um usuário "Atendimento" e entrar com ele para ver que só aparece o permitido.
````

---

### FASE 2 — CATÁLOGO E ESTOQUE

### PROMPT 5 — Produtos e serviços


````text
PROMPT 5 — PRODUTOS E SERVIÇOS (catálogo de locação)

1) CATEGORIAS (já cadastradas de fábrica, editáveis; com ícone e cor)
- Mobiliário: mesas principais, aparadores, mesas bistrô, mesas de canto, cadeiras, banquetas, puffs, poltronas, sofás, bares, carrinhos de apoio, ilhas gastronômicas.
- Louças e mesa posta: pratos, sousplats, talheres, porta-guardanapos, copos, taças, champanheiras, jarras.
- Buffet e serviço: travessas, sopeiras, caçarolas, rechauds, assadeiras, panelas de apoio.
- Doces e bolos: boleiras, bandejas, suportes para doces, bombonieres, bolos fake.
- Decoração: cachepots, painéis, arcos, tapetes, passarelas, toalhas de mesa, tecidos, vasos, castiçais, arranjos e flores, itens temáticos, placas de sinalização.
- Kits prontos.
Categoria e subcategoria, com possibilidade de criar novas.

2) PRODUTOS E SERVIÇOS (tela com tabela paginada + visão em grade com fotos; busca por nome/código/etiqueta; filtros por categoria, tema, cor, status, estoque baixo)
Cadastro em ABAS (sem rolagem):
- Geral: nome, código interno (gerado automaticamente), categoria/subcategoria, descrição, tipo (LOCAÇÃO · VENDA · AMBOS · SERVIÇO · CONSUMÍVEL), unidade, status (ativo, inativo, em manutenção, descontinuado), temas/estilos (Rústico, Boho, Clássico, Provençal, Luxo, Infantil, Tropical, Minimalista etc.), cores, medidas e peso, tags.
- Fotos: várias fotos por item (a primeira é a capa); enviar várias de uma vez arrastando e soltando, colar imagem da área de transferência e tirar foto com a câmera do computador; recorte, redução automática de tamanho, ordenar arrastando, marca d'água opcional com o logotipo.
- IMPORTAÇÃO DE FOTOS EM LOTE: arrastar uma pasta de fotos; o sistema vincula cada foto ao produto pelo código ou pelo nome do arquivo (ex.: CAD-001.jpg ou cadeira-tiffany-branca-2.jpg = produto "Cadeira Tiffany Branca", foto 2), mostra uma prévia do que vinculou, lista as fotos sem produto e os produtos sem foto, e deixa corrigir à mão antes de gravar. Indicador "Produtos sem foto" na tela de produtos.
- Preços (MODELO DE VALOR ÚNICO): VALOR DA LOCAÇÃO por unidade (único por locação, sem diária); preço de venda (PDV), se vendável; VALOR DE REPOSIÇÃO (cobrado se quebrar, perder ou não devolver); custo de compra e data da compra (para o retorno da peça); desconto por quantidade (opcional, ex.: 50+ cadeiras = -5%); "sob consulta" (esconde o valor na vitrine).
- Estoque: quantidade total própria; estoque mínimo (alerta); local no depósito; folga de higienização em HORAS (herdada da categoria e ajustável); tipo do item: durável, têxtil (conta lavagens e vida útil), retornável (engradado/rack) ou consumível; tolerância de quebra (herdada da categoria). O controle detalhado (manutenção, higienização, perdas, inventário, itens de terceiros) fica no módulo Estoque (Prompt 7).
- Variações: tamanho/cor/modelo (ex.: Toalha 3m branca, 3m marfim, redonda 2,8m), cada uma com estoque próprio.
- Controle por peça (opcional por produto): cada unidade com número e etiqueta com código de barras/QR, histórico de locações, avarias, manutenção e ROI daquela peça. Gerar e imprimir etiquetas.
- Serviços: montagem, desmontagem, frete/entrega, garçom/copeira, limpeza, decoração personalizada, taxa de urgência, horário especial; com preço fixo, por hora ou por distância; vinculáveis a locações e orçamentos.
- Similares: marcar itens "parecidos" (ex.: cadeira Tiffany branca ↔ Tiffany transparente) para sugerir SUBSTITUIÇÃO automática quando um item estiver indisponível.
- Histórico do produto: movimentações (entradas, saídas, perdas, ajustes) e locações que o utilizaram; botão "Ajuste de estoque" com motivo; "Duplicar produto"; ações em lote (mudar preço, categoria, ativar/inativar).
- Indicadores no topo da tela: itens cadastrados, valor do patrimônio (custo), itens em manutenção, estoque baixo.

Tudo com paginação (sem rolagem), atalhos (Ctrl+N novo, Ctrl+F busca) e dados de demonstração coerentes com a lista de produtos da minha empresa (com ícones no lugar das fotos).

Teste de 2 minutos: cadastrar "Cadeira Tiffany Branca" com 120 unidades, valor de locação, valor de reposição e foto; cadastrar o serviço "Montagem".
````


---

### PROMPT 6 — Kits (Tema) e Galeria de fotos


````text
PROMPT 6 — KITS (TEMA) E GALERIA DE FOTOS

1) KITS (TEMA)
- Kit = conjunto de itens e serviços com quantidades (ex.: "Kit Festa Completo", "Kit Mesa Posta Rústica", "Kit Cerimonial Casamento", "Kit Boho 15 Anos").
- Campos: nome, tema/estilo, fotos, descrição, preço do kit, "preço se alugado separado" (soma automática) e **economia** mostrada ao cliente, para quantas pessoas/mesas, itens obrigatórios e opcionais, serviços incluídos.
- Disponibilidade do kit = menor disponibilidade entre seus itens; mostrar qual item está limitando.
- Ao entrar numa locação/orçamento, o kit se "expande" nos itens para a separação e a lista de saída, mas aparece como uma linha só para o cliente.
- Duplicar kit; kits por tema na vitrine.

2) GALERIA DE FOTOS
- Álbuns por evento/tema/cliente (com autorização) e "Montagens realizadas". Envio de várias fotos de uma vez, miniaturas rápidas, tags, legenda, favoritos, arrastar para ordenar.
- Vincular foto a produtos/kits; marcar "usar na vitrine" e "usar em orçamentos".
- Pasta de mídia dentro da pasta de dados do usuário (entra no backup). Compressão automática.

Tudo com paginação (sem rolagem) e dados de demonstração.

Teste de 2 minutos: criar o kit "Mesa Posta Rústica" com 6 itens, ver a economia e a disponibilidade; criar um álbum com 5 fotos.
````


---

### PROMPT 7 — Estoque

````text
PROMPT 7 — ESTOQUE (controle do que existe, onde está e quando volta)

Tela com ABAS (sem rolagem, tabelas paginadas).

1) VISÃO GERAL
Cartões por categoria: total, disponível hoje, reservado para os próximos dias, NA RUA, em higienização, em manutenção, perdido. Valor do patrimônio (a custo e a valor de reposição), alertas (estoque abaixo do mínimo, peças atrasadas, higienização acumulada).

2) DISPONIBILIDADE POR DATA
Calendário mensal (mapa de calor) por produto ou categoria com a quantidade LIVRE em cada dia; clicar no dia mostra quem está usando (contrato, opção, higienização) e quantas peças. Busca "livre de DD/MM a DD/MM" para uma lista de itens e quantidades. Usa o motor de disponibilidade do Prompt 9 (se ele ainda não existir, crie aqui a função base e o Prompt 9 a completa).

3) NA RUA
Todas as peças que estão fora, por contrato: cliente, itens, data prevista de devolução, atraso em dias, telefone, botão "mensagem pronta" e "ligar". Ordenado por urgência.

4) MOVIMENTAÇÕES
Histórico de entradas (compra, devolução, ajuste), saídas (retirada, venda PDV, baixa), perdas, transferências entre locais, higienização e manutenção. Filtros por produto, período, tipo, usuário. Cada movimentação mostra o documento de origem.

5) INVENTÁRIO (contagem)
Sessão de contagem por categoria ou local, com leitura de código de barras/QR (leitor USB funciona como teclado) ou digitação; mostra esperado × contado, diferenças e pede motivo e aprovação para ajustar. Agendar contagem cíclica ("contar cadeiras todo mês"). Relatório de divergências.

6) MANUTENÇÃO E HIGIENIZAÇÃO
Fila de peças para lavar, polir, consertar ou descartar: responsável, prazo, custo (entra no retorno da peça), fotos, status, e liberação para o estoque ao concluir. Ordens de serviço com histórico por peça. Têxteis mostram quantas lavagens já fizeram.

7) REPOSIÇÃO
Lista "A comprar": itens abaixo do mínimo, itens perdidos e DEMANDA PERDIDA (o que foi pedido e não havia disponível, registrado automaticamente), com quantidade sugerida, fornecedor e custo. Registrar a compra dá entrada no estoque e cria a conta a pagar (Financeiro).

8) ETIQUETAS E LOCAIS
Gerar e imprimir etiquetas com QR/código de barras (A4 e térmica) por produto ou por peça. Locais de estoque (depósito, corredor, prateleira) e transferências. Itens de terceiros (subaluguel simples): fornecedor, custo, período; entram na disponibilidade como estoque temporário.

9) REGRAS
Estoque nunca fica negativo; ajustes exigem motivo e permissão; tudo auditado e consistente com as reservas dos contratos.

Teste de 2 minutos: ver a disponibilidade de "Cadeira Tiffany" no mês, fazer uma contagem de inventário com diferença, mandar 5 peças para higienização e vê-las voltar ao estoque.
````

---

### FASE 3 — ATENDIMENTO (o coração do negócio)

### PROMPT 8 — Clientes


````text
PROMPT 8 — CLIENTES

1) CLIENTES
- Cadastro em abas: Dados (pessoa física/jurídica, nome, CPF/CNPJ com validação, RG opcional, data de nascimento, telefone/WhatsApp, e-mail, Instagram), Endereços (vários: residência, local do evento; busca de CEP automática quando houver internet, preenchimento manual sem internet; ponto de referência; link do mapa), Documentos (fotos de documento, comprovante, contrato assinado), Observações e preferências (estilo, cores, restrições), Financeiro (limite, histórico, inadimplência), Histórico (todas as locações, orçamentos, compras PDV, conversas, eventos).
- Etiquetas (VIP, bom pagador, atenção, cerimonialista, buffet parceiro, decoradora). Origem do cliente (Instagram, indicação, Google, WhatsApp, evento, outro).
- Cliente rápido: cadastro mínimo (nome + WhatsApp) em 5 segundos, usável dentro de orçamento, locação e PDV.
- Duplicidade: avisar ao tentar cadastrar CPF/telefone já existente e oferecer "mesclar".
- Aniversariantes do mês, clientes sem locar há X meses (para reativar), ranking dos melhores clientes.
- LGPD: registro de consentimento, exportar os dados do cliente e anonimizar a pedido.

- Documentos exigidos para locar (conforme Administração): checklist por cliente (RG/CPF, comprovante de residência) com status e validade.
- Pessoas autorizadas a retirar/receber: nome, documento, telefone e foto.
- Cliente de risco: marcador interno com motivo (atraso, dano não pago) que aparece de forma discreta ao criar orçamento ou locação; detalhes só com permissão. Pendências e cobranças em aberto aparecem no cabeçalho da ficha.
- Locais de evento mais usados pelo cliente.
- O funil de atendimento (contatos que ainda não são clientes) fica em WhatsApp > Funil (Prompt 14); ao fechar negócio, o contato vira cliente com 1 clique.

Teste de 2 minutos: cadastrar um cliente rápido, completar a ficha, cadastrar uma pessoa autorizada e tentar cadastrar o mesmo CPF de novo.
````


---

### PROMPT 9 — Locação (Contrato): o núcleo

````text
PROMPT 9 — LOCAÇÃO (CONTRATO): NÚCLEO

Este é o módulo mais importante do ZiNC. Pense como Goodshuffle Pro + Booqable + Point of Rental + EZRentOut, adaptado a uma locadora de festas brasileira com VALOR ÚNICO por locação (veja o MODELO DE NEGÓCIO no Prompt 0). Zero margem para erro de estoque e de dinheiro.

1) MOTOR DE DISPONIBILIDADE (a regra que protege a empresa)
- Bloqueio de um item = do início (retirada/entrega − folga de preparo) até o fim (devolução prevista + folga de higienização), em data e hora.
- Disponível(item, período) = estoque total − bloqueios FIRMES (contratos confirmados em qualquer fase até a devolução efetiva) − bloqueios PROVISÓRIOS (orçamentos com opção válida) − em manutenção/higienização/perdido. Quando a peça ainda não voltou depois da data prevista, ela continua bloqueada (e o sistema mostra atraso).
- Funciona para itens por quantidade, por peça (com número/etiqueta) e para kits (menor disponibilidade entre os componentes, mostrando qual item limita).
- Conflito NUNCA bloqueia sem explicar: mostrar o que conflita (qual contrato, quais datas, quantas unidades) e oferecer: trocar por similar, reduzir quantidade, mudar datas, usar item de terceiros, ou entrar na lista de espera (Prompt 11).
- Função única reutilizada por Locação, Orçamentos, WhatsApp, Agenda, PDV, Estoque e Vitrine. Escreva testes automatizados: sobreposição de períodos, quantidades parciais, folgas em horas, opção expirada, kit, cancelamento, devolução antecipada, devolução atrasada.

2) TELA "LOCAÇÃO (CONTRATO)" — abas: Nova locação · Em andamento · Na rua · Aditivos · Histórico. O selo do menu mostra pendências: contrato sem assinatura, sinal em aberto, devolução atrasada.

3) NOVA LOCAÇÃO (assistente por etapas, sem rolagem)
Durante TODO o assistente, mantenha fixo ao lado o quadro "Resumo da locação" (cliente, datas, itens, VALOR DA LOCAÇÃO, desconto, frete, total, sinal e saldo), atualizado em tempo real.
 (1) Cliente (buscar ou cadastro rápido), contato principal e pessoas autorizadas a retirar/receber.
 (2) Evento e datas: tipo de evento, data/hora do evento, nº de convidados, local (escolher "local de evento" cadastrado ou digitar), e as TRÊS datas: RETIRADA/ENTREGA (hoje ou outra), EVENTO e DEVOLUÇÃO PREVISTA. A devolução vem SUGERIDA pela regra (Prompt 4) e eu posso mudar. Informe também a JANELA DE HORÁRIO da entrega e da retirada, o endereço com botão "abrir no mapa" (link do Google Maps) e o motorista/equipe responsável (opcional). Mostre "o estoque ficará bloqueado por N dias (de ... até ...)" e se isso atrapalha outro cliente.
 (3) Itens: busca por nome/código, categorias, KITS e serviços; foto, valor único e DISPONIBILIDADE em tempo real para o período completo; quantidades; observações por item; "sugerir similar" se faltar.
 (4) Valores: subtotal (soma dos valores únicos), desconto (% ou R$, com limite da permissão), frete por região/bairro/km, montagem/desmontagem, taxa de urgência/horário especial, caução, TOTAL DA LOCAÇÃO em destaque, sinal sugerido (%), saldo e vencimento, lucro estimado (só para quem tem permissão).
 (5) Pagamento (painel "Receber pagamento"): escolho o que está sendo pago agora (sinal, valor total, saldo ou caução) e a forma: Dinheiro (com cálculo de troco); Pix (QR Code e "copia e cola" com o valor e botão "Confirmar recebimento"); Cartão de débito; Cartão de crédito (nº de parcelas e taxa aplicada, mostrando quanto a empresa recebe líquido); Transferência; Crédito do cliente; e PAGAMENTO DIVIDIDO (várias formas na mesma cobrança). Opção "pagar depois": registra o saldo a receber com vencimento. Cada recebimento gera RECIBO em PDF (imprimir ou enviar por WhatsApp) e lança no Financeiro e no caixa aberto. O mesmo painel fica disponível dentro de qualquer contrato (aba "Em andamento") para receber o saldo ou a caução depois.
 (6) Revisão e contrato: resumo final com valores, forma de pagamento e saldo; gerar o contrato (Prompt 10), que já traz valor único, sinal, saldo, vencimentos e formas de pagamento; assinar na tela, imprimir e enviar por WhatsApp.

4) STATUS DA LOCAÇÃO
Rascunho → Aguardando sinal → Confirmada → Em separação → Pronta → Retirada/Entregue (NA RUA) → Em evento (opcional) → Aguardando devolução → Devolvida (em conferência) → Finalizada. Também: Cancelada (com regra de retenção) e Remarcada (histórico de datas). Pagamento em campo separado: Pendente · Sinal pago · Parcial · Pago · Atrasado · Reembolsado. Cada mudança grava quem fez, quando e (se útil) foto/observação.

5) SAÍDA (retirada no balcão ou entrega)
Conferência de saída item a item (leitura de código ou toque), fotos opcionais, estado de conservação, assinatura de quem recebe (cliente ou autorizado), termo de entrega e romaneio impressos. A saída só é liberada com contrato assinado e sinal conforme a regra (liberação excepcional exige permissão e fica registrada).

6) DEVOLUÇÃO
Conferência item a item: devolvido OK, faltando, quebrado, sujo/danificado, perdido. Devolução PARCIAL permitida (o restante continua na rua). Danos, tolerância de quebra e taxas seguem o Prompt 11 (aqui entregue a versão básica: cobrança pelo valor de reposição com justificativa). Item perdido dá baixa; danificado vai para manutenção; devolvido vai para higienização pelo tempo configurado e só depois fica disponível. Termo de devolução em PDF com assinatura. A locação só fecha com tudo conferido e o financeiro quitado (ou pendência registrada).

7) ATRASO
Calcule conforme a regra de atraso (Prompt 4): carência, valor fixo ou %, teto e "não devolvida" (cobrar reposição). Alertas no sino, no selo do menu, em "Na rua" e na Agenda. Mensagens prontas de cobrança (Prompt 14).

8) CONSULTA RÁPIDA DE DISPONIBILIDADE (botão de raio na barra superior e atalho F2, em QUALQUER tela)
Janela rápida: escolho retirada e devolução (ou evento + dias), digito itens/categorias/kit e quantidades e o sistema responde NA HORA "Disponível / Parcial / Indisponível" por item, com similares e texto pronto para copiar para o WhatsApp. Botão "Criar orçamento com isso" e "Segurar por X horas" (opção, Prompt 11).

9) OUTROS
Duplicar locação ("repetir evento"), editar com histórico, locação rápida de balcão (retira agora, devolve amanhã), locação recorrente (cliente que aluga toda semana: gera os contratos de cada data), impressão de romaneio, ordem de montagem, alertas (sinal não pago, evento amanhã sem separação, conflito criado por edição), auditoria completa.

Teste de 2 minutos: criar uma locação de 100 cadeiras + 12 mesas com retirada HOJE, evento no sábado e devolução na segunda; tentar criar outra que conflita (o sistema deve explicar e sugerir similar); fazer a saída, devolver com 1 item quebrado e ver a cobrança.
````

---


### PROMPT 10 — Contrato completo e assinatura

````text
PROMPT 10 — CONTRATO DE LOCAÇÃO COMPLETO

1) MODELOS (Administração > Modelos de documentos)
Quatro modelos prontos e editáveis, em português claro (sem juridiquês exagerado), com cláusulas NUMERADAS e variáveis automáticas ({{cliente.nome}}, {{itens}}, {{valor_total}}, {{data_retirada}}, {{data_devolucao}}...): (a) Retirada pelo cliente; (b) Entrega e montagem; (c) Kit/tema; (d) Locação rápida de balcão. Editor com versões, pré-visualização e cláusulas reutilizáveis que posso ligar/desligar. Mostre aviso fixo: "Modelo de partida. Revise com um advogado antes de usar."

2) CONTEÚDO OBRIGATÓRIO DO CONTRATO (gere o texto completo)
1 Qualificação das partes (empresa e locatário PF/PJ, representante, contato e autorizados a retirar) · 2 Objeto: tabela de itens com quantidade, estado de conservação na saída e valor de reposição · 3 Valor único, sinal, saldo, vencimentos, caução e formas de pagamento · 4 Prazo: retirada/entrega, evento, DEVOLUÇÃO (data e hora), local de uso, local de retirada/devolução · 5 Obrigações da locadora · 6 Obrigações do locatário: guarda e conservação, uso exclusivo no evento e endereço informado, proibição de sublocar/emprestar, não pregar/furar/colar/pintar, cuidado com fogo, velas e líquidos, supervisão de crianças, limpeza básica antes da devolução · 7 Quebra, perda, dano e furto: reposição pelo valor da tabela, tolerância de quebra e tabela de danos · 8 Devolução e ATRASO (regra sem diária: valor fixo ou %, carência, teto, peça considerada não devolvida) · 9 Higienização e taxa de limpeza · 10 Cancelamento e remarcação (faixas, retenção do sinal) · 11 Caução/garantia e retenção · 12 Chuva, força maior e impedimentos do local · 13 Montagem e desmontagem (acesso, responsabilidade do local, horários) · 14 Aditivos · 15 Proteção de dados (LGPD) · 16 Disposições gerais e foro · Assinaturas (locadora, locatário e, opcionalmente, 2 testemunhas).
ANEXOS automáticos: A Romaneio de saída (com fotos, se houver) · B Tabela de danos e valores de reposição · C Termo de devolução · D Política de cancelamento.

3) NUMERAÇÃO E ESTADOS
Número CTR-AAAA-NNNN, versão e estado: Rascunho → Aguardando assinatura → Assinado → Aditado → Encerrado (ou Cancelado).

4) ASSINATURA
Três caminhos: (1) assinar NA TELA (desenho com mouse/dedo) pelo cliente e pela empresa; (2) imprimir, assinar em papel e ANEXAR foto/PDF; (3) exportar o PDF para assinatura externa (ex.: gov.br) e anexar o assinado.
Registrar data/hora, usuário, hash SHA-256 do PDF e "código de verificação" impresso no rodapé. Deixe claro na tela que é assinatura eletrônica simples.

5) TRAVA
Depois de "Assinado", valores, itens e datas NÃO podem ser editados: mudanças só por ADITIVO (Prompt 11). O PDF final é guardado imutável com seu hash; se o arquivo for alterado fora do sistema, mostrar alerta de integridade.

6) PDF PROFISSIONAL
Logotipo, cabeçalho e rodapé, "Página X de Y", espaço de rubrica em cada página, tabelas legíveis, visual do ZiNC. Impressão A4, salvar PDF, enviar por WhatsApp (texto + PDF salvo, Prompt 14) e por e-mail (abre o programa de e-mail).

7) TESTES
Gerar contrato com muitos itens (várias páginas), assinar, tentar editar (deve bloquear), alterar o PDF fora do sistema (deve alertar), conferir que valores do contrato = valores da locação.

Teste de 2 minutos: gerar o contrato da locação do Prompt 9, assinar na tela, tentar mudar um valor (bloqueado) e imprimir.
````

---

### PROMPT 11 — Locação avançada

````text
PROMPT 11 — LOCAÇÃO AVANÇADA

Tudo aqui se integra ao módulo Locação (Contrato) e ao contrato assinado.

1) ADITIVOS (aba "Aditivos")
Tipos: acrescentar/retirar/trocar itens, ajuste de quantidades, mudar datas e PRORROGAR devolução, mudar local, ajustar valor. Cada aditivo: checa disponibilidade, calcula a diferença (itens novos pelo valor de locação; prorrogação pela taxa configurada), gera o TERMO ADITIVO em PDF com assinatura, atualiza o financeiro e o bloqueio de estoque, e mantém o histórico do contrato (versão 1, 2, 3...).

2) FECHAMENTO DE QUANTIDADES
Data limite (X dias antes do evento) para o cliente confirmar itens e quantidades. O sistema avisa (tarefa e mensagem pronta) e, passada a data, reduções não geram abatimento (regra configurável) e aumentos dependem de disponibilidade.

3) OPÇÃO COM PRAZO E LISTA DE ESPERA
OPÇÃO: segura os itens por X horas (contagem regressiva, libera sozinha, renovável com permissão). LISTA DE ESPERA: se a data estiver indisponível, o cliente entra na fila por data/itens; quando algo for liberado (cancelamento, devolução, reposição), o sistema avisa na hora com mensagem pronta de WhatsApp para o primeiro da fila.

4) CANCELAMENTO ESCALONADO E REMARCAÇÃO
Calcula a retenção pela faixa de antecedência, aplica remarcações grátis, gera reembolso/crédito no Financeiro e o termo de cancelamento. Cancelar contrato assinado exige permissão e motivo.

5) SAÍDA × DEVOLUÇÃO COM FOTOS E ESTADO
Fotos por item ou grupo (obrigatórias só nas categorias que eu marcar), estado de conservação A/B/C (editável). Na devolução mostrar saída e devolução LADO A LADO.

6) TABELA DE DANOS (Administração)
Tipos de dano por categoria (mancha de vinho, cera de vela, queimado, rasgo, quebrado, trincado, amassado, faltando peça, sujeira pesada...) com cobrança em valor fixo, % do valor de reposição ou reposição total, e se a peça ainda é aproveitável. Na conferência escolho o dano e a cobrança é gerada automaticamente, com ajuste justificado (permissão) e foto obrigatória acima de um valor configurável. Mostrar a tabela como anexo do contrato. Gerar também o RELATÓRIO DE AVARIAS em PDF por contrato (com fotos, danos e valores), para entregar ao cliente e arquivar.

7) TOLERÂNCIA DE QUEBRA E RETORNÁVEIS
Conferência por caixa/cesto para copos, taças e talheres com "quebra normal" aceita (% por categoria); só o que passar da tolerância é cobrado. Itens retornáveis (engradados, racks, caixas) controlados e cobrados se não voltarem.

8) TÊXTEIS
Contador de lavagens e vida útil por peça/lote; aviso de aposentadoria; taxa de limpeza para devolução suja sem dano.

9) RETIRADA POR TERCEIRO
Cadastro de autorizados (nome, documento, telefone), foto do documento/pessoa na saída e código de retirada enviado por WhatsApp ao cliente (opcional).

10) LOCAIS DE EVENTO
Cadastro de salões, buffets, chácaras, igrejas e residências: endereço, contato, regras (horários permitidos de montagem/desmontagem, acesso de caminhão, escada/elevador, estacionamento, energia, restrições), fotos e observações; histórico dos eventos feitos lá e aviso das regras ao escolher o local. TEMPO DE MONTAGEM por item/kit (minutos) para sugerir a janela de entrega e o nº de montadores.

11) MESMO DIA
Folga de higienização em HORAS: a peça devolvida de manhã pode sair à tarde para outro contrato, se houver tempo.

12) "NA RUA" (aba)
Lista de tudo que está fora, com contagem regressiva, atraso, ações (ligar, mensagem pronta, aditivo, registrar devolução).

13) TESTES
Aditivo com prorrogação, atraso com e sem carência, cancelamento em cada faixa, tolerância de quebra, dano com ajuste, lista de espera liberando, opção expirando.

Teste de 2 minutos: prorrogar a devolução com aditivo, devolver com 1 taça quebrada dentro da tolerância e 1 toalha manchada (dano) e ver só a toalha ser cobrada.
````

---

### PROMPT 12 — Orçamentos

````text
PROMPT 12 — ORÇAMENTOS

1) CRIAR (mesmo assistente e mesmo motor da Locação, mais rápido e visual)
Cliente (ou contato do funil do WhatsApp), evento, as TRÊS datas (retirada, evento, devolução sugerida e editável), itens, kits, serviços, frete, desconto, validade e observações. Disponibilidade em tempo real para o período completo. Opção de segurar os itens por X horas (OPÇÃO, Prompt 11): a reserva provisória libera sozinha ao expirar. Versões (V1, V2...) com comparação. Quando existirem, use a Calculadora de evento (Prompt 24) e o Layout do salão (Prompt 25).

2) PDF DE NÍVEL PROFISSIONAL
Capa com logotipo e foto do tema; itens com FOTO, descrição e valor; resumo de valores (valor único); datas de retirada, evento e devolução; condições de pagamento; validade; política de cancelamento; QR Code Pix do sinal; chamada "Para aprovar, responda este WhatsApp". Opção de mostrar ou esconder valor por item. Proposta em até 3 opções (Básico, Completo, Premium) para o cliente escolher.

3) FLUXO
Rascunho → Enviado → Aprovado → Convertido em locação (1 clique: herda tudo, checa a disponibilidade de novo e abre o contrato) · Recusado (com motivo) · Expirado.
Enviar: botão "WhatsApp" (mensagem pronta e PDF salvo/copiado, ver Prompt 14), imprimir, copiar texto, e-mail (abre o programa). Lembretes automáticos de acompanhamento (2 dias sem resposta, 1 dia antes de expirar) entram na fila de "WhatsApp > Hoje".

4) INDICADORES
Taxa de conversão, valor em aberto, orçamentos expirando, motivos de perda, tempo médio até fechar, ranking por atendente. Funções: duplicar, modelos por tipo de evento, desconto limitado por permissão.

Teste de 2 minutos: criar um orçamento com opção por 24 h, gerar o PDF, aprovar e converter em locação.
````

---

### PROMPT 13 — PDV · Vendas


````text
PROMPT 13 — PDV · VENDAS (frente de caixa)

Tela cheia, rápida e pensada para o balcão, com teclado e leitor de código de barras. Para venda de itens avulsos (descartáveis, velas, balões, bolos fake, flores, itens de festa), de itens de locação como "venda" e para cobrar serviços e saldos.

1) TELA DO PDV (sem rolagem)
Esquerda: busca por nome/código/leitor, categorias rápidas em botões grandes com foto, grade de produtos. Direita: carrinho com quantidade (+/−), desconto por item e geral (com limite por permissão), cliente (opcional ou obrigatório conforme regra), vendedor, observação, total grande.
Atalhos: F2 buscar produto · F3 cliente · F4 finalizar · F6 desconto · F8 cancelar item · F9 suspender/retomar venda · Esc voltar. Mostrar a legenda dos atalhos na parte de baixo.

2) PAGAMENTO
Dinheiro (com troco), Pix (gera QR Code Pix estático com valor, usando a chave Pix da empresa — padrão BR Code com CRC válido —, e botão "Confirmar recebimento"), débito, crédito (parcelas com taxa configurável), transferência, vale/crédito de cliente, **pagamento dividido** (várias formas na mesma venda) e fiado/crediário (gera conta a receber).

3) CAIXA
Abertura (valor inicial, operador), sangria, suprimento, fechamento com conferência por forma de pagamento (esperado × contado, diferença), relatório do fechamento em PDF. Um caixa por operador. Vendas só com caixa aberto.

4) PÓS-VENDA
Cupom NÃO FISCAL em impressora térmica 80mm e em PDF, reimpressão, estorno/devolução com motivo (volta ao estoque e ao caixa), troca, vendas suspensas, histórico por dia/operador/cliente. Baixa automática de estoque dos itens de venda. Comissão do vendedor. Venda vinculada ao cliente aparece no histórico dele.
Receber saldo de locação no PDV (buscar locação e quitar).

5) AVISO
Emissão de nota fiscal (NFC-e) NÃO faz parte desta versão. Deixe um campo "nº da nota externa" opcional e o código organizado para integrar no futuro.

Entregue com "Teste de 2 minutos": abrir caixa, vender 3 itens com Pix, vender dividido em dinheiro e cartão, estornar uma venda, fechar o caixa.
````


---

### PROMPT 14 — WhatsApp (Central de WhatsApp)

````text
PROMPT 14 — CENTRAL DE WHATSAPP

Regra de ouro: NÃO use bibliotecas não oficiais que "controlam" o WhatsApp Web (risco de banimento do número da empresa e violação dos termos). Use os links oficiais (wa.me) com mensagem pronta e organize todo o trabalho dentro do sistema. A arquitetura deve ter uma interface "ProvedorWhatsApp" (hoje: "Link wa.me"; no futuro: "API oficial", Prompt 31) para trocar sem refazer telas.

A tela WhatsApp tem ABAS. O selo do menu mostra as pendências de hoje.

1) HOJE (fila inteligente)
Lista do que precisa ser enviado/respondido hoje, gerada pelos dados: confirmação de reserva, pedido de sinal, lembrete de saldo, aviso de entrega/retirada "amanhã entre X e Y", lembrete de devolução, cobrança de atraso, agradecimento e pesquisa de satisfação após a devolução, aniversário, follow-up de orçamento, aviso de lista de espera. Cada linha: cliente, motivo, prévia da mensagem, botões "Enviar no WhatsApp" (abre a conversa já preenchida), "Marcar como enviada", "Adiar", "Já respondeu". Status: pendente · enviada · respondeu · sem resposta (lembrete se passar X horas).

2) FUNIL DE ATENDIMENTO (quadro Kanban)
Colunas: Novo contato · Em atendimento · Orçamento enviado · Negociação · Fechado (ganho) · Perdido (com motivo: preço, data indisponível, desistiu, concorrente, sem resposta). Cartão: contato/cliente, tipo de evento, data pretendida, nº de convidados, valor estimado, origem (Instagram, indicação, Google, WhatsApp, evento), responsável, próxima ação com data. Arrastar entre colunas; "Orçamento enviado" abre o assistente de orçamento já preenchido; "Fechado" converte em locação. Linha do tempo de interações e tarefas com lembretes. Botão de Consulta rápida (F2) sempre visível.

3) CONVERSAS (histórico por cliente)
Caderno de conversas por cliente: resumo, anotações, pedidos, prints e arquivos anexados, próximos passos. (A conversa em si continua no aplicativo do WhatsApp; aqui fica o registro organizado.)

4) MODELOS E RESPOSTAS RÁPIDAS
Modelos por categoria (orçamento, confirmação, sinal, saldo, entrega, retirada, devolução, atraso, cobrança em 3 tons: lembrete, aviso, último aviso, pós-evento, aniversário, reativação) com variáveis ({{cliente}}, {{data_evento}}, {{data_devolucao}}, {{itens}}, {{valor}}, {{pix_copia_e_cola}}, {{link_vitrine}}...), pré-visualização, formatação do WhatsApp (negrito, itálico, listas) e contador de caracteres. Botão "Exportar respostas rápidas": gera a lista formatada para eu COPIAR e colar nas "Respostas rápidas" do aplicativo WhatsApp Business.

5) ENVIAR ARQUIVOS COM FACILIDADE
Gerar localmente: (a) CARTÃO-RESUMO em imagem (PNG com a identidade do ZiNC) do orçamento, da confirmação, do roteiro de entrega e da lista de disponibilidade; (b) PDF do orçamento/contrato. Botões: "Copiar imagem", "Copiar arquivo" (quando o sistema operacional permitir, para colar com Ctrl+V direto na conversa) e "Abrir pasta com o arquivo selecionado" (para arrastar). Pasta "Envios" organizada por cliente.

6) AUTOMAÇÕES COM REGRAS (sem enviar sozinho: elas CRIAM as mensagens na fila "Hoje")
Gatilhos editáveis: orçamento enviado há 2 dias sem resposta; opção prestes a expirar; locação confirmada; sinal pendente; véspera da entrega; dia da devolução; devolução atrasada (D+1, D+3, D+7); pagamento a vencer/vencido; devolução concluída (agradecimento + pesquisa de satisfação); aniversário; cliente sem locar há 90 dias.
Proteções: horário permitido (não mensagem de madrugada), limite diário, "não perturbe" por cliente, respeito ao consentimento (LGPD, com opção "não quero receber" registrada), registro de tudo.

7) GRUPO DA EQUIPE
Botões "Copiar roteiro do dia" e "Copiar entregas de amanhã" em texto formatado para colar no grupo da equipe.

8) GUIA DO WHATSAPP BUSINESS (aba "Configuração")
Checklist com textos prontos para copiar: nome e descrição da empresa, horário de atendimento, mensagem de saudação, mensagem de ausência, etiquetas sugeridas (iguais às etapas do funil), catálogo (planilha dos produtos para cadastrar lá, com nome, descrição e preço). Campo do número da empresa e assinatura padrão.

9) INDICADORES
Mensagens por dia, taxa de resposta, tempo até a primeira resposta (registrado manualmente), conversão por origem, motivos de perda.

10) ARQUIVOS E AVISOS
Tela "O que posso e o que não posso" em português simples: o que esta versão faz (organiza, prepara e abre a conversa pronta) e o que só a API oficial faz (envio automático e caixa de entrada no sistema).

Teste de 2 minutos: abrir "Hoje", enviar um lembrete de entrega (abre o WhatsApp com o texto), mover um contato do funil até "Fechado" gerando a locação, copiar o cartão-resumo de um orçamento.
````

---

### FASE 4 — OPERAÇÃO E ROTINA

### PROMPT 15 — Agenda


````text
PROMPT 15 — AGENDA

Calendário bonito e rápido, sem rolagem, com visões Mês, Semana, Dia, Lista e Linha do tempo por equipe.
- Mostra: eventos/locações (cor por status), entregas, coletas, retiradas, devoluções, montagens, manutenção/higienização, compromissos internos e bloqueios (feriado, estoque parado, viagem). Cores: roxo locação, verde confirmado, azul orçamento, laranja entrega/coleta, vermelho atrasado, cinza bloqueio.
- Cada locação aparece com TRÊS marcações: retirada/entrega, evento e devolução prevista, e uma faixa mostrando o período em que o estoque fica bloqueado. Devoluções atrasadas ficam em vermelho.
- Clique no evento abre um painel lateral com resumo (cliente, local, itens principais, valores, status, responsável) e ações (abrir locação, mudar status, ligar/WhatsApp, abrir mapa).
- Arrastar e soltar para remarcar, SEMPRE checando disponibilidade (usa o motor do Prompt 9) e pedindo confirmação.
- Indicador de "carga do dia" (quantos eventos, entregas, itens saindo) e alerta de dias muito cheios acima de um limite configurável (capacidade da equipe/veículo).
- Filtros: por tipo, status, responsável/motorista, categoria de item. Busca.
- Feriados nacionais do Brasil (calendário embutido) e datas comemorativas.
- Criar compromisso direto no calendário (clicar no dia). Exportar para arquivo de calendário (.ics) e imprimir a agenda do dia/semana para a equipe.
- Visão "Quem faz o quê hoje" por pessoa.

Entregue com "Teste de 2 minutos".
````


---

### PROMPT 16 — Etapas do dia (roteiro + quadro de operação)


````text
PROMPT 16 — ETAPAS DO DIA (ROTEIRO + QUADRO DE OPERAÇÃO)

A tela tem duas ABAS: "Roteiro do dia" e "Quadro de operação". O selo do menu mostra as etapas pendentes de hoje.

OPERAÇÃO (quadro do que fazer com os pedidos)
- Quadro com colunas: A separar · Separando · Conferido · Carregado · Em rota · Entregue/montado · A coletar · Coletado · A conferir · Higienização · Finalizado. Cada cartão = uma locação (ou entrega/coleta) com cliente, horário, local, nº de itens, responsável e alerta de atraso.
- Lista de separação por locação (picking): itens agrupados por local do depósito, com quantidades, foto e check. Leitura por código de barras/QR confirma peça a peça; "faltou item" abre troca por similar ou aviso ao atendimento.
- Conferência em dupla (separador e conferente) opcional, com diferença destacada.
- Carregamento com checklist por veículo; fotos da carga e da montagem (entram no histórico da locação).
- Entrega: assinatura do cliente na tela, foto do local montado, horário real, observações. Coleta: conferência na hora (rápida) e pendências.
- Higienização/manutenção: usa a mesma fila do módulo Estoque (Prompt 7); aqui aparece como etapa do roteiro e como coluna do quadro.
- Atribuir responsável (equipe) e motorista; desempenho por pessoa.
- Compras e reposição: atalho para Estoque > Reposição (Prompt 7).

ETAPAS DO DIA (roteiro guiado do dia, para a equipe não esquecer nada)
- Tela com a linha do tempo do dia e % de progresso. Etapas padrão (editáveis, com horário e responsável): 1 Abertura e conferência da agenda do dia · 2 Separação dos pedidos · 3 Conferência · 4 Carregamento · 5 Entregas e montagens · 6 Coletas e desmontagens · 7 Recebimento e conferência de devoluções · 8 Higienização e organização do depósito · 9 Atendimento e retorno de orçamentos · 10 Fechamento de caixa e financeiro do dia · 11 Preparação do dia seguinte.
- Cada etapa mostra as tarefas reais geradas pelos dados (ex.: "Separar 4 locações: 1.240 itens"), com botão "iniciar", "concluir" e "pular com justificativa". Etapas atrasadas ficam vermelhas e geram alerta.
- Resumo ao final do dia (o que foi feito, pendências que passam para amanhã) em PDF/WhatsApp para o dono.
- Modo "Tela da equipe" (tela grande no depósito, fonte grande, modo leitura).

Entregue com "Teste de 2 minutos": levar uma locação desde "A separar" até "Finalizado".
````


---

### PROMPT 17 — Painel com dados reais, alertas e busca global

````text
PROMPT 17 — PAINEL COM DADOS REAIS, ALERTAS E BUSCA

1) PAINEL > VISÃO GERAL (a tela descrita no Prompt 2) com dados REAIS
Cartões: Locações ativas (e variação % contra o mês anterior), Orçamentos em aberto, Vendas do mês (locações + PDV; definir claramente), Clientes cadastrados. Atalhos funcionais. Gráficos "Locações por Mês" e "Produtos Mais Procurados" (por nº de locações, com miniatura) e "Próximos Eventos" (com etiqueta de status; "Ver todos" abre a Agenda). "Financeiro do Mês" (receitas, despesas, saldo, variação, mini gráfico), "Status da Operação" (verde se tudo certo; amarelo/vermelho listando o problema: erros pendentes, backup atrasado, devoluções atrasadas) e "Atualização do Sistema" (ligado no Prompt 21). Atualiza ao salvar qualquer coisa, sem recarregar. Estado vazio elegante ("Comece cadastrando seu primeiro produto").

2) PAINEL > HOJE (visão operacional)
"O que exige minha atenção agora": retiradas, entregas e devoluções de hoje e amanhã, devoluções atrasadas, contratos sem assinatura, sinais e saldos a receber, orçamentos e opções expirando, estoque baixo, peças em higienização, conflitos de estoque, mensagens do WhatsApp de hoje, etapas do dia atrasadas. Cada linha com botão de ação direta. Indicadores em tempo real: peças na rua, ocupação do estoque hoje, valor a receber hoje. Mini-agenda do dia.

3) SELOS DO MENU
Ligue os selos aos dados reais: Locação (pendências), Etapas do dia (pendentes hoje), WhatsApp (mensagens de hoje).

4) SINO DE ALERTAS
Central com contador, filtros, "marcar como lida" e ação direta. Tipos: devolução atrasada, pagamento vencido, contrato sem assinatura, evento amanhã sem separação, orçamento/opção expirando, lista de espera liberada, estoque mínimo, backup atrasado, nova versão, erro do sistema. Respeita Configurações.

5) BUSCA GLOBAL (Ctrl+K)
Caixa única que encontra clientes, contratos, orçamentos, produtos, kits e peças pelo nome, número, telefone ou CPF/CNPJ, com resultados agrupados e atalho de teclado para abrir. Respeita permissões.

Teste de 2 minutos: criar uma locação e ver os números, o gráfico, o selo do menu e o sino mudarem; buscar um cliente pelo telefone com Ctrl+K.
````

---

### FASE 5 — DINHEIRO E VITRINE

### PROMPT 18 — Financeiro


````text
PROMPT 18 — FINANCEIRO

Submenu: Resumo · Contas a receber · Contas a pagar · Fluxo de caixa · Caixas.
- Resumo: receitas, despesas, saldo, lucro do mês e variação % contra o mês anterior (como no cartão da Visão Geral), gráfico de área e previsão dos próximos 30 dias.
- Contas a receber: geradas automaticamente por locações (sinal, saldo, taxas de atraso e de prorrogação, aditivos, danos, caução, retenção por cancelamento), vendas fiadas e lançamentos manuais. Parcelas, vencimentos, juros e multa por atraso, baixa parcial/total com forma de pagamento, recibo em PDF, comprovante anexado, **lembrete de cobrança** (mensagem pronta no WhatsApp). Status: a vencer, vence hoje, atrasado, pago, estornado.
- Caução: registrar recebimento, devolução e retenção (com motivo) ligados à locação.
- Fornecedores (aba): cadastro com nome, CNPJ/CPF, contato, o que fornece, prazo e condições de pagamento, e histórico de compras e pagamentos; usado em Contas a pagar e em Estoque > Reposição.
- Contas financeiras: cadastro das contas (caixa da loja, bancos, carteiras digitais) com saldo inicial, usadas nos recebimentos, no fluxo de caixa e na conciliação.
- Contas a pagar: fornecedores, compras de reposição, aluguel, salários, combustível, manutenção, impostos; recorrência (mensal/semanal), vencimentos, alertas, categoria e centro de custo (ex.: Frota, Marketing, Pessoal, Estoque, Administrativo).
- Fluxo de caixa: previsto × realizado por dia/semana/mês, saldo projetado, filtro por conta (caixa, banco, carteira digital).
- Caixas: junção com o PDV (aberturas, sangrias, fechamentos) e conciliação simples (marcar lançamentos conferidos com o extrato).
- Comissões: por vendedor/atendente (% por usuário), relatório por período, marcar como pago.
- DRE simplificado (receita − custos − despesas = resultado) por mês.
- Importar extrato (OFX/CSV) para conferência (se simples; senão deixe registrado como melhoria futura).
- Permissões: só quem pode ver o financeiro acessa; auditoria de toda baixa/estorno.
- Locação de valor único: o saldo pode vencer na retirada, no dia do evento ou em data definida; a cobrança de atraso segue a regra do Prompt 4 (nunca por diária).
- Tudo em centavos, com testes automatizados dos cálculos de juros, multa, parcelas e rateios.

Entregue com "Teste de 2 minutos": receber um sinal, quitar o saldo, lançar uma despesa, ver o fluxo de caixa.
````


---

### PROMPT 19 — Relatórios


````text
PROMPT 19 — RELATÓRIOS

Tela com busca de relatórios por categoria, filtros de período (hoje, semana, mês, ano, personalizado), comparação com período anterior e botões "Exportar PDF", "Exportar Excel (XLSX)" e "Exportar CSV", e "Imprimir". Sem rolagem (tabelas paginadas, gráficos que se ajustam).
Relatórios:
- Locações: por período, por status, por tipo de evento, por cliente e responsável; dias médios de estoque bloqueado por contrato; atrasos de devolução; aditivos; cancelamentos e motivos.
- Faturamento: por mês, por forma de pagamento, locação × PDV × serviços, ticket médio, sazonalidade.
- Estoque: **mais e menos locados**, **taxa de utilização por item/categoria** (tempo fora do estoque dividido pelo período, considerando retirada até devolução), itens parados (sem locar há X dias), disponibilidade futura, valor do patrimônio, demanda perdida.
- **ROI por peça/produto**: custo de compra + manutenção × receita acumulada, prazo de retorno do investimento, sugestão do que comprar mais e do que vender/descartar.
- Avarias e perdas: por item, por cliente, valor cobrado × valor perdido.
- Clientes: melhores clientes, novos × recorrentes, inativos, origem dos clientes.
- Orçamentos: taxa de conversão, motivos de perda, tempo até fechar, por atendente.
- Financeiro: contas a receber/pagar, inadimplência, fluxo de caixa, DRE simplificado, comissões.
- Operação: entregas no prazo, atrasos, produtividade por pessoa, itens separados por dia.
- PDV: vendas por dia/operador/produto, fechamentos de caixa e diferenças.
- Relatório mensal do dono (resumo de 1 página em PDF com os principais números e gráficos), com botão "Gerar e enviar por WhatsApp (texto)".
Cada relatório deve explicar em 1 linha o que está mostrando e destacar o que merece atenção ("3 itens nunca foram alugados em 6 meses").

Entregue com "Teste de 2 minutos".
````


---

### PROMPT 20 — Vitrine Site (Catálogo online para o link do Instagram)

````text
PROMPT 20 — VITRINE SITE (CATÁLOGO ONLINE)

Objetivo: um catálogo online bonito e rápido, que eu publique de graça e coloque o LINK na bio e nos posts/stories do Instagram, para qualquer pessoa ver produtos, kits e fotos e pedir orçamento pelo meu WhatsApp. Como o sistema roda no meu computador, o catálogo é um SITE ESTÁTICO (só arquivos) gerado pelo ZiNC: não precisa de servidor nem de hospedagem paga.

1) MOBILE PRIMEIRO (a maioria virá do Instagram, pelo celular)
Desenhe primeiro para telas de 360 a 430 px, com botões grandes para o dedo, menu simples e barra fixa embaixo "Pedir orçamento no WhatsApp (N itens)". Depois adapte para computador. Teste no navegador interno do Instagram (Android e iPhone): sem pop-ups, sem recursos que o navegador interno bloqueia.

2) PÁGINAS (cada uma com ENDEREÇO PRÓPRIO e curto, para eu colar em posts e stories, ex.: /produto/cadeira-tiffany-branca, /kit/mesa-posta-rustica, /categoria/cadeiras)
- Início: banner, categorias em ícones, "Kits por tema", "Mais pedidos", "Novidades", "Montagens realizadas" (vindas da Galeria de fotos), "Como funciona" em 3 passos (escolha, peça o orçamento, receba a confirmação), contato, endereço, horário e redes sociais.
- Categoria: grade de fotos com busca e filtros por tema, cor e categoria.
- Produto: fotos com deslizar e zoom, descrição, medidas, valor (conforme eu escolher), situação de disponibilidade para a data, botão "Adicionar ao orçamento", "Compartilhar", "Copiar link" e "Combina com" (similares e kits).
- Kit/Tema: itens inclusos e a economia mostrada.
- Galeria: álbuns de montagens com fotos grandes.
- Orçamento (carrinho), Sobre/Contato e Perguntas frequentes (entrega, retirada, devolução, cancelamento, formas de pagamento).
- Página "Links" (estilo Linktree): botões para Catálogo, Kits por tema, Pedir orçamento, WhatsApp e Localização, para eu usar como link da bio.

3) PEDIDO DE ORÇAMENTO PELO WHATSAPP (sem servidor)
Carrinho que guarda os itens no celular do visitante (com tratamento de erro se o navegador bloquear). Campos: nome, WhatsApp, data do evento, data desejada de retirada, nº de convidados, cidade/bairro, observações. O botão abre o WhatsApp da empresa com a lista montada em texto organizado (itens, quantidades, datas, nome) e a linha "Origem: Instagram (vitrine)" quando o link tiver ?origem=instagram. Se o texto ficar longo demais para o link, divida em mensagens ou ofereça "copiar pedido". Mensagem clara: "Isto é um pedido de orçamento, sem pagamento. Responderemos em breve."

4) DISPONIBILIDADE APROXIMADA POR DATA (sem tempo real)
O ZiNC gera, junto com o site, um arquivo de disponibilidade dos próximos 12 meses por produto e por dia, em 4 níveis: livre, poucas unidades, indisponível, consulte. Nunca publique quantidades exatas nem nomes de clientes. Quando o visitante escolhe a data do evento, cada item do carrinho mostra o nível, e os indisponíveis sugerem similares. Mostre "Atualizado em dd/mm às hh:mm" e o aviso "Disponibilidade sujeita à confirmação". Use o motor do Prompt 9 considerando o período completo (retirada até devolução).

5) VALORES
Por produto/kit eu escolho: mostrar o valor da locação, mostrar "a partir de" ou "sob consulta". Com valores públicos, o carrinho mostra uma estimativa, deixando claro que frete, montagem e condições são confirmados no orçamento.

6) PENSADO PARA O INSTAGRAM
- Ao compartilhar qualquer página no WhatsApp ou no Instagram, aparece uma prévia bonita (título, descrição e imagem 1200x630) gerada automaticamente para cada produto, kit e categoria.
- Gerador de LEGENDA para posts com o link do item, e QR Code do catálogo para stories, cartões e impressos.
- Texto pronto sugerido para a bio e checklist "como colocar o link na bio" em português simples.

7) DESEMPENHO E QUALIDADE
Página inicial leve (meta: abrir em até 2 s em 4G), imagens reduzidas em WebP com tamanhos diferentes para celular e computador e carregamento preguiçoso, sem frameworks pesados, sem cookies nem rastreadores, fontes embutidas. SEO básico (título, descrição, dados estruturados de empresa e produto, sitemap, robots, ícone). Acessível (contraste, textos alternativos). Meta de pontuação de celular acima de 90 em ferramentas de auditoria. Nunca expor custos, fornecedores, estoque exato ou dados de clientes.

8) EDITOR DA VITRINE (dentro do ZiNC, em Catálogo > Vitrine Site)
Escolher categorias, produtos e kits que aparecem; destacar, marcar como novidade; ordem; textos da página inicial, sobre, perguntas frequentes, horário, endereço, redes sociais, número do WhatsApp e modelo da mensagem do pedido; banner e logotipo; cores dentro da identidade do ZiNC. "Pré-visualizar no celular" (moldura de telefone) e no computador.

9) PUBLICAR DE GRAÇA (assistente "Publicar", com passo a passo na tela em português simples)
- MODO AUTOMÁTICO (recomendado): o ZiNC envia os arquivos para um repositório SEPARADO só da vitrine no GitHub, e a Cloudflare publica sozinha a cada envio (plano gratuito, sem limite de tráfego para arquivos estáticos; confira os passos atuais da Cloudflare na hora e me guie). A configuração é feita uma única vez, com token de permissão mínima guardado no cofre do sistema (safeStorage).
- MODO MANUAL: o ZiNC gera a pasta/ZIP pronta e abre a página de envio da Cloudflare para eu arrastar.
- ALTERNATIVA: GitHub Pages (grátis só com repositório PÚBLICO e separado do sistema; limites de 1 GB e cerca de 100 GB de tráfego por mês). Avise que o GitHub não permite usar o Pages como loja virtual: a vitrine é só catálogo, com pedido pelo WhatsApp e SEM pagamento no site.
- O endereço gratuito será do tipo nome.pages.dev ou usuario.github.io/vitrine. Domínio próprio (.com.br) é opcional e pago em um registrador.
- Botão "Publicar agora", opção de republicar sozinho quando houver mudança relevante (com internet), "última publicação", "há mudanças não publicadas" e verificação automática de que o link abre depois de publicar, mostrando o link para copiar e o QR Code.

10) TESTES
Gerar o site com 200 produtos e 30 kits; conferir links de cada página; testar o carrinho e a mensagem do WhatsApp; testar a disponibilidade por data; conferir que nenhum dado interno aparece nos arquivos gerados.

Teste de 2 minutos: gerar a vitrine, abrir a pré-visualização no formato de celular, adicionar 3 itens, escolher uma data e ver o botão do WhatsApp abrir com o pedido pronto.
````

---

### FASE 6 — PROTEÇÃO E ENTREGA

### PROMPT 21 — Backup e atualização assistida pelo GitHub


````text
PROMPT 21 — BACKUP, RESTAURAÇÃO E ATUALIZAÇÃO ASSISTIDA

Meu fluxo de trabalho: eu peço correções/melhorias à IA, subo a nova versão para o GitHub, e o ZiNC (instalado no computador) percebe sozinho que existe versão nova, me pergunta se quero fazer backup e atualizar, e instala. Quero isso à prova de erro e sem eu precisar entender nada.

1) CONFIGURAÇÃO DO REPOSITÓRIO
Arquivo src/config/app.config.ts com githubOwner e githubRepo (valores que eu vou informar; deixe campos em Configurações > Atualizações para eu digitar "usuário/repositório" e testar a conexão com botão "Testar"). Considere o repositório PÚBLICO como padrão (mais simples). Se for privado, aceite um token somente-leitura guardado com o cofre seguro do sistema (safeStorage do Electron), nunca em texto puro.

2) DETECÇÃO
- Verificar ao abrir o sistema e a cada 6 horas (configurável: nunca/ao abrir/a cada X horas) e por botão "Verificar agora". Usa a Release mais recente do GitHub (tag no formato vX.Y.Z) e compara com a versão instalada.
- Funciona sem internet (não dá erro, só avisa "sem conexão" discretamente).
- Nova versão disponível: cartão roxo na Visão Geral (como descrito no Prompt 2), ponto no sino e aviso. Mostrar: nova versão, data, tamanho, e "O QUE MUDOU / ERROS CORRIGIDOS" lendo o texto da Release (que virá do RELEASE_NOTES.md).

3) ASSISTENTE DE ATUALIZAÇÃO (por etapas, com barra de progresso)
Botões: "Fazer backup e atualizar agora" · "Depois" · "Lembrar amanhã" · "Pular esta versão".
 Etapa 1 — Verificações: aviso se houver caixa aberto, venda suspensa ou formulário não salvo; pedir para salvar/fechar.
 Etapa 2 — BACKUP automático COMPLETO (banco de dados + fotos/mídia + configurações + modelos) em um arquivo único datado, ex.: Documentos/ZiNC Backups/ZiNC_backup_2026-12-17_14-30_v1.0.0.zip. Verificar a integridade (conferir o arquivo e testar a abertura do banco) antes de continuar. Se o backup falhar: PARAR e explicar, nunca atualizar sem backup.
 Etapa 3 — Baixar o instalador da versão nova (mostrar progresso, permitir tentar de novo, conferir integridade/tamanho/hash quando disponível).
 Etapa 4 — Instalar e reiniciar. Windows: usar electron-updater com o GitHub como fonte. Linux (.deb, Pop!_OS): fluxo próprio — baixar o arquivo .deb da Release, e instalar com pkexec (pede a senha do computador) usando apt/dpkg; se não for possível, abrir o instalador de pacotes do sistema e mostrar instruções claras. Se o arquivo do meu sistema operacional ainda não estiver na Release (a construção demora uns minutos), avisar "estamos preparando, tente em alguns minutos".
 Etapa 5 — Primeira abertura da versão nova: rodar as migrações do banco DENTRO DE UMA TRANSAÇÃO, com cópia de segurança antes; se algo falhar, RESTAURAR AUTOMATICAMENTE o backup da etapa 2 e mostrar a Central de Erros com o relatório pronto para a IA. Se tudo der certo: tela "Atualização concluída! Veja o que mudou".

4) BACKUP E RESTAURAÇÃO (Administração > Backup e atualização)
- Backup manual (botão grande) e automático (diário ao fechar o sistema, ou horário escolhido), mantendo os últimos N (padrão 15) e apagando os mais antigos com cuidado.
- Escolher uma pasta extra (pen drive/Google Drive sincronizado) para guardar cópia também fora do computador; aviso na Visão Geral se o último backup tiver mais de 7 dias.
- Backup protegido por senha opcional (criptografia AES-256).
- Restaurar: lista de backups com data, versão e tamanho; antes de restaurar, o sistema faz um backup de segurança do estado atual; confirmação clara; reiniciar ao final.
- Exportar/Importar tudo para trocar de computador.

5) REGRAS DE VERSÃO
- Versão única no package.json. Compatibilidade: um banco de versão mais nova NUNCA deve ser aberto por versão mais antiga (avisar).
- Documente em docs/MEMORIA_DO_PROJETO.md o processo de lançar versão (será usado no Prompt 22).

Entregue com "Teste de 2 minutos" usando um MODO DE TESTE ("Simular atualização disponível 1.0.1") e a criação e restauração de um backup.
````


---

### PROMPT 22 — GitHub: instaladores .exe (Windows) e .deb (Linux) + trava de testes


````text
PROMPT 22 — INSTALADORES AUTOMÁTICOS NO GITHUB (WINDOWS .exe E LINUX .deb)

Objetivo: toda vez que eu enviar uma versão nova para o GitHub (com a versão aumentada no package.json), o GitHub deve construir sozinho o instalador do Windows (.exe) e o do Linux (.deb) e publicá-los numa "Release" pública, com o texto do RELEASE_NOTES.md. Eu não sei programar: faça TUDO e me dê um passo a passo para leigos.

1) CONFIGURAÇÃO DO PROGRAMA (package.json e electron-builder)
- name em minúsculas ("zinc-decor-festas"), productName "ZiNC Decor & Festas", version, description, author com nome e e-mail, homepage e license, appId "br.com.zinc.decorfestas".
- Windows: instalador NSIS (x64) com assistente (escolher pasta, atalho na área de trabalho e no menu iniciar), ícone, nome do arquivo SEM espaços nem "&": "ZiNC-Setup-${version}.exe".
- Linux: pacote .deb (x64), categoria Office, nome do arquivo "zinc-decor-festas_${version}_amd64.deb", dependências corretas para Pop!_OS/Ubuntu, atalho no menu de aplicativos, ícones em vários tamanhos (build/icons).
- Gere ícones a partir do logotipo (512x512 e 1024x1024) e me diga que depois posso trocar o arquivo build/icon.png.
- Módulos nativos (better-sqlite3) devem ser recompilados para o Electron durante o build (use a opção correta do electron-builder, p.ex. npmRebuild/install-app-deps) e ficar corretamente empacotados (asarUnpack quando necessário). Teste isso mentalmente com atenção: é o erro mais comum.
- Publicação: provedor github (owner/repo configuráveis), releaseType "draft" (o fluxo abaixo publica ao final).
- Sourcemaps ligados; DevTools desativado; scripts: "build", "dist".

2) FLUXO DO GITHUB ACTIONS (.github/workflows/build.yml)
Use este modelo como base, revise, valide a sintaxe e ajuste ao projeto:

```yaml
name: Construir e publicar instaladores

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: write

jobs:
  testar:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
      - run: npm ci
      - run: npm run typecheck
      - run: npm test
      - run: npm run build

  preparar:
    needs: testar
    runs-on: ubuntu-latest
    outputs:
      versao: ${{ steps.v.outputs.versao }}
      publicar: ${{ steps.v.outputs.publicar }}
    steps:
      - uses: actions/checkout@v4
      - id: v
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
          GH_REPO: ${{ github.repository }}
        run: |
          VERSAO=$(node -p "require('./package.json').version")
          echo "versao=$VERSAO" >> "$GITHUB_OUTPUT"
          ESTADO=$(gh release view "v$VERSAO" --json isDraft -q '.isDraft' 2>/dev/null || echo "nao_existe")
          if [ "$ESTADO" = "false" ]; then
            echo "Versão v$VERSAO já publicada. Nada a fazer (aumente a versão para lançar outra)."
            echo "publicar=false" >> "$GITHUB_OUTPUT"
          else
            if [ "$ESTADO" = "true" ]; then gh release delete "v$VERSAO" --yes || true; fi
            if [ -f RELEASE_NOTES.md ]; then NOTAS="--notes-file RELEASE_NOTES.md"; else NOTAS="--generate-notes"; fi
            gh release create "v$VERSAO" --draft --title "ZiNC v$VERSAO" $NOTAS
            echo "publicar=true" >> "$GITHUB_OUTPUT"
          fi

  construir:
    needs: preparar
    if: needs.preparar.outputs.publicar == 'true'
    strategy:
      fail-fast: false
      matrix:
        os: [windows-latest, ubuntu-latest]
    runs-on: ${{ matrix.os }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
      - run: npm ci
      - run: npm run build
      - name: Gerar instalador e anexar à release
        run: npx electron-builder --publish always
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}

  publicar:
    needs: [preparar, construir]
    if: needs.preparar.outputs.publicar == 'true'
    runs-on: ubuntu-latest
    steps:
      - name: Publicar a release
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
          GH_REPO: ${{ github.repository }}
        run: gh release edit "v${{ needs.preparar.outputs.versao }}" --draft=false --latest
```

Explicação do fluxo: ao enviar código para o GitHub, ele primeiro roda os testes (se algum falhar, NADA é publicado) e depois lê a versão do package.json; se essa versão ainda não foi lançada, cria uma release em rascunho, constrói o .exe e o .deb, anexa os dois e só então publica. Se a versão já existe, não faz nada (por isso toda entrega precisa aumentar a versão).

3) O QUE O SISTEMA PRECISA PARA SE ATUALIZAR
Garanta que a Release publicada contenha: o .exe, o arquivo latest.yml (gerado pelo electron-builder, usado no Windows), o .deb e o texto das novidades.

4) PASSO A PASSO PARA LEIGOS
Escreva em docs/COMO_PUBLICAR_UMA_VERSAO.md, em português simples e com "clique aqui, depois ali": (a) como ligar o AI Studio ao GitHub; (b) como conferir se o robô (aba "Actions") está construindo; (c) onde baixar o instalador (aba "Releases"); (d) como instalar no Windows (incluindo o aviso "editor desconhecido") e no Linux Pop!_OS (duplo clique no .deb ou "sudo apt install ./arquivo.deb"); (e) o que fazer se a aba Actions mostrar erro (copiar o texto do erro e colar na IA); (f) como criar o arquivo .github/workflows/build.yml diretamente no site do GitHub caso o AI Studio não envie a pasta oculta .github.

6) TRAVA DE QUALIDADE (testes obrigatórios antes de publicar) (scripts no package.json: typecheck, lint, test, build)
- Testes unitários e de integração dos pontos críticos: cálculos de dinheiro (preço, desconto, frete, juros, multa, parcelas, comissão), motor de disponibilidade, fechamento de caixa, permissões, backup e restauração, atualização e migrações.
- Teste de migração: mantenha em tests/fixtures um banco de exemplo de CADA versão já lançada; o teste abre cada um com a versão atual e confere que migra sem perder dados.
- Teste de fumaça (se for estável no GitHub Actions, com Playwright + Electron no Linux com tela virtual): abrir o programa empacotado, conferir que a janela abre, que o banco novo é criado e que não há erro. Se não for estável, deixe só o teste de migração e o de build, e me explique.

Se algum teste falhar, o GitHub mostra um X vermelho na aba Actions e NENHUMA release é criada. Acrescente em docs/COMO_PUBLICAR_UMA_VERSAO.md: "o que fazer quando o X vermelho aparecer" (abrir o job que falhou, copiar o texto do erro e colar na IA com o prompt 6.1).

7) CERTIFICADO DIGITAL DO WINDOWS (OPCIONAL, decisão do dono)
Prepare o projeto para assinar o instalador SE eu fornecer as credenciais, e para continuar construindo normalmente SEM assinar se eu não fornecer (sem falhar). Credenciais ficam só em "Secrets" do GitHub, nunca no código. Pesquise as opções vigentes no momento (por exemplo o serviço de assinatura da Microsoft chamado Azure Artifact Signing, antigamente Trusted Signing, ou um certificado tradicional de autoridades como DigiCert/Sectigo) e me explique em português simples: custo aproximado, documentos exigidos, se aceitam empresa no Brasil e o que muda para o usuário. Deixe claro que o certificado NÃO elimina o aviso do Windows de imediato (a reputação do instalador se constrói com o tempo); ele mostra o nome da empresa como publicadora. Se eu não decidir agora, deixe tudo documentado e desligado.

8) Valide: `npm run build` e `npm run dist` funcionam; o instalador abre o sistema com o banco SQLite funcionando; nenhum arquivo secreto vai para o pacote.

Entregue com "Teste de 2 minutos" (o primeiro lançamento: versão 1.0.0).
````


---

### PROMPT 23 — Segurança (hacker ético) e revisão final de qualidade


````text
PROMPT 23 — AUDITORIA DE SEGURANÇA E QUALIDADE (você agora é hacker ético e engenheiro de qualidade)

Faça uma revisão completa do projeto inteiro, como se fosse um teste de invasão e uma auditoria de qualidade, e CORRIJA tudo o que encontrar. No final entregue um relatório em português simples (docs/RELATORIO_DE_SEGURANCA.md) com: o que verificou, o que achou (gravidade), o que corrigiu e o que ainda é risco.

A) SEGURANÇA
1. Electron: contextIsolation, nodeIntegration desligado, sandbox, preload mínimo, nenhum acesso livre ao sistema de arquivos pela tela, CSP restritiva, bloqueio de navegação e de abertura de janelas, shell.openExternal só para https permitidos, webSecurity ligado, DevTools desativado em produção, permissões de câmera/microfone/localização negadas, protocolo de arquivos sem "path traversal".
2. IPC: todo canal validado com Zod (tipos, tamanhos, limites), lista fechada de canais, checagem de permissão do usuário logado em CADA ação.
3. Banco: 100% das consultas parametrizadas (procure qualquer concatenação de texto em SQL), constraints, índices, transações, migrações seguras.
4. Autenticação: scrypt com sal, política de senha, bloqueio por tentativas, sessão e bloqueio por inatividade, PIN do PDV protegido, impossibilidade de apagar o último administrador.
5. Dados sensíveis: tokens e chaves no cofre do sistema (safeStorage), nada em texto puro nem em logs ou relatórios de erro; mascaramento opcional de CPF/telefone; backup criptografável.
6. Entradas e saídas: proteção contra XSS (nunca usar dangerouslySetInnerHTML com dado do usuário), injeção em templates de contrato/PDF/CSV/Excel ("CSV injection": células iniciadas por = + - @), upload de imagens validado (tipo real, tamanho, dimensões), importação de planilhas segura.
7. Atualização: só baixar de https do repositório configurado, validar nome/tamanho/hash do arquivo, nunca executar nada sem confirmação do usuário, rollback se falhar.
8. Dependências: rodar `npm audit`, remover pacotes inúteis, fixar versões, nenhuma dependência abandonada ou suspeita; licenças compatíveis.
9. LGPD: mínimo de dados necessários, consentimento, exportação e anonimização funcionando, auditoria.
10. Contratos e documentos: contrato assinado imutável com hash SHA-256, aditivo como único caminho de alteração, geração de PDF sem injeção de conteúdo, verificação de integridade. WhatsApp: respeito ao "não quero receber", limites e horários.
11. Tente "atacar" o sistema: dados maliciosos em todos os campos, valores negativos e gigantes, datas impossíveis, duplo clique em salvar, fechar a janela no meio de uma gravação, banco corrompido, disco cheio, falta de permissão de pasta, queda de energia simulada. Corrija o que quebrar.

B) QUALIDADE E DESEMPENHO
1. Testes automatizados para: disponibilidade de estoque, cálculo de preços/descontos/frete, juros, taxas de atraso e de prorrogação, cancelamento escalonado, tolerância de quebra, cobrança de danos, aditivos de contrato, parcelas, fechamento de caixa, migrações e backup/restauração. Todos devem passar.
2. Teste de carga: 10.000 produtos, 50.000 locações, 20.000 clientes: telas abrem em menos de 300 ms e sem travar.
3. "Sem rolagem": confira TODAS as telas e modais em 1366x768, 1600x900, 1920x1080, 2560x1440 e 3840x2160 e corrija qualquer corte, sobreposição ou barra de rolagem.
4. Percorra TODOS os itens do menu: nenhum botão sem função, nenhuma tela "em construção", nenhum texto em inglês, nenhum erro no console.
5. Acessibilidade e usabilidade: navegação por teclado, contraste, textos claros, mensagens de erro amigáveis.
6. Revisão do código: remova código morto, duplicações, "TODO"; organize; atualize docs/MEMORIA_DO_PROJETO.md.

C) ENTREGA
- LIMPEZA FINAL: remova TODOS os dados de demonstração (botão "Limpar demonstração" e verificação direta no banco), confirme que nenhum dado real foi apagado e que o programa instalado abre VAZIO, com o assistente de primeiro uso em "Começar do zero". Registre o resultado no relatório.
- Versão 1.0.0 pronta para lançar (aumente apenas se houver correções), com CHANGELOG.md e RELEASE_NOTES.md.
- Lista final: "Tudo o que o sistema faz hoje" e "Melhorias sugeridas para a próxima versão" (por exemplo: nuvem para vários computadores, API oficial do WhatsApp, emissão de nota fiscal, aplicativo de celular para a equipe, assinatura digital remota, pagamento online).

Teste de 2 minutos: abrir docs/RELATORIO_DE_SEGURANCA.md, conferir que não restam falhas de gravidade alta e que o programa instalado abre VAZIO (sem dados de demonstração).
````


---

### FASE 7 — MELHORIAS (faça SOMENTE depois que os Prompts 0 a 23 estiverem funcionando e testados)

**Regra:** a Fase 7 não cria itens novos no menu (o visual continua idêntico). As novidades entram como botões e abas dentro dos módulos existentes.

**Deixei de fora, de propósito** (você disse que não quer agora): rotas de entrega otimizadas, aplicativo de celular, nuvem e rede local, escala de freelancers e frota, parceiros e comissão, preço por temporada.
**Também fora, por dependerem de servidor ou serviço pago externo:** aceite online do orçamento, Pix com confirmação automática, vitrine com disponibilidade em tempo real, nota fiscal e várias filiais em computadores diferentes.

### PROMPT 24 — Calculadora de evento


````text
PROMPT 24 — CALCULADORA DE EVENTO

Objetivo: eu digito o tipo de evento e o número de convidados e o sistema sugere a lista de itens e quantidades, pronta para virar orçamento ou locação.

1) ONDE APARECE
Botão "Calculadora de evento" em Orçamentos, Atendimento (junto da consulta rápida de disponibilidade) e no passo "Itens" da Nova locação. Não crie item novo no menu.

2) ENTRADAS (assistente curto, sem rolagem)
Tipo de evento (casamento, 15 anos, aniversário, infantil, formatura, corporativo, chá de bebê, batizado, confraternização); número de convidados; formato do serviço (jantar sentado, almoço, coquetel/volante, café/brunch, festa infantil); formato das mesas (redonda de 8 ou 10 lugares, retangular, imperial, mista); estilo/tema; extras (mesa de doces e bolo, bar, lounge com sofás e puffs, cerimônia com fileiras de cadeiras, ilha gastronômica, painel/arco, passarela/tapete); margem de segurança (% extra de louças e copos para quebra, padrão 5%).

3) REGRAS EDITÁVEIS (Administração > Regras da calculadora)
Tabela de regras por item/categoria: por convidado, por mesa, por mesa de apoio e por evento. Traga valores INICIAIS razoáveis, claramente marcados como "ponto de partida, ajuste com a sua experiência", por exemplo: 1 cadeira por convidado (+ reserva), 1 prato raso, 1 sousplat, 1 jogo de talheres, 3 copos/taças, 1 toalha e guardanapos por mesa, 1 centro de mesa por mesa, rechauds conforme número de convidados, 1 mesa de doces por evento. As regras apontam para produtos reais do meu catálogo (e permitem trocar o produto escolhido, por exemplo por tema).

4) RESULTADO
Lista sugerida editável (quantidades, preço, subtotal), total estimado, DISPONIBILIDADE para a data do evento (usando o motor do Prompt 9) e itens similares quando faltar. Botões: "Adicionar ao orçamento", "Adicionar à locação", "Copiar para WhatsApp", "Salvar como modelo de evento".
Aprender com o histórico: mostrar "nos seus últimos N eventos parecidos, você alugou em média X cadeiras e Y taças por convidado" e permitir aplicar essa média.

5) TESTES
Testes automatizados dos cálculos (arredondamento para cima, margem, mesas incompletas, 0 convidados, números enormes).

Entregue com "Teste de 2 minutos": 120 convidados, jantar sentado, mesas de 8 → lista completa → adicionar a um orçamento.
````


---

### PROMPT 25 — Layout do salão (planta simples)


````text
PROMPT 25 — LAYOUT DO SALÃO

Aba "Layout" dentro de Orçamentos e de Locação.

1) EDITOR (sem rolagem; área de desenho ocupa a tela; painéis laterais recolhíveis)
Definir o tamanho do espaço em metros; arrastar e soltar peças: mesas redondas, retangulares e imperiais, cadeiras, bar, buffet, ilha gastronômica, mesa de doces e bolo, pista de dança, palco, painel, arco, lounge (sofás, puffs, poltronas), passarela/tapete, entrada. Girar, redimensionar, alinhar à grade, copiar/colar, desfazer/refazer, zoom, medir distâncias.
"Distribuir cadeiras ao redor da mesa" automático. Contagem automática de peças.
Use uma biblioteca de desenho que funcione offline (por exemplo Konva ou SVG) e aguente 300+ peças sem travar.

2) LIGAÇÃO COM O CATÁLOGO
Cada peça do desenho é um produto do meu estoque, com as medidas do cadastro. Botões: "Gerar lista de itens" e "Adicionar ao orçamento/locação" (conferindo disponibilidade).

3) AVISOS ÚTEIS
Espaço mínimo de circulação entre mesas e passagens (configurável, valor inicial 1,0 m) e lotação em m² por pessoa. Mostre um aviso permanente: "Esta planta é um desenho de apoio para montagem. Não substitui projeto técnico nem normas de segurança do local (saídas de emergência, Bombeiros, capacidade máxima)."

4) SAÍDAS
Vários layouts por orçamento/locação ("Opção A", "Opção B"), duplicar, exportar imagem e PDF para o cliente e para a equipe de montagem (a planta entra junto do romaneio e da ordem de montagem).

Entregue com "Teste de 2 minutos": salão 12 x 20 m, 10 mesas redondas com cadeiras automáticas, bar e mesa de doces → lista de itens → orçamento.
````


---

### PROMPT 26 — Cupons, indicação, fidelidade e pesquisa de satisfação


````text
PROMPT 26 — CUPONS, INDICAÇÃO, FIDELIDADE E SATISFAÇÃO

Sem item novo no menu: aba "Fidelidade" na ficha do cliente, aba "Cupons e fidelidade" em Configurações e relatórios em Relatórios.

1) CUPONS
Código, tipo (% ou R$), validade, limite de usos total e por cliente, valor mínimo, categorias/itens válidos, cumulativo ou não. Aplicar em orçamento, locação e PDV, respeitando o limite de desconto da permissão do usuário. Relatório: usos, receita gerada, desconto concedido.

2) INDICAÇÃO
Campo "indicado por" no cadastro do cliente e código de indicação de cada cliente. Quando o indicado fechar a primeira locação, o indicador ganha crédito ou desconto (regra configurável). Ranking de quem mais indica.

3) FIDELIDADE (pode ser ligada/desligada)
Pontos por valor gasto (ex.: 1 ponto a cada R$ 10, configurável), níveis (Bronze, Prata, Ouro, VIP) com benefícios (desconto, prioridade), crédito do cliente (saldo usável em locação e PDV), validade dos pontos e extrato completo.

4) PESQUISA DE SATISFAÇÃO (sem servidor)
Ao finalizar a locação, o sistema cria uma tarefa e uma mensagem pronta de WhatsApp (link wa.me) com 3 perguntas simples: nota de 0 a 10, o que gostou, o que melhorar, e o link de avaliação no Google (configurável). Tela rápida para eu registrar a resposta do cliente. Relatórios: NPS, notas por mês, e itens ou serviços mais criticados.

5) REGRAS DE PROTEÇÃO
Auditoria de tudo; ajuste manual de pontos/crédito só com permissão e justificativa; LGPD: consentimento para mensagens promocionais e opção "não quero receber".

Entregue com "Teste de 2 minutos".
````


---

### PROMPT 27 — Assistente inteligente (funciona offline, sem enviar dados para fora)


````text
PROMPT 27 — ASSISTENTE INTELIGENTE (OFFLINE)

Use estatística simples sobre o meu histórico (NÃO envie nenhum dado para serviços externos e NÃO use IA generativa). Tudo explicável ("por que estou sugerindo isso?") e desligável em Configurações. Com pouco histórico, mostrar "ainda aprendendo" e não inventar conclusões.

1) SUGESTÃO DE ITENS no orçamento: "quem alugou X também alugou Y" (com % de ocorrência), por tipo de evento e por tema.
2) PREVISÃO DE FALTA DE ESTOQUE: usando sazonalidade (mesmo período dos anos anteriores) e eventos já reservados, mostrar para as próximas 8 a 12 semanas onde pode faltar item por categoria e por produto (ex.: "faltarão 40 cadeiras entre 12 e 14/12").
3) DEMANDA PERDIDA: registrar automaticamente sempre que um cliente pediu e não havia disponibilidade (item, quantidade, data). Isso alimenta a lista "O que comprar", junto com ocupação acima de 80% e o retorno (ROI) de cada peça.
4) ALERTAS INTELIGENTES: item parado há muito tempo, preço muito fora da média da categoria, cliente com histórico de atraso/avaria (aviso discreto ao fechar), orçamentos com maior chance de fechar para eu priorizar o contato (regra simples e explicada).
5) RESUMO SEMANAL em português: faturamento, itens mais pedidos, o que ficou parado, atenção para a semana seguinte (aparece no Painel e pode ser copiado para o WhatsApp).
6) Registre em docs/MEMORIA_DO_PROJETO.md as regras usadas e como ajustá-las.

Entregue com testes automatizados dos cálculos e "Teste de 2 minutos" (com os dados de demonstração).
````


---

### PROMPT 28 — Pacote do contador


````text
PROMPT 28 — PACOTE DO CONTADOR

Em Financeiro, botão "Pacote do contador". O sistema NÃO emite nota fiscal nem faz contabilidade: ele organiza e entrega os dados.

1) GERAR PACOTE (por mês ou período) em um arquivo ZIP com:
- Faturamento por dia (locações, PDV, serviços), recebimentos por forma de pagamento, taxas de cartão;
- Contas pagas por categoria, despesas por centro de custo, comissões, estornos e cancelamentos, caução retida;
- DRE simplificado; clientes que tiveram faturamento (nome e CPF/CNPJ);
- Arquivos em XLSX e CSV com colunas claras + um PDF de resumo de 1 página.

2) PLANO DE CONTAS CONFIGURÁVEL
Tela para ligar cada categoria do sistema ao código/nome contábil que o meu contador usa (importável por planilha). O formato das colunas deve ser ajustável depois que eu perguntar ao contador qual ele prefere.

3) FECHAMENTO DE PERÍODO
Botão "Fechar mês": trava edição e exclusão de lançamentos daquele mês. Só quem tem permissão especial reabre, com justificativa gravada na auditoria. Histórico dos pacotes gerados.

4) CONFERÊNCIA
Teste automatizado: a soma de cada arquivo do pacote precisa bater exatamente com os totais do Financeiro e dos Relatórios (em centavos).

Entregue com "Teste de 2 minutos".
````


---

### PROMPT 29 — Ajuda, tutorial e modo treinamento


````text
PROMPT 29 — AJUDA, TUTORIAL E MODO TREINAMENTO

1) AJUDA
Botão "?" na barra superior (ao lado do sino). Tour guiado na primeira vez em cada módulo (passos que destacam botões, com "pular" e "refazer o tour"). Dicas ao passar o mouse. Central de ajuda embutida, offline, em português simples, com busca e as 30 tarefas mais comuns no formato "Como faço para...": cadastrar produto, criar kit, fazer orçamento, converter em locação, receber sinal, devolver com avaria, fechar caixa, fazer backup, atualizar o sistema, copiar relatório de erro. Lista de atalhos de teclado (Ctrl+/) e glossário.
Gerar um manual em PDF para imprimir, a partir do mesmo conteúdo.

2) MODO TREINAMENTO (isolado e seguro)
- Liga pelo Administrador em Configurações. Usa um arquivo de banco de dados SEPARADO, com dados fictícios, e uma faixa amarela fixa no topo: "MODO TREINAMENTO — nada aqui vale de verdade".
- No treinamento: não afeta dados reais, não entra no backup real, não abre WhatsApp, não imprime de verdade e não envia nada para fora. Botão "Reiniciar treinamento".
- Missões por função (Atendimento, Operação, Financeiro, PDV): lista de tarefas com marcação automática de conclusão (ex.: "Cadastre um cliente", "Faça um orçamento de 50 cadeiras", "Registre uma avaria"), barra de progresso e painel do dono para ver quem concluiu cada missão.

Entregue com "Teste de 2 minutos".
````


---

### PROMPT 30 — Roteiro para um profissional revisar o sistema


````text
PROMPT 30 — DOSSIÊ PARA REVISÃO PROFISSIONAL

Eu vou contratar um programador de confiança por algumas horas para revisar partes críticas do ZiNC. Crie dois arquivos em docs/:

1) DOSSIE_TECNICO.md (para o programador): visão geral da arquitetura; mapa das pastas e dos arquivos principais; como rodar em modo de desenvolvimento, como rodar os testes e como gerar o instalador; como criar um banco de demonstração; decisões de projeto e por quê; limitações conhecidas; dependências e licenças; como funciona a atualização e o backup.

2) ROTEIRO_REVISAO_PROFISSIONAL.md: lista de verificação, com caminhos dos arquivos, dos pontos que NÃO podem falhar:
- Dinheiro: centavos, arredondamento, parcelas, juros, multa, descontos, rateio, caixa, comissões e pacote do contador (bate com o Financeiro?).
- Contrato e aditivos: conteúdo, trava após assinatura, hash do PDF, aditivo calculando a diferença, cancelamento escalonado, cobrança de atraso sem diária e de danos.
- Disponibilidade de estoque: casos de borda (datas que se sobrepõem, folgas, quantidades parciais, reservas expiradas, kits, cancelamento, edição concorrente).
- Backup, restauração e migrações: restaurar em um computador limpo; falha no meio da migração; banco de versão mais nova aberto por versão mais antiga.
- Atualização assistida: rollback automático, arquivo corrompido, falta de internet, Linux com .deb.
- Segurança do Electron e das permissões; senhas; dados sensíveis; relatórios de erro sem segredos.
- LGPD: consentimento, exportação e anonimização.
Para cada ponto: "o que verificar", "como testar" e uma tabela para o parecer (gravidade alta/média/baixa, onde, sugestão de correção).
Inclua também um roteiro de teste manual de aceitação em português simples para EU executar (as mesmas ações do checklist final), e uma lista de perguntas que o revisor deve me responder no fim.

Entregue os dois arquivos completos.

Teste de 2 minutos: abrir os dois arquivos e conferir que o roteiro cita, para cada ponto crítico, o caminho do arquivo e como testar.
````


---


### PROMPT 31 — WhatsApp pela API oficial (OPCIONAL e avançado; só depois de 2 a 3 meses usando o Prompt 14)

````text
PROMPT 31 — WHATSAPP PELA API OFICIAL (WhatsApp Business Platform / Cloud API)

Antes de programar, EXPLIQUE em português simples e me peça decisão sobre cada ponto. Só depois construa.

1) O QUE É E O QUE MUDA
A API oficial permite que o sistema ENVIE mensagens automaticamente e, com um componente online, RECEBA as respostas. Exige: conta Meta Business verificada, número de telefone dedicado à plataforma, e MODELOS de mensagem aprovados pela Meta. Mensagens livres (não modelo) só podem ser enviadas dentro de 24 horas depois da última mensagem do cliente; fora disso, só modelos aprovados. A cobrança é por mensagem de modelo entregue, com valor que depende da categoria (marketing, utilidade etc.) e do país, e a Meta pode reajustar os valores a cada trimestre: confira a tabela oficial atual antes de decidir.

2) DUAS ETAPAS (eu decido uma de cada vez)
- Etapa A — SÓ ENVIO: o ZiNC envia modelos aprovados (confirmação, lembrete de entrega e de devolução, cobrança, pesquisa de satisfação) direto da fila "Hoje", com horários permitidos, limite diário e respeito a "não quero receber". Sem componente online. Limitação: sem recibo de entrega/leitura nem respostas dentro do sistema.
- Etapa B — CAIXA DE ENTRADA COMPLETA (respostas e status de leitura): o WhatsApp precisa de um ENDEREÇO PÚBLICO NA INTERNET para avisar o sistema quando chega mensagem. Como o ZiNC roda no meu computador, seria preciso um mini-serviço online (função em nuvem gratuita ou barata) que guarda as mensagens numa fila segura, e o ZiNC busca da fila ao abrir e a cada poucos minutos. Explique custos, riscos de segurança e de LGPD (dados de clientes passando por um servidor de terceiros) e a manutenção que isso cria. Se eu aprovar, valide a assinatura de cada aviso recebido, guarde segredos só em cofre seguro e nunca no código.

3) REGRAS
- Implementar atrás da interface "ProvedorWhatsApp" criada no Prompt 14. Se a API falhar ou estiver desligada, o sistema volta sozinho ao modo "link wa.me".
- NUNCA usar bibliotecas não oficiais.
- Token e segredos guardados com o cofre do sistema operacional (safeStorage), nunca em texto puro, nem em logs, nem em relatórios de erro.
- Painel de custos estimados por mês (mensagens enviadas × valor configurado) e limite mensal que bloqueia o envio ao ser atingido.
- Modo de teste usando o número de teste da Meta, antes do número real.

4) GUIA PARA LEIGOS
Escreva docs/COMO_LIGAR_WHATSAPP_API.md, passo a passo com checklist: criar a conta Meta Business, verificar a empresa, escolher o número, criar e submeter os modelos (já com os textos sugeridos), gerar o token, configurar no ZiNC e testar.

Teste de 2 minutos (modo de teste): enviar um modelo de lembrete para o meu número e ver o registro no histórico do cliente.
````

---


## 6. Prompts de manutenção (use depois que o sistema estiver no ar)

### 6.1 Corrigir um erro (use com o botão de erro do ZiNC)

Quando aparecer o botão vermelho de erro: clique nele, depois em **Copiar relatório completo para a IA**, abra o Google AI Studio e cole **este texto + o relatório**:

````text
Cole o Prompt 0 (regras mestras) se esta for uma conversa nova, e também o conteúdo de docs/MEMORIA_DO_PROJETO.md.

TAREFA: corrigir o erro abaixo no ZiNC.
Regras: não remova nenhuma função existente; entregue os arquivos alterados COMPLETOS; explique a causa em português simples; diga como eu testo; aumente a versão no package.json (correção = número do meio/final, ex.: 1.0.0 → 1.0.1); atualize CHANGELOG.md e RELEASE_NOTES.md (em português simples, sem termos técnicos: "Erros corrigidos: ...").
Depois de corrigir, procure se o MESMO tipo de erro pode existir em outras telas e corrija também.

[COLE AQUI O RELATÓRIO COPIADO DO ZiNC]
````

### 6.2 Pedir uma função nova

````text
Cole o Prompt 0 (se conversa nova) e docs/MEMORIA_DO_PROJETO.md.

TAREFA: quero uma função nova no ZiNC: [DESCREVA COM SUAS PALAVRAS, COMO SE ESTIVESSE EXPLICANDO PARA UM FUNCIONÁRIO].
Antes de programar: (1) me diga em 5 linhas como vai funcionar e onde aparece no menu; (2) aponte riscos para o que já existe. Depois programe completo, com migração de banco se precisar (sem apagar dados), testes, e atualize a versão (função nova = 1.1.0, 1.2.0...), CHANGELOG.md, RELEASE_NOTES.md e docs/MEMORIA_DO_PROJETO.md. Termine com "Teste de 2 minutos".
````

### 6.3 Lançar uma nova versão (o que a IA deve conferir antes de eu enviar ao GitHub)

````text
Vou lançar uma nova versão. Confira e corrija antes: (1) a versão no package.json é maior que a última publicada; (2) RELEASE_NOTES.md está em português simples e fala só do que mudou para o usuário; (3) CHANGELOG.md atualizado; (4) as migrações do banco estão numeradas, são seguras e testadas com um banco da versão anterior; (5) `npm run build` e `npm run dist` funcionam; (6) a atualização assistida (backup + instalação) continua funcionando; (7) nenhum segredo no código. Responda "PRONTO PARA LANÇAR" ou liste o que falta.
````

### 6.4 "Estou perdido": a IA explica o estado do projeto

````text
Explique em português bem simples, para quem não entende de tecnologia: (1) o que o ZiNC já faz hoje, módulo por módulo; (2) o que está pela metade; (3) o que tem risco de dar problema; (4) qual deve ser meu próximo passo. Depois atualize docs/MEMORIA_DO_PROJETO.md.
````

### 6.5 Quando a IA "esquecer" partes ou entregar código cortado

````text
Você entregou arquivos incompletos ou removeu funções que já existiam. Releia docs/MEMORIA_DO_PROJETO.md, compare com o projeto atual, RESTAURE o que foi perdido e entregue TODOS os arquivos afetados completos, sem "..." nem comentários como "resto do código aqui". Depois liste o que restaurou.
````

---

## 7. O ciclo do dia a dia (resumo para fixar na parede)

1. **Erro apareceu?** Botão vermelho → *Copiar relatório completo* → cole no AI Studio com o prompt 6.1.
2. A IA corrige e **aumenta a versão** (ex.: 1.0.1).
3. Você manda para o **GitHub** (botão do AI Studio).
4. Em cerca de 10 a 20 minutos, o GitHub (aba **Actions**) constrói o instalador e publica na aba **Releases**.
5. Abra o ZiNC: o cartão roxo **"Uma nova versão está disponível"** aparece.
6. Clique em **Atualizar Agora** → o sistema faz o **backup** → instala → reinicia → mostra **o que mudou**.

**Se a versão não for aumentada, o GitHub não gera instalador novo** (de propósito, para não publicar duas vezes a mesma versão). Por isso o Prompt 0 manda a IA sempre aumentar a versão.

---

## 8. Checklist final de aceitação (marque antes de usar na empresa de verdade)

- [ ] Instalei no Windows e no Linux Pop!_OS e o sistema abre sem erro.
- [ ] O menu está na ordem definida no guia e **não aparece nenhuma barra de rolagem** em nenhuma tela, em pelo menos duas resoluções diferentes.
- [ ] Importei minha planilha antiga (clientes, produtos, quantidades) ou cadastrei produtos reais com fotos, valor de locação e valor de reposição.
- [ ] Fiz uma locação completa de **valor único**: cliente → itens → datas (retirada hoje, evento, devolução definida por mim) → contrato → assinatura na tela → saída conferida → devolução.
- [ ] Tentei reservar o mesmo item para um período que se sobrepõe e o sistema explicou o conflito e sugeriu alternativa.
- [ ] Prorroguei uma devolução por aditivo e o valor e o estoque foram atualizados.
- [ ] Devolvi com um dano e uma quebra dentro da tolerância e só o dano foi cobrado.
- [ ] Tentei mudar um valor de um contrato assinado e o sistema bloqueou.
- [ ] Deixei uma devolução atrasar (data de teste) e vi a cobrança pela regra, sem diária.
- [ ] Usei a Consulta rápida (F2) e a Busca global (Ctrl+K).
- [ ] Na Central de WhatsApp: enviei mensagens da fila "Hoje", movi um contato no funil e copiei um cartão-resumo.
- [ ] Fiz vendas no PDV (dinheiro, Pix e dividido) e fechei o caixa.
- [ ] Recebi um sinal e vi o Financeiro e o Painel atualizarem.
- [ ] Simulei um erro, abri a Central de Erros e copiei o relatório.
- [ ] Criei um backup, apaguei um cadastro de teste e **restaurei** com sucesso.
- [ ] Lancei a versão 1.0.1 de teste no GitHub e o ZiNC avisou, fez o backup e atualizou.
- [ ] Provoquei um teste falhando de propósito e o GitHub **não publicou** a versão.
- [ ] Criei usuários da equipe com permissões diferentes e testei o que cada um vê.
- [ ] Um advogado revisou o contrato e um programador revisou dinheiro, estoque e backup (Prompt 30).
- [ ] Guardei uma cópia do backup em pen drive ou na nuvem.

---

*Fim do guia. Se alguma etapa der problema, use o prompt 6.1 (erro) ou 6.4 ("estou perdido").*
