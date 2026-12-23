# MEMÓRIA DO PROJETO — ZiNC (Decor & Festas)

> Atualizado em: 23 de Dezembro de 2026 · Versão atual: **1.30.8** (lida de `package.json` via `src/version.ts`).

## 1. Arquitetura
- **Interface:** React 19 + TypeScript + Vite (`sourcemap: true`) + Tailwind CSS v4 + Zustand + Zod + Recharts + lucide-react + date-fns.
- **Persistência atual vs. camada preparada (`src/data/repository.ts`, `src/shared/storage/safeLocalStorage.ts`):**
  - Os stores Zustand de negócio persistem hoje os dados operacionais em **`localStorage`** sob chaves `zinc_*`, com proteção contra quota cheia e trava de restauração (`restoreLock.ts`).
  - A camada unificada `SqliteIpcRepository` (`better-sqlite3` em `electron/sqliteBridge.ts`) no Desktop e `DexieRepository` (IndexedDB) no navegador já está preparada e é usada no boot, autoteste, seed inicial de aparência (`cfg_aparencia_sistema`) e `clearDemoRecords()`, restando a migração completa de leitura/gravação das stores de negócio para SQLite.
  - Anexos binários de contratos assinados (`.pdf`, `.png`, `.jpg`, `.jpeg`, `.webp` até 15 MB) são salvos fora do `localStorage`, em `userData/contratos-assinados/` no Electron ou IndexedDB no navegador (`src/modules/contratos/signedAttachmentStorage.ts`).
- **Central de Erros (`src/modules/erros/`):** ErrorBoundary raiz + por módulo, captura global, botão vermelho flutuante, modal paginado com relatório Markdown para IA, mascaramento de segredos e dados pessoais e logs rotativos em disco no Electron (`30 dias / 20 MB`).
- **Acesso e Administração (`src/modules/acesso/`):** Login com bloqueio após 5 tentativas (60s), **PBKDF2-HMAC-SHA256** (100.000 iterações com sal para senhas, chaves de recuperação e PIN do PDV), bloqueio por inatividade, assistente de primeiro uso (6 etapas), 6 papéis e matriz de permissões sensíveis, proteção do último Administrador, Regras da locação (valor único, atraso sem diária), modelos de documentos, auditoria, lixeira restaurável, importação `.csv`/`.json` e limpeza de demonstração (`demoCleanup.ts`).
- **Catálogo (`src/modules/catalogo/`):** Categorias e subcategorias editáveis, cadastro em abas, múltiplos uploads, captura por webcam (`getUserMedia`), importação em lote de fotos (`BatchPhotoImportModal`), variações, controle peça a peça com EAN-13/QR, similares e histórico.
- **Kits (Tema) e Galeria (`src/modules/kits_galeria/`):** Combos com economia automática, item limitante, álbuns com autorização de uso de imagem e vínculos para vitrine/orçamentos.
- **Estoque (`src/modules/estoque/`):** 8 abas + motor base de disponibilidade por data reutilizável pelo módulo de Locação, inventário cíclico por leitor, manutenção/higienização, contador de lavagens têxteis e sublocação de terceiros.
- **Clientes (`src/modules/clientes/`):** Cadastro PF/PJ em abas, cliente rápido, validação CPF/CNPJ, ViaCEP com fallback manual, detecção e mesclagem de duplicados, checklist de documentos, pessoas autorizadas, marcador discreto de risco, aniversariantes, inativos, ranking VIP e LGPD (exportar/anonimizar).
- **Locação — o núcleo e avançado (`src/modules/locacao/`):** Motor unificado de disponibilidade por período com folgas em horas e trava de devolução atrasada, precificação de valor único (sem diária), multa de atraso com teto, assistente em 6 etapas + **Locação rápida balcão**, painel reutilizável **"Receber pagamento"**, **Consulta rápida (`F2`)**, **trava de saída** exigindo contrato assinado e sinal mínimo conforme regra (com exceção auditada exclusiva de Administrador), aditivos (`ADT-AAAA-NNNN`) versionando contrato, prorrogação, opções 24h, lista de espera, locais de evento, cancelamento escalonado e tabela de danos com tolerância de quebra.
- **Contrato completo e assinatura (`src/modules/contratos/`):** 4 modelos editáveis em português claro com 16 cláusulas numeradas e variáveis automáticas (`Administração > Modelos`), aviso jurídico fixo, anexos automáticos A–D, numeração `CTR-AAAA-NNNN`, 3 formas de assinatura (na tela, papel anexado ou PDF externo gov.br), selo **SHA-256** canônico com código de verificação, trava pós-assinatura e impressão A4 (`window.print()`) com rubricas e `Página X de Y`.
- **Orçamentos (`src/modules/orcamentos/`):** Propostas em 3 opções (Básico/Completo/Premium), prévia imprimível/PDF com Pix BR Code do sinal, opção 24h e conversão em 1 clique para Locação checando disponibilidade.
- **PDV · Vendas (`src/modules/pdv/`):** Frente de caixa com atalhos `F2`/`F4`/`F8`/`F9`, abertura/sangria/suprimento/fechamento de caixa com PIN, Pix BR Code com CRC-16, pagamento dividido, cupom não fiscal 80mm, estorno devolvendo estoque e quitação de saldo de locação.
- **Central de WhatsApp (`src/modules/whatsapp/` + `server.ts`):** Arquitetura `ProvedorWhatsApp` com alternância entre `LinkWaMeProvider` (`wa.me`) e `OfficialCloudApiProvider` — **Etapa A (envio ativo)** via `/api/whatsapp/*` no Express (CSRF + cookie `HttpOnly`) ou `zinc:whatsapp:send` no Electron via variáveis de ambiente, travas de horário de silêncio/limite diário/LGPD, aba `Disparos` com fallback `wa.me`, fila `Hoje`, funil Kanban que converte lead em locação, caderno de conversas, modelos e automações. *(Etapa B com webhook/caixa de entrada no sistema e guia `COMO_LIGAR_WHATSAPP_API.md` permanecem pendentes.)*
- **Agenda (`src/modules/agenda/`):** Calendário em 5 visões (Mês, Semana, Dia, Lista e Quem faz o quê), 3 marcações por locação + atraso em vermelho, alerta de sobrecarga, feriados nacionais, criação de compromisso, impressão, Google Maps e exportação `.ics`.
- **Etapas do dia (`src/modules/operacao/`):** Duas abas (**Roteiro do dia** com 11 etapas editáveis, tarefas reais dinâmicas, alertas de atraso, resumo e modo **Tela da equipe**; **Quadro de operação** com 11 colunas), picking por local com bipagem/QR, conferência em dupla, checklist/fotos de veículo e montagem, assinatura na entrega e fila de higienização integrada ao Estoque.
- **Painel real, alertas e busca (`src/modules/painel/`):** Visão Geral e aba `Hoje` reativas com dados reais, selos dinâmicos na barra lateral, Central de Alertas no sino e Busca Global (`Ctrl+K`) respeitando permissões.
- **Financeiro (`src/modules/financeiro/`):** Resumo mensal, Contas a receber/pagar em centavos (com juros/multa sem diária, recorrência e centros de custo), caução, fornecedores, contas financeiras, caixas/conciliação, importação OFX/CSV, comissões, DRE simplificado, aba **Metas & Cobrança** e **Pacote do Contador** (ZIP com CSV/XLSX/HTML 1 pág., plano de contas e **trava de mês fechado** aplicada também a Financeiro, PDV, Locação, Orçamentos e Compras, com reabertura auditada).
- **Relatórios (`src/modules/relatorios/`):** 11 relatórios gerenciais (incluindo *Relatório Mensal do Dono 1 pág.*, *ROI por Peça*, *Utilização & Parados* e *Avarias*), filtros por período, comparação com período anterior e exportação em `.xlsx` OOXML nativo, `.csv` protegido contra formula injection, impressão/PDF e texto para WhatsApp.
- **Vitrine Site (`src/modules/vitrine/`):** Editor visual, prévia interativa em moldura celular/desktop, geração de JSON público de disponibilidade de 12 meses sem dados internos, OpenGraph 1200×630 SVG, QR Code SVG, gerador de legendas e download do pacote ZIP estático. *(Publicação direta via API GitHub/Cloudflare, imagens WebP nos HTMLs gerados e uso de `safeStorage` seguem pendentes.)*
- **Backup, Atualização e Empacotamento Desktop (`src/modules/backup/` + `electron/` + `.github/workflows/build.yml`):** Backups `.zip` com criptografia opcional **AES-256-GCM** (PBKDF2 60k), inclusão dos anexos de contrato, pasta extra via IPC, trava de versão de esquema, pré-restauração com backup obrigatório, detecção de releases no GitHub, instaladores Windows (`electron-updater` + fallback `/S`) e Linux (`.deb` com `pkexec dpkg -i`) validados com hash fail-closed e pipeline CI/CD travado em `typecheck`, `lint`, `test` e `build`. *(Token privado de atualização é mantido apenas em memória RAM — `safeStorage` pendente.)*

---

## 2. Status dos prompts

### 2.1 Prompts 0 a 31 segundo a numeração oficial do Guia Mestre (`ZiNC_Guia_Mestre_v2`)

- **Prompt 0 (Regras mestras):** ⚠️ **PELA METADE** — Valor único (sem diária), centavos e disponibilidade funcionam; pendentes: migrar persistência de negócio de `localStorage` para SQLite/IndexedDB, remover Google Fonts CDN de `index.html` e respeitar lista fixa de menu sem itens extras da Fase 7.
- **Prompt 1 (Base técnica + 49 tabelas):** ⚠️ **PELA METADE** — Schema, DDL SQLite, `DexieRepository`, `SqliteDatabaseManager`, migrações e fixture `tests/migrationGate.test.ts` prontos; falta ligar a leitura/escrita das stores operacionais ao SQLite/Dexie.
- **Prompt 2 (Visual, menu e logotipo):** ⚠️ **PELA METADE** — Tema claro padrão, logotipo tiara dourada em azul royal, titlebar e tokens ativos; pendentes: botão `"?"` na `TopBar` e revisão dos 6 itens extras inseridos na barra lateral.
- **Prompt 3 (Central de Erros):** ✅ **FUNCIONA** (`src/modules/erros/` + logs rotativos no Electron).
- **Prompt 4 (Acesso, Equipe, Administração e Configurações):** ⚠️ **PELA METADE** — Controle de papéis, wizard, auditoria, lixeira e chave mestra funcionam; usa **PBKDF2-HMAC-SHA256** em vez de `scrypt`, e importação em lote aceita `.csv`/`.json` (não `.xlsx`).
- **Prompt 5 (Produtos e serviços):** ✅ **FUNCIONA** (`src/modules/catalogo/`).
- **Prompt 6 (Kits / Tema e Galeria de fotos):** ✅ **FUNCIONA** (`src/modules/kits_galeria/`).
- **Prompt 7 (Estoque):** ✅ **FUNCIONA** (`src/modules/estoque/`).
- **Prompt 8 (Clientes):** ✅ **FUNCIONA** (`src/modules/clientes/`).
- **Prompt 9 (Locação / Contrato: o núcleo):** ⚠️ **PELA METADE** — Motor de disponibilidade, assistente 6 etapas, balcão rápido, F2, pagamento, trava de mês fechado e trava de saída (contrato assinado + sinal mínimo) funcionam; falta `locação recorrente` automática.
- **Prompt 10 (Contrato completo e assinatura):** ⚠️ **PELA METADE** — 4 modelos, 16 cláusulas, Anexos A–D, SHA-256, assinatura na tela e anexo em disco/IndexedDB funcionam; geração de PDF depende de `window.print()` e falta verificação periódica de integridade do anexo externo salvo no disco.
- **Prompt 11 (Locação avançada):** ⚠️ **PELA METADE** — Aditivos, prorrogação, opções, lista de espera, locais, cancelamento escalonado e danos com tolerância funcionam; falta captura/comparação lado a lado de fotos de avaria na devolução e PDF dedicado de avarias.
- **Prompt 12 (Orçamentos):** ⚠️ **PELA METADE** — 3 faixas, prévia/PDF com Pix, opção 24h e conversão 1 clique funcionam; faltam ranking por atendente, motivos de perda detalhados, modelos por evento e injeção automática de follow-ups na fila `WhatsApp > Hoje`.
- **Prompt 13 (PDV · Vendas):** ⚠️ **PELA METADE** — Frente de caixa, `F2/F4/F8/F9`, Pix BR Code, pagamento dividido, caixas com PIN, estorno e quitação de locação funcionam; faltam atalhos `F3`/`F6`/`Esc` e fluxo dedicado de troca de item.
- **Prompt 14 (Central de WhatsApp):** ⚠️ **PELA METADE** — Fila `Hoje`, Kanban, conversas, modelos, automações/LGPD e roteiro da equipe funcionam; faltam geração de cartão-resumo em PNG e pasta `Envios` por cliente.
- **Prompt 15 (Agenda):** ⚠️ **PELA METADE** — 5 visões, 3 marcações, atrasos, feriados, sobrecarga, impressão e `.ics` funcionam; falta arrastar e soltar (`drag and drop`) para remarcar eventos com validação de estoque.
- **Prompt 16 (Etapas do dia):** ✅ **FUNCIONA** (`src/modules/operacao/`).
- **Prompt 17 (Painel real, alertas e busca global):** ✅ **FUNCIONA** (`src/modules/painel/`, `TopBar.tsx`, `App.tsx`).
- **Prompt 18 (Financeiro):** ✅ **FUNCIONA** (`src/modules/financeiro/`, travas contábeis testadas).
- **Prompt 19 (Relatórios):** ✅ **FUNCIONA** (`src/modules/relatorios/`).
- **Prompt 20 (Vitrine Site):** ⚠️ **PELA METADE** — Editor, prévia móvel/desktop, disponibilidade 12 meses, OG SVG, QR SVG e ZIP estático funcionam; falta publicação real via API GitHub/Cloudflare, geração automática de `<img>` WebP comprimidas nos HTMLs exportados, formulário completo dentro do `orcamento/index.html` estático e `safeStorage`.
- **Prompt 21 (Backup e atualização assistida pelo GitHub):** ⚠️ **PELA METADE** — Backup ZIP/AES-256, pasta extra, trava de esquema, assistente 5 etapas e instalador `.deb`/`.exe` fail-closed funcionam; token de repositório privado ainda fica apenas em RAM (sem `safeStorage` do Electron).
- **Prompt 22 (Instaladores `.exe`/`.deb` + CI/CD + fixtures):** ✅ **FUNCIONA** (`electron-builder.yml`, `.github/workflows/build.yml`, `tests/migrationGate.test.ts`).
- **Prompt 23 (Segurança e revisão final):** ⚠️ **PELA METADE** — Hardening parcial ativo e relatório em `docs/RELATORIO_DE_SEGURANCA.md`; pendentes: migração integral para SQLite, validação de `event.sender` + permissão em `zinc:db:*` / `zinc:update:*`, `safeStorage`, fontes offline, resolução de alertas transitivos (`npm audit`) e testes de carga (10.000 produtos / 50.000 locações / 20.000 clientes).
- **Prompt 24 (Calculadora de evento):** ✅ **FUNCIONA** (`src/modules/calculadora/`, com atalho próprio na barra lateral e sem botão direto em Orçamentos/Nova Locação nem média histórica automática).
- **Prompt 25 (Layout do salão 2D):** ❌ **NÃO EXISTE**.
- **Prompt 26 (Cupons, indicação, fidelidade e NPS):** ⚠️ **PELA METADE** (`src/modules/fidelizacao/` — entrega NPS, cashback, níveis VIP, reativação, bônus de indicação e cupons na Locação; faltam cupons no PDV, limite de uso por cliente, código automático de indicação ao fechar 1ª locação e link do Google Avaliações).
- **Prompt 27 (Assistente inteligente offline):** ❌ **NÃO EXISTE**.
- **Prompt 28 (Pacote do contador):** ✅ **FUNCIONA** (`src/modules/financeiro/FinanceAccountantTab.tsx`, com trava de mês fechado aplicada em toda a operação).
- **Prompt 29 (Ajuda, tutorial e modo treinamento):** ❌ **NÃO EXISTE**.
- **Prompt 30 (Dossiê técnico e roteiro de revisão profissional):** ❌ **NÃO EXISTE** (previsto para a Tarefa 34).
- **Prompt 31 (WhatsApp API oficial):** ⚠️ **PELA METADE** — Implementa a **Etapa A** (envio ativo via `/api/whatsapp/*` ou `zinc:whatsapp:send` por variáveis de ambiente e fallback `wa.me`); faltam `docs/COMO_LIGAR_WHATSAPP_API.md`, cofre `safeStorage`/UI no Desktop, painel de custos mensais e toda a **Etapa B** (webhook/caixa de entrada no ZiNC).

### 2.2 Módulos adicionais entregues fora do Guia (e antiga numeração deslocada)
Além da trilha original do Guia Mestre, o sistema contém 5 módulos/blocos extras em produção (que no código histórico de `src/modules/registry.ts` ocuparam os números 25–29):
- `src/modules/checklists/` — Checklists & Portal do Cliente (v1.23.0; rotulado como `25` no `registry.ts`).
- `src/modules/precificacao/` — Simulador de Lucro & Precificação (v1.24.0; rotulado como `26`).
- `src/modules/logistica/` — Rotas & Romaneio de Entregas/Coletas (v1.25.0; rotulado como `27`).
- `src/modules/financeiro/` (`Metas & Cobrança` / `financeGoalsStore.ts`) — Metas & Previsão 90d (v1.26.0; rotulado como `28`).
- `src/modules/compras/` — Compras & Reposição de Estoque (v1.27.0; rotulado como `29`).
*(Na mesma numeração deslocada do histórico antigo, Fidelização/Guia 26 foi registrada em v1.28.0 como `30` e Pacote do Contador/Guia 28 em v1.30.0 como `32`.)*

---

## 3. Como rodar
- `npm run dev` · `npm test` · `npm run typecheck` · `npm run lint` · `npm run build`

## 4. Processo de lançar nova versão
1. Garantir todos os testes passando (`npm test`) e build/lint limpos (`npm run typecheck`, `npm run lint`, `npm run build`).
2. Atualizar o número da versão em `package.json`, adicionar as mudanças em `CHANGELOG.md` e resumir em português simples no `RELEASE_NOTES.md`.
3. Se houver alteração de tabelas, incrementar a migração SQLite em `src/data/migrations.ts` (o sistema impede versões antigas do ZiNC de abrirem backups com migração mais nova).
4. Criar a tag Git (`git tag vX.Y.Z`) e enviar para o GitHub (`git push origin main --tags`).
5. O fluxo automático do GitHub compila os instaladores `.exe` e `.deb` e publica o **Release** com o texto do `RELEASE_NOTES.md`.
6. Nos computadores da loja, o ZiNC detecta a versão no Painel/Sino, cria um backup ZIP verificado e guia a atualização com segurança.
