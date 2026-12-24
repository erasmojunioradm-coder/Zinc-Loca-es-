# Changelog — ZiNC Decor & Festas

## [1.30.8] — 2026-12-24 (Travas Contábeis, Migração SQLite, Hardening IPC/safeStorage & Auditoria Final)
### Adicionado e Corrigido
- **Persistência SQLite / Dexie com migração automática segura (`src/data/sqliteMigrationEngine.ts`, `src/data/relationalExtractor.ts`, `electron/sqliteBridge.ts`, `src/data/dexieRepository.ts`, `ZINC_SCHEMA_VERSION = 3`):** migra chaves legadas de `localStorage` com backup preventivo obrigatório, sincroniza `module_snapshots` + **49 tabelas relacionais** (`ZINC_TABLES`), valida paridade 100% (contagens, somas em centavos e SHA-256) com rollback automático e limpa as chaves legadas (`tests/sqliteMigrationParity.test.ts`).
- **Hardening Desktop Electron (`electron/main.ts`, `electron/secretsVault.ts`, `src/main.tsx`, `index.html`):** aplicação uniforme de `assertAuthorizedSender(event)` em 100% dos canais `ipcMain.handle`, cofre nativo fail-closed via `electron.safeStorage` para tokens privados de atualização (incluindo fallback `latest-linux.yml` SHA-512 e asset URL autenticada no GitHub), fontes `@fontsource/*` embutidas 100% offline e CSP travada sem domínios externos de fontes.
- **Trava anti-adulteração em anexos de contrato (`src/modules/contratos/signedAttachmentStorage.ts`, `ContractPrintPreviewModal.tsx`):** valida `expectedSha256` contra os bytes reais na leitura e antes de abrir ou baixar contratos assinados (`tests/contractIntegrityAndAttachments.test.ts`).
- **Trava de saída na Locação (`src/modules/locacao/rentalsStore.ts` e `RentalOperationsModal.tsx`):** exige contrato assinado e sinal mínimo conforme regras vigentes antes de confirmar retirada/entrega; exceções exigem usuário Administrador, justificativa obrigatória e gravação na auditoria e no histórico (`tests/checkoutLocks.test.ts`).
- **Fechamento mensal protegido em toda a operação (`src/modules/financeiro/`, `pdvStore.ts`, `rentalsStore.ts`, `quotesStore.ts` e `purchaseStore.ts`):** competências encerradas no **Pacote do Contador** passam a bloquear inclusões, baixas, edições e estornos até reabertura auditada (`tests/closedMonthLock.test.ts`).
- **Central de Ajuda Offline & Modo Treinamento (`src/modules/ajuda/`, `TopBar.tsx`, `App.tsx`):** botão `?` / atalho `F1` no cabeçalho abrindo central com 33 artigos offline (incluindo Salão 2D, Assistente Offline e Caixa de entrada do WhatsApp), checklist guiado de 7 etapas e **Modo Treinamento** em sandbox isolado (restaurando automaticamente o ambiente real sem tocar em acesso ou backups).
- **PDV com atalhos e troca de item (`src/modules/pdv/pdvStore.ts`, `PdvView.tsx`):** mapeamento de `F3` (suspender/retomar venda), `F6` (receber saldo de locação) e `Esc`, além de fluxo dedicado de **troca de item** (`exchangeSaleItem`) com devolução automática ao estoque, diferença em centavos, movimentação no caixa e respeito à trava de mês fechado.
- **Agenda Drag-and-Drop e Fotos de Avaria na Devolução (`AgendaView.tsx`, `rentalsStore.ts`, `RentalOperationsModal.tsx`):** remarcação arrastando e soltando na Agenda (Mês e Semana) com validação de disponibilidade sem autoconflito, bloqueio pós-assinatura/saída/mês fechado, e comparação visual **lado a lado** entre foto de catálogo e foto da avaria anexada na devolução.
- **Otimização de escala e testes finais (`src/modules/painel/dashboardEngine.ts`, `tests/newFeaturesUpgrade.test.ts`, `tests/scaleBenchmark.test.ts`):** busca indexada por `Map` e redução de complexidade no motor do painel validadas em benchmark de **10.000 produtos / 20.000 clientes / 50.000 locações**.
- **Layout do Salão 2D (`src/modules/salao2d/`, rota `salao2d`, Prompt 25):** planta baixa em escala (metros) com grade ajustável, arrastar e soltar, rotação/redimensionamento, detecção automática de colisões/limites, validação contra o estoque real na data do evento (`checkItemAvailabilityForRental`) e impressão/exportação SVG + HTML escapado contra XSS, preservando as 49 tabelas relacionais intactas.
- **Assistente Inteligente Offline (`src/modules/assistente/`, rota `assistente`, Prompt 27):** previsão sazonal semanal (8 a 12 semanas em centavos inteiros), painel de prioridades da semana, curva ABC do catálogo, simulador **"E se"** de ticket/conversão/estoque com *payback* e Q&A determinístico 100% offline.
- **WhatsApp API Oficial Etapa B & Guia (`server.ts`, `src/modules/whatsapp/`, `docs/COMO_LIGAR_WHATSAPP_API.md`, Prompt 31):** verificação `GET /api/whatsapp/webhook` e ingestão `POST /api/whatsapp/webhook` com assinatura HMAC-SHA256 `X-Hub-Signature-256` obrigatória (*fail-closed* via `WHATSAPP_APP_SECRET`), endpoint autenticado `GET /api/whatsapp/inbox` (anti-CSRF + cookie `HttpOnly`), aba **Caixa de entrada** com resposta e conversão em 1 clique para o Funil Kanban, e suíte completa ampliada para **58 arquivos / 336 testes** (`tests/prompts25_27_31.test.ts`).

## [1.30.7] — 2026-12-22 (Endurecimento de Travas de Competência & Controles Financeiros)
### Corrigido
- Validações centrais de competência fechada (`assertCompetenciaAberta`) integradas aos fluxos financeiros e operacionais com bloqueios na interface e nos stores.

## [1.30.6] — 2026-12-20 (Nova Identidade Visual do Logotipo ZiNC)
### Alterado
- **Novo logotipo de luxo (`src/components/brand/ZincLogo.tsx`):** substituída a coroa anterior por uma tiara geométrica minimalista em ouro champagne escovado com tipografia serifada refinada e divisor com diamante nas versões clara e escura (menu lateral, tela de login e assistente inicial), preservando integralmente as configurações de atualização automática e empacotamento GitHub Actions.

## [1.30.5] — 2026-12-20 (Instalação Automática Real de Atualizações no Linux e Windows)
### Corrigido e Adicionado
- **Linux (`pkexec dpkg -i` + reinício automático em `electron/main.ts`):** baixa o pacote `.deb` oficial da Release do GitHub para `Downloads`, solicita a autenticação nativa via `pkexec dpkg -i` para substituir o pacote instalado e executa `app.relaunch()` + `app.exit(0)` quando retorna código `0`, exibindo o erro real em caso de cancelamento ou falha.
- **Windows (`electron-updater` + fallback silencioso `/S`):** tenta o download e instalação via `autoUpdater.quitAndInstall(false, true)`; se o `autoUpdater` falhar (por exemplo, sem assinatura digital no certificado), baixa o `ZiNC-Setup-*.exe` direto da API de Releases do GitHub, inicia silenciosamente com `/S` (`detached: true`) e encerra com `app.quit()` para substituição automática.
- **Assistente de Atualização (`UpdateWizardModal.tsx`):** exibe erros reais diretamente na tela caso download, autenticação `pkexec` ou instalação falhem, sem nunca simular conclusão falsa.

## [1.30.4] — 2026-12-20 (Correção do Loop de Atualização & Migração #002 do Tema Claro Padrão)
### Corrigido e Alterado
- **Comparação SemVer definitiva e fim do loop de atualização (`src/shared/utils/semver.ts`, `electron/main.ts`, `githubUpdateService.ts`, `backupStore.ts`, `DashboardView.tsx`, `BackupAndUpdatePanel.tsx` e `UpdateWizardModal.tsx`):**
  - Passa a ler a versão instalada diretamente via `app.getVersion()` no Electron sincronizada com `package.json`, normalizando prefixos `v` e espaços antes de comparar `[major, minor, patch]`.
  - Garante que `availableRelease` e os botões/alertas de atualização só apareçam quando `versaoRemota > versaoAtual`; caso contrário, exibe *"Você já está na versão mais recente (vX.X.X)"* e oculta/desabilita o botão de atualizar.
- **Tema claro padrão com migração de banco #002 (`src/version.ts`, `src/data/migrations.ts`, `electron/sqliteBridge.ts`, `src/data/dexieRepository.ts` e `src/App.tsx`):**
  - Seed inicial `cfg_aparencia_sistema` com `sidebarTheme: 'light'` no SQLite e no IndexedDB e migração pontual `002_tema_claro_padrao` para atualizar instalações antigas que herdaram `'dark'` sem personalização manual, mantendo livre a troca posterior para escuro nas Configurações.

## [1.30.3] — 2026-12-20 (Correção ERR-2026-0001 — Ruído de WebSocket HMR do Vite no Preview & Tema Claro Padrão)
### Corrigido e Alterado
- **Central de Erros (`src/modules/erros/globalCapture.ts` e `errorStore.ts`):** adicionada filtragem segura (`shouldIgnoreGlobalError`) para desconexões do WebSocket de desenvolvimento (`/@vite/client` — `WebSocket closed without opened.`), impedindo alertas falsos no Preview do navegador enquanto mantém a captura integral de erros reais do ZiNC.
- **Tema claro padrão (`App.tsx`, `store.ts`, `ZincLogo.tsx`, `SettingsAndDesignView.tsx` e `electron/main.ts`):** definido o tema claro como padrão de abertura do sistema com persistência local da escolha do usuário.

## [1.30.2] — 2026-12-20 (Correção de Empacotamento Linux .deb no electron-builder)
### Alterado e Corrigido
- **Nome seguro no Linux (`package.json` e `electron-builder.yml`):** alterado `productName` para `ZiNC Decor e Festas` (removendo `&` dos caminhos de build), definidos `executableName: "zinc-decor-festas"`, `artifactName: "${name}_${version}_${arch}.${ext}"` e `"desktopName": "zinc-decor-festas.desktop"` na raiz do `package.json` para associar corretamente o ícone no Pop!_OS / Ubuntu.
- **Alvo exclusivo `.deb` no Linux e publicação GitHub-only:** movida a configuração completa de `build` para o `package.json` (sincronizada com `electron-builder.yml`) definindo `linux.target: ["deb"]`, `category: "Office"` e `publish` exclusivo para `erasmojunioradm-coder/Zinc-Loca-es-`, sem snap ou AppImage.

## [1.30.1] — 2026-12-20 (Compatibilidade GitHub Releases, Desktop Preload & Atualizador Real)
### Alterado e Corrigido
- **Repositório oficial unificado (`erasmojunioradm-coder/Zinc-Loca-es-`):** atualizado em `package.json`, `electron-builder.yml`, `src/config/app.config.ts` e na tela/serviço de **Backup & Atualizações**, com migração automática de configurações antigas em `backupStore.ts`.
- **Dependências e Workflow CI/CD:** adicionados `react-is`, `esbuild` compatível com Vite 8 e `electron-updater` no `package.json`, além de validação contínua de `npm install --legacy-peer-deps`, `scripts/ensure-icons.mjs` e permissões `contents: write` no `.github/workflows/build.yml`.
- **Botões da janela e Atualização Real no Desktop (`electron/` e `UpdateWizardModal.tsx`):** compilação CommonJS garantida em `tsconfig.electron.json`, resolução segura de `preload.cjs` em apps empacotados (`app.isPackaged`), atualização via `electron-updater` no Windows e download real do `.deb` para `Downloads` + abertura automática via `shell.openPath()` no Linux.

## [1.30.0] — 2026-12-20 (Prompt 32 — Pacote do Contador & Fechamento Mensal)
### Adicionado
- **Nova aba `Pacote do Contador` no `Financeiro` (`src/modules/financeiro/`):**
  - **Consolidação exata em centavos (`accountantPackageEngine.ts`):** agrupa por competência (`AAAA-MM`) faturamento diário, recebimentos por forma de pagamento, despesas mapeadas no plano de contas, clientes faturados (com respeito a clientes anonimizados pela LGPD), cauções retidas e **DRE simplificado**, exibindo selo de conferência 100% batido.
  - **Pacote ZIP completo + Excel + Resumo 1 página:** baixa em 1 clique um `.zip` com 8 arquivos (CSV seguro contra formula injection com UTF-8 BOM, Excel `.xlsx` nativo do DRE e HTML escapado contra XSS), além de prévia segura em `iframe sandbox=""`.
  - **Plano de Contas Configurável & Importador CSV (`accountantStore.ts`):** edição direta de código/nome contábil por categoria e importação em lote via CSV (`categoria;codigo;nome`), persistido em `zinc_contador_v1` e preservado na limpeza de demonstração (`demoCleanup.ts`).
  - **Fechamento e reabertura de competência:** permite fechar o mês para contabilidade e exige justificativa obrigatória para reabertura com registro na auditoria.
- **Testes automatizados (`tests/accountantPackage.test.ts`):**
  - Novos testes cobrindo batimento em centavos entre quadros e DRE, integridade do pacote ZIP, proteção CSV/XSS, importação do plano de contas e ciclo de fechamento/reabertura.

## [1.29.0] — 2026-12-20 (Prompt 31 — WhatsApp API Oficial & Disparo Automatizado)
### Adicionado
- **Integração oficial Meta WhatsApp Cloud API (`server.ts`, `.env.example` e `src/modules/whatsapp/`):**
  - **Proxy seguro no servidor (`/api/whatsapp/status` e `/api/whatsapp/send`):** lê `WHATSAPP_API_VERSION`, `WHATSAPP_PHONE_NUMBER_ID` e `WHATSAPP_ACCESS_TOKEN` exclusivamente via variáveis de ambiente no servidor, sem expor tokens ao navegador e sem campos de segredo na UI.
  - **`OfficialCloudApiProvider` sobre `ProvedorWhatsApp`:** alternância em 1 clique entre **Link oficial wa.me** e **API Oficial Meta Cloud**, preservando fallback automático para `wa.me` quando offline ou sem credenciais no servidor.
  - **Travas automáticas de segurança (`evaluateDispatchPolicy`):** valida marcação **Não perturbe (LGPD)** por item da fila, janela de silêncio configurável (`quietHoursStart`–`quietHoursEnd`, inclusive cruzando a meia-noite), telefone válido e **limite diário de disparos**.
  - **Aba `Disparos` e templates Meta (`zinc_*`):** histórico auditável de envios pela API, links abertos, falhas e bloqueios por regra, além da exibição dos slugs de template aprovados na aba **Modelos** e atualização em `demoCleanup.ts`.
- **Testes automatizados (`tests/whatsapp.test.ts`):**
  - Novos testes cobrindo janela de silêncio, limite diário, bloqueio LGPD, envio oficial via `/api/whatsapp/send` com mock de HTTP, fallback `wa.me` e histórico de disparos.

## [1.28.0] — 2026-12-20 (Prompt 30 — Pós-Evento, NPS & Fidelização de Clientes)
### Adicionado
- **Novo módulo `Pós-Evento & Fidelização` (`src/modules/fidelizacao/`):**
  - **Pós-evento e NPS:** detecta locações devolvidas/finalizadas aguardando pesquisa de satisfação, envia pergunta de **0 a 10 pelo WhatsApp**, registra notas/comentários e calcula **NPS Score**, **nota média**, promotores, neutros e detratores em tempo real.
  - **Cashback e níveis VIP:** calcula automaticamente cashback sobre locações concluídas, classifica clientes em **Bronze / Prata / Ouro / Diamante** e permite creditar bônus de indicação ou registrar resgate.
  - **Reativação de clientes inativos (LGPD):** lista clientes ativos sem locar acima do limite configurado (respeitando clientes anonimizados) com mensagem pronta de WhatsApp contendo saldo disponível e cupom.
  - **Cupons e regras editáveis:** cadastro de cupons percentuais ou valor fixo com validade, valor mínimo e ativar/desativar, além de exportação **CSV segura** e **Relatório HTML/PDF** em `iframe sandbox=""` com escape XSS.
  - Persistência em `localStorage` (`zinc_fidelizacao_v1`), incluída nos backups ZIP e preservando regras/cupons na limpeza de demonstração (`demoCleanup.ts`).
- **Menu e permissões:**
  - Rota `fidelizacao` adicionada logo após **Clientes** com permissões para Administrador, Gerente e Atendimento/Vendas.
- **Testes automatizados (`tests/loyalty.test.ts`):**
  - 5 novos testes cobrindo cálculo de NPS, cashback/níveis com exclusão LGPD, reativação de inativos, validação de cupons, proteção CSV Injection/XSS e persistência local.

## [1.27.0] — 2026-12-20 (Prompt 29 — Compras & Reposição de Estoque)
### Adicionado
- **Novo módulo `Compras & Reposição` (`src/modules/compras/`):**
  - **Sugestões inteligentes de reposição:** calcula automaticamente itens prioritários combinando estoque abaixo do mínimo, demandas perdidas registradas e peças em manutenção.
  - **Pedidos de compra (`CMP-AAAA-NNNN`):** criação ligada aos fornecedores cadastrados (ou avulso) com itens do catálogo, frete, desconto e total exato em centavos.
  - **Recebimento parcial ou total integrado:** ao clicar em **Receber no estoque**, o sistema dá entrada real nas quantidades do catálogo (`adjustStock`) e pode lançar automaticamente o título em **Contas a pagar** no Financeiro.
  - **Ordem de compra HTML/PDF, WhatsApp e CSV:** prévia segura em `iframe sandbox=""` (todo texto escapado contra XSS), mensagem pronta para o fornecedor via `wa.me` e exportação CSV protegida contra formula injection.
  - Persistência automática em `localStorage` (`zinc_compras_v1`), incluída nos backups ZIP e limpa na rotina de demonstração (`demoCleanup.ts`).
- **Menu e permissões:**
  - Rota `compras` adicionada logo após **Estoque** com permissões para Administrador, Gerente, Operação/Estoquista e Financeiro.
- **Testes automatizados (`tests/purchases.test.ts`):**
  - 4 novos testes cobrindo sugestões priorizadas, cálculo de totais em centavos, recebimento parcial/total, proteção XSS/CSV Injection e persistência local.

## [1.26.0] — 2026-12-20 (Prompt 28 — Financeiro Avançado: Metas, Previsão 90d & Inadimplência)
### Adicionado
- **Nova aba `Metas & Cobrança` no módulo `Financeiro` (`src/modules/financeiro/`):**
  - **Meta mensal de faturamento:** acompanhamento de realizado, a receber no mês, projeção total, barra de progresso %, semáforo (*Meta atingida / No ritmo / Atenção / Abaixo da meta*) e **ritmo diário necessário** até o fechamento do mês.
  - **Previsão de caixa 30 / 60 / 90 dias:** consolida entradas e saídas previstas por horizonte com saldo acumulado partindo do saldo real das contas financeiras ativas.
  - **Régua de inadimplência (Aging):** classifica títulos em atraso em 4 faixas (`1–7 dias`, `8–15 dias`, `16–30 dias` e `+30 dias`), calcula a taxa de inadimplência e destaca vencimentos de hoje.
  - **Fila de cobrança assistida:** envio pelo **WhatsApp (`wa.me`)** com tom adaptado ao atraso (lembrete amigável, aviso inicial ou cobrança firme), registro de envio no dia para evitar cobrança duplicada e **exportação CSV segura** contra formula injection.
  - **Despesas recorrentes:** detecta contas a pagar `mensais` e `semanais` e gera o próximo vencimento em 1 clique sem duplicar registros já existentes.
  - **Relatório HTML/PDF executivo:** prévia segura em `iframe sandbox=""` e todo conteúdo escapado contra XSS.
  - Persistência automática de metas e histórico de cobranças em `localStorage` (`zinc_financeiro_metas_v1`), incluída nos backups ZIP e preservada na limpeza de demonstração (`demoCleanup.ts`).
- **Testes automatizados (`tests/financeAdvanced.test.ts`):**
  - 6 novos testes cobrindo meta mensal e ritmo diário, régua de inadimplência, previsão 30/60/90 dias, geração de recorrências sem duplicidade, proteção CSV Injection/XSS e persistência local.

## [1.25.0] — 2026-12-20 (Prompt 27 — Rotas & Romaneio de Entregas/Coletas)
### Adicionado
- **Novo módulo `Rotas & Romaneio` (`src/modules/logistica/`):**
  - Montagem automática de **entregas**, **coletas** e **coletas atrasadas** a partir das locações ativas (ignorando canceladas e rascunhos), com opção de visualizar apenas o dia ou a semana inteira.
  - Reordenação manual de paradas (subir/descer), marcação de paradas concluídas, consolidação automática de carga apenas para embarque e estimativa de peso total com alerta visual de **sobrecarga** do veículo.
  - **Romaneio HTML/PDF imprimível** (em `iframe sandbox=""` e todo texto escapado contra XSS), lista de carga consolidada, espaço de assinatura por parada e envio do roteiro pronto pelo **WhatsApp** com links do Google Maps.
  - Aba **Frota** para cadastrar e gerenciar veículos com placa, capacidade em kg e limite de peças (impedindo excluir o último veículo), persistida em `localStorage` (`zinc_logistica_v1`) e incluída nos backups ZIP.
- **Controle de acesso e limpeza de demonstração:**
  - Rota `logistica` adicionada logo após **Checklists** com permissões para Administrador, Gerente, Operação/Estoquista e Motorista/Entregador.
  - `demoCleanup.ts` atualizado para limpar rotas diárias preservando os veículos reais cadastrados.
- **Testes automatizados (`tests/logistics.test.ts`):**
  - 5 novos testes cobrindo filtro diário/semanal, atrasos, ordenação customizada, consolidação de carga, sobrecarga de veículo, proteção contra XSS no romaneio, link Google Maps e persistência da frota.

## [1.24.0] — 2026-12-20 (Prompt 26 — Simulador de Lucro & Precificação)
### Adicionado
- **Novo módulo `Lucro & Precificação` (`src/modules/precificacao/`):**
  - Importação em 1 clique de qualquer **Locação** ou **Orçamento** real (além de simulação manual) para descobrir o lucro líquido e a margem real antes de conceder desconto ou parcelar.
  - Cálculo exato em centavos de frete real (por km ida/volta ou manual), equipe/montagem, lavanderia, depreciação sobre valor de reposição, impostos, comissão e taxa de pagamento.
  - Indicadores executivos: **Lucro líquido**, **Margem líquida (%)** com semáforo (*Saudável / Atenção / Risco*), **Ponto de equilíbrio**, **Preço sugerido** para a margem-alvo e **Desconto máximo seguro**.
  - Gráfico horizontal interativo (*Para onde vai cada real do evento*) e tabela comparativa **Pix × Débito × Crédito 1x/3x/6x**.
  - Abas **Cenários salvos** e **Premissas e taxas** persistidas em `localStorage` (`zinc_precificacao_v1`, incluídas nos backups ZIP) e exportação **CSV seguro** contra formula injection.
- **Controle de acesso:**
  - Rota `precificacao` posicionada em **Financeiro** e restrita exclusivamente a **Administrador**, **Gerente** e **Financeiro** (custos e margens nunca ficam visíveis para Atendimento, Operação ou Motorista).
- **Testes automatizados (`tests/pricing.test.ts`):**
  - 6 novos testes cobrindo matemática em centavos, frete automático por km, comparativo de taxas, tolerância a `NaN`, CSV seguro, controle de acesso por papel e persistência.

## [1.23.0] — 2026-12-20 (Prompt 25 — Checklists & Portal do Cliente)
### Adicionado
- **Novo módulo `Checklists & Portal do Cliente` (`src/modules/checklists/`):**
  - Checklists interativos por locação divididos em 4 etapas (**Entrega e Montagem**, **Conferência de Devolução**, **Higienização e Pós-Evento** e **Orientações ao Cliente**), com barra de progresso %, contagem de itens obrigatórios pendentes, tarefas exclusivas por evento e observações de conferência.
  - **Portal do Cliente (HTML/PDF autossuficiente):** gera página responsiva pronta para enviar pelo WhatsApp ou imprimir em A4 com linha do tempo do evento, lista de itens com checkboxes, resumo financeiro e chave Pix opcional, cuidados, regras resumidas e área de assinatura. Todo conteúdo dinâmico é escapado contra XSS e a prévia roda em `iframe` com `sandbox=""`.
  - **Modelos padrão editáveis** persistidos em `localStorage` (`zinc_checklists_v1`), incluídos nos backups ZIP e preservados na limpeza de demonstração (`demoCleanup.ts`).
  - Mensagem pronta para **WhatsApp** com datas, peças reservadas, saldo e lembretes.
- **Integração de menu e permissões:**
  - Rota `checklists` adicionada logo após **Etapas do dia** com permissões para Administrador, Gerente, Atendimento/Vendas, Operação/Estoquista e Motorista/Entregador.
- **Testes automatizados (`tests/checklists.test.ts`):**
  - 5 novos testes cobrindo progresso por fase, escape contra XSS no portal HTML, privacidade de valores/Pix, formatação WhatsApp e persistência local.

## [1.22.0] — 2026-12-20 (Prompt 24 — Calculadora de Eventos)
### Adicionado
- **Novo módulo `Calculadora de Eventos` (`src/modules/calculadora/`):**
  - 8 tipos de evento pré-configurados (Casamento, 15 Anos, Aniversário adulto, Corporativo, Formatura, Festa infantil, Churrasco e Jantar intimista) e 4 formatos de mesas (Banquete redondo, Imperial retangular, Coquetel bistrô e Misto).
  - Cálculo automático de mesas, cadeiras, área infantil, toalhas, guardanapos, sousplats, pratos, taças, talheres, aparadores/buffet, balcões de bar, centros de mesa e boleiras com margem de segurança ajustável.
  - Vínculo inteligente com itens reais do catálogo, checagem em tempo real da disponibilidade no estoque pelas datas escolhidas (reutilizando `checkItemAvailabilityForRental`) e cálculo de valor único, frete, desconto, sinal e reposição.
  - Ações rápidas: **Gerar Orçamento em 1 clique**, **Copiar/Enviar resumo no WhatsApp**, **Exportar CSV seguro** (com proteção contra formula injection) e **Imprimir lista**.
  - Abas **Simulações salvas** e **Fórmulas e margens** com persistência automática em `localStorage` (`zinc_calculadora_v1`), incluída nos backups ZIP.
- **Integração de menu e permissões:**
  - Rota `calculadora` adicionada logo após **Orçamentos** com permissões para Administrador, Gerente e Atendimento/Vendas.
  - Mesclagem automática de novas rotas em papéis já salvos no navegador (`accessStore.ts`) para atualização transparente sem perder customizações.
- **Testes automatizados (`tests/calculator.test.ts`):**
  - 6 novos testes cobrindo matemática de eventos, formatos especiais, entradas inválidas, vínculo com estoque, overrides manuais, CSV seguro, texto WhatsApp e persistência.

## [1.21.0] — 2026-12-20 (Prompt 23 — Auditoria final de segurança, hacker ético e qualidade)
### Adicionado
- **Relatório Oficial de Auditoria de Segurança (`docs/RELATORIO_DE_SEGURANCA.md`):**
  - Documento completo em português simples cobrindo o escopo auditado: isolamento do Electron, validação estrita de IPC, consultas 100% parametrizadas no SQLite, criptografia de senhas (PBKDF2/scrypt), proteção de dados pessoais (LGPD), selo criptográfico SHA-256 de contratos e plano de contingência.
- **Limpeza de Demonstração (Começar do Zero):**
  - Módulo centralizado `src/modules/acesso/demoCleanup.ts` com rotina `purgeAllDemoData()` que limpa clientes, itens, orçamentos, locações, contratos e registros fictícios de teste, preservando os dados reais cadastrados, as regras de negócio e a conta de administrador.
  - Interface com confirmação obrigatória e status de ambiente na aba `Administração > Importar/Exportar`.
- **Importador e Exportador Completo de Planilhas e Configurações:**
  - Aba `Importar/Exportar` na Administração com importação/restauração de arquivos JSON de configuração da empresa (`zinc_configuracoes_empresa.json`).
  - Importador rápido de planilhas CSV e JSON para histórico de clientes e produtos antigos com validação de colunas e feedback imediato.
- **Suite Automatizada de Segurança e Resiliência (`tests/auditAndSecurity.test.ts`):**
  - 11 novos testes automatizados cobrindo imunidade a CSV Injection, tolerância a datas brasileiras e inválidas, resiliência matemática em centavos e integridade do expurgo de demonstração.

### Corrigido
- **Proteção contra Injeção de Fórmulas em Planilhas (CSV Injection - OWASP):**
  - Adicionada função `sanitizeSpreadsheetCell` em `src/modules/relatorios/exportHelpers.ts` neutralizando células iniciadas por `=`, `+`, `-`, `@`, `\t` ou `\r` com apóstrofo `'`.
- **Resiliência a Formatos de Datas Locais (ERR-2026-0001):**
  - Blindagem de `parseLocalDateToUtcMs` e normalização universal em `dates.ts` e `financeCalculations.ts`, evitando quedas do React quando aditivos ou recebíveis contêm datas brasileiras `DD/MM/AAAA`.
- **Integridade Numérica em Centavos (`money.ts`):**
  - Função `assertIntegerCents` agora retorna 0 de forma segura para `NaN`, `null`, `undefined` e infinitos, impedindo que cálculos financeiros quebrem a interface.
- **Robustez em Cadastro de Produtos (`catalogStore.ts`):**
  - Tratamento seguro de código opcional e geração de prefixo automático, corrigindo exceção de `trim()` em novos itens.

## [1.20.0] — 2026-12-20 (Prompt 22 — Instaladores automáticos .exe/.deb, SQLite Desktop e trava de testes)
### Adicionado
- **SQLite nativo no Desktop (`electron/sqliteBridge.ts` + `electron/main.ts`):**
  - Implementação real e 100% parametrizada usando `better-sqlite3`, com transações atômicas, criação automática das 49 tabelas, sequências anuais e migrações versionadas em `userData/data/zinc.sqlite`.
  - Empacotamento do processo principal (`dist-electron/main.cjs` e `preload.cjs`) via `scripts/build-electron.mjs` com `sourcemap: true`, `DevTools` bloqueado em produção e descompactação segura de binários nativos (`asarUnpack`).
- **Configuração completa do `electron-builder.yml` e ícones:**
  - Metadados oficiais (`productName: "ZiNC Decor & Festas"`, `appId: "br.com.zinc.decorfestas"`, autor e licença).
  - Windows **NSIS x64** (`ZiNC-Setup-${version}.exe`) com escolha de pasta, atalhos na Área de Trabalho/Menu Iniciar e arquivo `latest.yml`.
  - Linux **`.deb` x64** (`zinc-decor-festas_${version}_amd64.deb`) na categoria **Office**, dependências completas para Pop!_OS/Ubuntu e ícones gerados em `build/icon.png` e `build/icons/` (`128`, `256`, `512` e `1024px`).
- **Robô de publicação e trava de qualidade (`.github/workflows/build.yml`):**
  - Ao enviar código para o ramo `main`, executa primeiro `typecheck`, `lint`, `test` e `build` — se algo falhar, nenhuma release é publicada.
  - Se a versão de `package.json` for nova, constrói automaticamente em paralelo os instaladores do **Windows** e **Linux** e publica a **Release** no GitHub com o texto de `RELEASE_NOTES.md`.
  - Suporte opcional e seguro para assinatura digital no Windows (`CSC_LINK` / Azure Artifact Signing) sem falhar caso os segredos não estejam configurados.
- **Testes de migração e guias em português simples:**
  - Fixtures de versões em `tests/fixtures/` e trava automatizada em `tests/migrationGate.test.ts`.
  - Passo a passo completo em `docs/COMO_PUBLICAR_UMA_VERSAO.md` e comparativo de assinatura digital em `docs/ASSINATURA_DIGITAL_WINDOWS.md`.

## [1.19.0] — 2026-12-20 (Prompt 21 — Backup e atualização assistida pelo GitHub)
### Adicionado
- **Configuração de Atualizações (`src/config/app.config.ts` e `Configurações > Atualizações`):**
  - Repositório GitHub editável (`usuário/repositório`) com botão **Testar**, frequência (*ao abrir*, *a cada 6h*, *manual*, *nunca*) e opção de repositório privado com token somente-leitura guardado apenas no cofre seguro (sem expor em texto puro).
  - Verificação silenciosa na abertura sem travar caso o computador esteja sem internet.
- **Assistente de Atualização em 5 etapas (`src/modules/backup/UpdateWizardModal.tsx`):**
  - Ligado ao cartão roxo **Atualização do Sistema** no Painel e ao Sino de Alertas.
  - Verifica se há caixa do PDV aberto ou vendas suspensas antes de iniciar; cria e testa **backup ZIP completo obrigatório** antes de baixar/aplicar (se o backup falhar, a atualização é interrompida); reconhece instaladores `.exe` (Windows) e `.deb` (Linux) com mensagem amigável caso os arquivos ainda estejam sendo gerados; e valida a migração do banco em transação.
  - Botões **Fazer backup e atualizar agora**, **Depois**, **Lembrar amanhã** e **Pular esta versão**, além do **Modo de Teste (`Simular 1.0.1`)**.
- **Backup, Criptografia AES-256 e Troca de PC (`Administração > Backup`):**
  - Backup completo datado (`ZiNC_backup_AAAA-MM-DD_HH-mm_vX.Y.Z.zip`), retenção automática das últimas `N` cópias (padrão 15), pasta extra (pen drive / Google Drive), proteção opcional por senha **AES-256**, alerta de backup atrasado (+7 dias), exportação/importação `.zip` ou `.json` entre computadores e **backup de segurança obrigatório (`pre_restauracao`)** antes de restaurar qualquer ponto.
  - Trava permanente de compatibilidade impedindo que uma versão antiga do ZiNC abra backup de migração mais nova.
  - Documentação do fluxo completo de lançamento de novas versões adicionada em `docs/MEMORIA_DO_PROJETO.md`.
  - Testes automatizados em `tests/backupAndUpdates.test.ts`.

## [1.18.0] — 2026-12-20 (Prompt 20 — Fim da Fase 5: Dinheiro e vitrine)
### Adicionado
- **Vitrine Site · Catálogo Online (`src/modules/vitrine/`):**
  - **Pré-visualização interativa (Celular 390px e Computador):** navegação completa por *Início*, *Categoria* (com busca e filtros por tema/cor), *Produto* (zoom de foto, medidas, valor configurado e consulta aproximada por data), *Kits por Tema* (com economia calculada), *Montagens realizadas (Galeria)*, *Perguntas frequentes / Sobre*, *Links da bio (estilo Linktree)* e *Orçamento (Carrinho)*.
  - **Orçamento pelo WhatsApp sem servidor:** barra fixa inferior `"Pedir orçamento no WhatsApp (N)"`, formulário do visitante, estimativa inicial sem pagamento, detecção automática de `?origem=instagram` e divisão automática caso a mensagem ultrapasse o limite do link.
  - **Disponibilidade aproximada de 12 meses sem dados sensíveis:** calcula *Livre / Poucas unidades / Indisponível / Consulte* respeitando folgas de preparo/higienização sem jamais expor custos, fornecedores, estoque exato ou nomes de clientes; itens indisponíveis sugerem similares no carrinho.
  - **Instagram, OpenGraph & QR Code:** gerador automático de cartão **1200×630** por item/categoria, gerador de legenda com URL curta (`/produto/slug?origem=instagram`), **QR Code SVG nativo** para Stories e impressos e texto pronto + guia da Bio.
  - **Publicar de Graça:** editor completo de visibilidade, ordem, destaque, novidade e exibição de preço (*Mostrar valor*, *A partir de* ou *Sob consulta*); empacotamento estático completo em **ZIP** (`index.html`, `/links`, `/produto/*`, `/kit/*`, `/categoria/*`, `sitemap.xml`, `robots.txt` e JSON-LD) e assistente para **Cloudflare Pages** (automático ou manual) e **GitHub Pages** (catálogo sem loja).
  - Testes automatizados em `tests/vitrine.test.ts` validando geração com 200 produtos e 30 kits e zero vazamento de dados internos.

## [1.17.0] — 2026-12-20 (Prompt 19 — Relatórios)
### Adicionado
- **Módulo de Relatórios e Decisões (`src/modules/relatorios/`):**
  - **11 relatórios gerenciais integrados:** *Relatório Mensal do Dono (1 pág.)*, *Locações e Contratos*, *Faturamento e Ticket Médio*, *Estoque, Utilização e Parados*, *ROI por Peça / Produto*, *Avarias, Quebras e Perdas*, *Clientes e Origem*, *Orçamentos e Conversão*, *Financeiro, DRE e Comissões*, *Operação, Entregas e Equipe* e *PDV · Vendas e Caixas*.
  - **Filtros e comparativo:** busca rápida por categoria/palavra-chave, períodos (*Hoje*, *Semana*, *Mês atual*, *Ano atual* e *Personalizado*) com comparação automática em `%` contra o período anterior.
  - **Resumo claro e ação:** cada relatório traz explicação em 1 linha, faixa de atenção, 4 indicadores com variação, gráfico adaptativo (Recharts) e tabela paginada sem rolagem externa.
  - **ROI e utilização do acervo:** cálculo de retorno sobre investimento (compra + manutenção vs receita acumulada) com recomendação prática (*Comprar mais*, *Manter* ou *Promover ou vender/descartar*), taxa de utilização `%` e demanda perdida.
  - **Exportações reais offline:** **PDF** (via impressão formatada), **Excel (.xlsx)** nativo em OOXML válido sem dependências externas, **CSV (UTF-8 BOM)**, **Imprimir** e **Enviar resumo do dono por WhatsApp** (`wa.me` + cópia com 1 clique).
  - Testes automatizados em `tests/relatorios.test.ts`.

## [1.16.1] — 2026-12-20
### Corrigido
- **Financeiro (`ERR-2026-0001` — `Data local inválida: 20/12/2026`):**
  - Datas no formato brasileiro (`DD/MM/AAAA` ou `DD/MM/AAAA HH:mm`) vindas de aditivos ou registros legados agora são normalizadas automaticamente para `AAAA-MM-DD` em `financeCalculations.ts` e `financeStore.ts`, evitando qualquer erro ao abrir a tela **Financeiro**.
  - Adicionado teste de regressão em `tests/financeiro.test.ts`.

## [1.16.0] — 2026-12-19 (Prompt 18 — Financeiro)
### Adicionado
- **Módulo Financeiro completo (`src/modules/financeiro/`):**
  - **Resumo:** receitas, despesas, saldo em contas, lucro do mês, variação % contra o mês anterior, gráfico de área e previsão dos próximos 30 dias.
  - **Contas a receber:** integração automática com locações (sinal, saldo, taxas, aditivos e danos), vendas fiadas do PDV e cobranças manuais parceladas; cálculo exato de juros/multa em centavos respeitando a regra de valor único sem diária; baixa parcial/total com comprovante anexado, recibo em PDF/impressão, estorno auditado e lembrete de cobrança pelo WhatsApp.
  - **Caução:** controle de recebimento, devolução integral e retenção parcial/total com motivo ligado à locação.
  - **Contas a pagar e Fornecedores:** lançamentos por categoria e centro de custo (*Estoque, Frota, Marketing, Pessoal, Administrativo*), recorrência semanal/mensal automática e cadastro completo de fornecedores integrado à reposição do Estoque.
  - **Fluxo de caixa, Caixas, Conciliação, Comissões e DRE:** previsto × realizado (dia/semana/mês) com filtro por conta financeira, junção com sessões do PDV, conciliação simples com importador OFX/CSV offline, cálculo e baixa de comissões por vendedor/atendente e DRE simplificado mensal.
  - Testes automatizados em `tests/financeiro.test.ts`.

## [1.15.2] — 2026-12-19
### Corrigido
- **Limpeza automática de erros corrigidos:**
  - Ao atualizar para uma nova versão do ZiNC (como `v1.15.2`), erros gravados em versões anteriores ou já marcados como resolvidos/ignorados são limpos automaticamente do banco local e do botão vermelho ao abrir o sistema.
  - Na **Central de Erros**, clicar em **Corrigido · Limpar** ou **Ignorar** remove imediatamente o erro da lista e do banco local.

## [1.15.1] — 2026-12-19
### Corrigido
- **Central de Erros e Diagnóstico (`ERR-2026-0003`):**
  - Erros resolvidos ou ignorados na Central de Erros agora salvam o novo status no banco local (não reaparecem abertos ao recarregar).
  - Erros gerados pelos botões de **Simular um erro (apenas teste)** em **Configurações > Diagnóstico** agora são identificados como simulação, não disparam alerta falso no Painel/Sino e podem ser removidos em 1 clique pelo botão **Limpar testes**.

## [1.15.0] — 2026-12-19 (Fim da Fase 4 — Operação e rotina)
### Adicionado
- **Painel com dados reais, alertas e busca global (Prompt 17)** em `src/modules/painel/`:
  - **Painel > Visão Geral** ligado aos dados reais: Locações Ativas + variação %, Orçamentos em aberto, Vendas do Mês (Locações + PDV), Clientes cadastrados, gráficos **Locações por Mês** e **Produtos Mais Procurados** (com miniatura real), **Próximos Eventos**, **Financeiro do Mês**, **Status da Operação** (verde/amarelo/vermelho) e estado vazio elegante.
  - **Painel > Hoje** com bloco **O que exige minha atenção agora** (atrasos, sem assinatura, saldos, orçamentos/opções expirando, estoque baixo, higienização, conflitos), indicadores em tempo real (peças na rua, ocupação %, saídas, a receber hoje), **Mini-agenda do dia** e **Fila WhatsApp de hoje**.
  - **Selos dinâmicos no menu** conectados aos dados reais de **Locação**, **Etapas do dia** e **WhatsApp**.
  - **Sino de Alertas** completo no topo com contador não lido, filtros por categoria, *Marcar como lida*, ação direta e preferências editáveis em **Configurações > Alertas**.
  - **Busca Global (`Ctrl+K`)** agrupada por Módulos, Clientes, Contratos, Orçamentos, Produtos/Kits e Peças individuais com navegação por setas/Enter e respeito às permissões do usuário.
  - Testes automatizados em `tests/dashboard.test.ts`.

## [1.14.0] — 2026-12-19
### Adicionado
- **Etapas do dia (Prompt 16)** em `src/modules/operacao/`:
  - **Roteiro do dia:** linha do tempo com 11 etapas padrão editáveis (horário e responsável), % de progresso, tarefas reais geradas automaticamente a partir de locações/orçamentos/manutenção, ações *Iniciar*, *Concluir* e *Pular com justificativa*, alerta vermelho para atrasadas, **Resumo do dia (PDF/WhatsApp)** e modo **Tela da equipe** (tela grande de depósito, somente leitura).
  - **Quadro de operação:** 11 colunas (*A separar · Separando · Conferido · Carregado · Em rota · Entregue/montado · A coletar · Coletado · A conferir · Higienização · Finalizado*), picking agrupado por local do depósito com código de barras/QR e registro de falta com sugestão de similar/WhatsApp, conferência em dupla com diferença destacada, checklist por veículo, fotos da carga e da montagem, assinatura do cliente na tela, coleta rápida, fila de higienização sincronizada com **Estoque** e relatório de **desempenho por pessoa**.
  - **Selo dinâmico no menu lateral** mostrando o número real de etapas pendentes do dia.
  - Testes automatizados em `tests/operation.test.ts`.

## [1.13.0] — 2026-12-19
### Adicionado
- **Agenda (Prompt 15)** em `src/modules/agenda/`:
  - 5 visões integradas sem rolagem de página: **Mês**, **Semana**, **Dia**, **Lista** e **Equipe (Quem faz o quê)**.
  - 3 marcações automáticas por locação (**Retirada/entrega**, **Evento** e **Devolução prevista**, destacando atrasos em vermelho), além de **orçamentos em aberto**, **manutenções/higienizações pendentes**, **compromissos/bloqueios manuais** e **feriados nacionais brasileiros**.
  - Legenda de cores, filtro por tipo, indicador e alerta de sobrecarga diária configurável.
  - Painel lateral ao clicar no item com atalhos para abrir a locação, enviar **WhatsApp** (`wa.me`) e abrir rota no **Google Maps**.
  - Exportação de calendário **`.ics`** (Google Calendar / Outlook / Apple) e botão de **Impressão**.
  - Testes automatizados em `tests/agenda.test.ts`.

## [1.12.0] — 2026-12-19 (Fim da Fase 3 — Atendimento)
### Adicionado
- **Orçamentos (Prompt 12)** em `src/modules/orcamentos/`: propostas em 3 opções (Básico/Completo/Premium), PDF imprimível com Pix do sinal e toggle de valor por item, opção de 24h integrada à Locação avançada, indicadores e conversão em 1 clique para Locação.
- **PDV · Vendas (Prompt 13)** em `src/modules/pdv/`: tela cheia de balcão com atalhos (F2/F4/F8/F9), abertura/fechamento de caixa, sangria/suprimento, Pix BR Code com CRC-16 válido, pagamento dividido, baixa automática no estoque, estorno, cupom não fiscal 80mm e quitação de saldo de locação.
- **Central de WhatsApp (Prompt 14)** em `src/modules/whatsapp/`: abstração `ProvedorWhatsApp` com links oficiais `wa.me`, fila inteligente "Hoje", funil Kanban que fecha e converte em Locação, caderno de conversas, exportação de respostas rápidas, automações com horário permitido/LGPD, roteiro do dia para o grupo da equipe e tela "O que posso/não posso".
- Testes automatizados: `tests/quotes.test.ts`, `tests/pdv.test.ts` e `tests/whatsapp.test.ts`.
### Ajustado
- Barra lateral com altura fixa (`h-screen`), topo/rodapé fixos, rolagem interna suave e remoção da frase abaixo do logotipo 3D para dar mais espaço aos itens do menu.

## [1.9.0] — 2026-12-19
### Adicionado
- **Locação avançada (Prompt 11)** em `src/modules/locacao/advanced/` (integrada na aba **Aditivos** de Locação):
  - **Termos Aditivos (`ADT-AAAA-NNNN`)**: acrescentar/retirar item, prorrogar devolução (com taxa automática configurada em Administração), mudar local e ajustar valor; atualiza total, saldo, data e versão do contrato assinado (`v2`, `v3`... → status `aditado`).
  - **Opções com prazo** (liberação rápida para o estoque) e **Lista de espera** com aviso pronto para **WhatsApp**.
  - **Locais de evento** com regras de montagem, acesso caminhão/elevador, restrições e sugestão de equipe.
  - **Simulador de cancelamento escalonado** (faixas 30d+/15d/<7d e remarcações grátis) e **Tabela de danos** com tolerância de quebra e exigência de foto acima do limite.
  - Testes automatizados em `tests/advancedRentals.test.ts`.

## [1.8.0] — 2026-12-19
### Adicionado
- **Contrato completo e assinatura (Prompt 10)** em `src/modules/contratos/`:
  - **4 modelos prontos e editáveis** em **Administração > Modelos** (**Retirada pelo cliente, Entrega e montagem, Kit / tema e Locação rápida de balcão**), com versionamento, cláusulas numeradas ligáveis/desligáveis, inserção de variáveis automáticas, pré-visualização preenchida e aviso fixo *"Modelo de partida. Revise com um advogado antes de usar."*
  - **Contrato completo com 16 cláusulas e 4 anexos automáticos** (A: Romaneio de saída, B: Tabela de danos e valores de reposição, C: Termo de devolução, D: Política de cancelamento) e numeração **`CTR-AAAA-NNNN`**.
  - **3 caminhos de assinatura eletrônica simples:** desenhar na tela (mouse/dedo), anexar foto/PDF assinado em papel ou anexar PDF assinado externamente (ex.: gov.br), com registro de data/hora, testemunhas opcionais, código de verificação e **hash SHA-256 real**.
  - **Trava pós-assinatura e verificação de integridade:** impede edição direta após assinatura (exigindo Aditivo — Prompt 11) e exibe alerta vermelho caso o arquivo seja adulterado fora do sistema.
  - **Impressão / PDF A4** com páginas separadas (`Página X de Y`), espaço de rubrica em cada página, envio de resumo por **WhatsApp** e abertura de **E-mail**.
  - Testes automatizados em `tests/contracts.test.ts`.

## [1.7.0] — 2026-12-19
### Adicionado
- **Locação (Contrato): o núcleo (Prompt 9)** em `src/modules/locacao/`:
  - **Motor unificado de disponibilidade** (`rentalAvailabilityEngine.ts`) com folgas de preparo e higienização, trava automática para contratos atrasados ainda na rua, lista de conflitos por contrato e sugestão de itens similares.
  - **Precificação de valor único por locação** (`rentalPricing.ts`) com sinal, saldo, taxa líquida de cartão e multa de atraso com teto configurável (sem diária).
  - **Assistente Nova locação em 6 etapas** sem rolagem de página (**Cliente, Evento e datas, Itens e kits, Valores, Pagamento, Revisão**) com resumo escuro fixo à direita e botão **Locação rápida balcão** (retirada hoje, devolução amanhã).
  - **Painel reutilizável "Receber pagamento"** com Pix copia e cola, dinheiro com troco, débito, crédito parcelado com líquido, transferência, crédito do cliente e pagamento dividido em 2 formas.
  - **Saída e Devolução** com trava de liberação excepcional (sem sinal/assinatura), conferência OK/Quebrado/Perdido, cobrança de reposição, envio automático de avarias para **Manutenção** e baixa automática de perdas no **Estoque**.
  - **Consulta rápida global (F2)** conectada ao motor real de disponibilidade com texto pronto para **WhatsApp**, similares sugeridos e atalho **Criar locação**.
  - Testes automatizados em `tests/rentals.test.ts`.
### Corrigido
- Ajustada a leitura do campo `atrasoValorCentavos` em `computeLateFeeCents` para coincidir com `RentalRules`.

## [1.6.0] — 2026-12-19
### Adicionado
- **Clientes (Prompt 8)** em `src/modules/clientes/`:
  - **Cliente rápido** (nome + WhatsApp em 5 segundos) reutilizável por Orçamentos, Locação e PDV.
  - Ficha completa em abas (**Dados, Endereços, Documentos, Autorizados, Preferências, Financeiro, Histórico, LGPD**) com validação de CPF/CNPJ, busca de CEP automática (ViaCEP com fallback manual), checklist de documentos, pessoas autorizadas a retirar e marcador discreto de risco interno.
  - Detecção automática de duplicidade por CPF/CNPJ ou telefone com opção de **mesclar** fichas.
  - Abas de gestão: **Todos**, **Aniversariantes**, **Reativar (+3m)** e **Ranking VIP**, além de exportação e anonimização LGPD.
  - Testes automatizados em `tests/customers.test.ts`.

## [1.5.0] — 2026-12-19
### Adicionado
- **Estoque (Prompt 7)** em `src/modules/estoque/` com 8 abas sem rolagem de página:
  - **Visão geral** por categoria (total, livre hoje, reservado, na rua, higienização e manutenção) + patrimônio a custo e a reposição.
  - **Disponibilidade por data** com mapa de calor mensal, consulta por período (`livre de DD/MM a DD/MM`), detalhe de quem está usando cada dia e motor base reutilizável pelo módulo de Locação (Prompt 9).
  - **Na rua** ordenado por urgência com atraso em dias e botão de mensagem pronta para WhatsApp.
  - **Movimentações** paginadas com filtros e documento de origem.
  - **Inventário** com bip/leitura de código USB, esperado × contado, aprovação com motivo obrigatório e contagens cíclicas agendadas.
  - **Manutenção e higienização** com envio rápido, contador de lavagens em têxteis e liberação de volta ao estoque.
  - **Reposição** com lista "A comprar", demanda perdida automática e entrada no estoque ao registrar compra.
  - **Etiquetas e locais** com impressão de QR/EAN-13, locais do depósito e subaluguel (itens de terceiros).
  - Testes automatizados em `tests/stock.test.ts`.

## [1.4.0] — 2026-12-19
### Adicionado
- **Kits (Tema) e Galeria de fotos (Prompt 6)** em `src/modules/kits_galeria/`:
  - Kits temáticos com soma automática dos itens/serviços avulsos, cálculo de economia ao cliente (R$ e %), itens obrigatórios e opcionais, capacidade de pessoas/mesas, duplicação e toggle de publicação na vitrine.
  - Cálculo de disponibilidade real do kit mostrando exatamente qual item está limitando a montagem e visualização da expansão em linhas para separação/saída de estoque.
  - Galeria de fotos com álbuns por evento, tema, cliente (com autorização de uso de imagem) e Montagens realizadas; envio de múltiplas fotos com compressão automática, favoritos, ordenação por arrastar, filtros e vínculo a produtos, kits, vitrine e orçamentos.
  - Testes automatizados em `tests/kitsGallery.test.ts`.

## [1.3.0] — 2026-12-19
### Adicionado
- **Produtos e serviços (Prompt 5)** em `src/modules/catalogo/`:
  - Categorias e subcategorias de fábrica editáveis (Mobiliário, Louças e mesa posta, Buffet e serviço, Doces e bolos, Decoração, Kits prontos e Serviços), com folga de higienização e tolerância de quebra herdáveis.
  - Tela paginada com visão **Tabela | Grade**, indicadores no topo (itens cadastrados, patrimônio a custo, em manutenção, estoque baixo), indicador de produtos sem foto, busca (`Ctrl+F`), novo item (`Ctrl+N`), filtros por categoria/tema/cor/status e ações em lote (status, categoria e reajuste %).
  - Cadastro completo em abas (**Geral, Fotos, Preços, Estoque, Variações, Por peça, Similares, Histórico**) com modelo de valor único por locação, desconto por quantidade, fotos múltiplas (arrastar, Ctrl+V, câmera e marca d'água), importação de fotos em lote com vínculo automático por código ou nome, geração de etiquetas EAN-13/QR por peça e ajuste rápido de estoque.
  - Testes automatizados em `tests/catalog.test.ts`.

## [1.2.0] — 2026-12-19
### Adicionado
- **Acesso, Equipe Usuários, Administração e Configurações (Prompt 4)** em `src/modules/acesso/`:
  - Login seguro com bloqueio temporário após 5 tentativas incorretas e botão rápido "Trocar usuário" na barra superior.
  - Assistente de Primeiro Uso em 6 etapas acessível em Administração.
  - Módulo **Equipe Usuários** com CRUD, redefinição de senha, proteção contra exclusão/desativação do último Administrador, 6 papéis prontos e matriz de permissões sensíveis ligada diretamente ao menu lateral e à busca global.
  - Módulo **Administração** com dados da empresa, **Regras da locação** (valor único, devolução sugerida, folgas em horas, sinal, atraso sem diária, prorrogação, cancelamento escalonado e tolerância de quebra), editor de modelos, auditoria paginada, lixeira restaurável e exportação JSON.
  - Testes automatizados em `tests/accessAndRules.test.ts`.

## [1.1.0] — 2026-12-19
### Adicionado
- Central de Erros completa (Prompt 3).

## [1.0.0] — 2026-12-19
### Adicionado
- Design visual com logotipo 3D dourado, base técnica dual e tela "ZiNC base OK".
