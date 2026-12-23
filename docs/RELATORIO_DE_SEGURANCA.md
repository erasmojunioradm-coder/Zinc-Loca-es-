# RELATÓRIO TÉCNICO DE SEGURANÇA E ARQUITETURA — ZiNC Decor & Festas

> **Data da Revisão:** 23 de Dezembro de 2026  
> **Versão do Sistema:** ZiNC v1.30.8 (`ZINC_SCHEMA_VERSION = 2`)  
> **Escopo:** Estado real verificado diretamente no código-fonte (`src/`, `electron/`, `server.ts`, `tests/`)

---

## 1. Resumo Arquitetural (Como o Sistema Opera Hoje)

O **ZiNC Decor & Festas** opera sob arquitetura **Local-First** (Desktop Electron com Vite/React/TypeScript e modo navegador/servidor web Express opcional):

1. **Persistência atual dos módulos de negócio**: Os stores Zustand da aplicação (`src/modules/*Store.ts`) persistem os registros operacionais (clientes, catálogo, locações, contratos, financeiro, PDV, estoque, agenda, backups, histórico e acesso) em **`localStorage`** sob chaves `zinc_*` (`src/shared/storage/safeLocalStorage.ts`), com leitura/escrita protegida contra quota cheia e travamento durante restauração (`restoreLock.ts`).
2. **Camada SQLite / Dexie preparada**: Existe um repositório unificado (`src/data/repository.ts`) que seleciona **`SqliteIpcRepository`** (`better-sqlite3` em `electron/sqliteBridge.ts`) no Electron ou **`DexieRepository`** (IndexedDB via `dexie`) no navegador. Essa camada é acionada hoje no arranque/autoteste (`init`, `runSelfTest`, `clearDemoRecords`), enquanto a migração completa de leitura/gravação de todos os módulos de negócio para o SQLite permanece pendente como evolução futura.
3. **Anexos binários de contratos assinados**: Arquivos anexados (`.pdf`, `.png`, `.jpg`, `.jpeg`, `.webp`, até **15 MB**) são gravados fora do `localStorage`: em disco no diretório **`userData/contratos-assinados/`** no Electron (via IPC) ou no **IndexedDB (`zinc_signed_attachments_v1`)** no navegador (`src/modules/contratos/signedAttachmentStorage.ts`).
4. **Ativos locais e compatibilidade offline**: O emblema da tela de login (`src/assets/images/zinc_crown_emblem.png`) e o favicon (`public/favicon.png`) são empacotados localmente no bundle final (`dist/`), funcionando sob `file://` sem liberar imagens remotas na CSP.

---

## 2. Controles de Segurança Verificados no Código

### A. Processo Principal Electron e Janela (`electron/main.ts` e `electron/preload.ts`)
- **Isolamento do Renderer**: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`, `devTools: isDev`.
- **Preload restrito (`electron/preload.ts`)**: Expõe apenas o objeto **`window.zincDesktop`** via `contextBridge.exposeInMainWorld('zincDesktop', ...)`. Chamadas genéricas de repositório via `repoInvoke` passam por uma lista branca (`ALLOWED_REPO_CHANNELS`).
- **Content Security Policy (CSP) (`applySecurityPolicies`)**:
  - `default-src 'self'`
  - `script-src 'self'`
  - `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com` *(pendente remover domínio externo após embutir fontes locais)*
  - `font-src 'self' https://fonts.gstatic.com data:`
  - `img-src 'self' data: blob:` (nenhum domínio externo `http:`/`https:` permitido para imagens)
  - `connect-src 'self' https://api.github.com https://viacep.com.br`
  - `object-src 'none'; base-uri 'self'; frame-ancestors 'none'`
- **Navegação e abertura de links externos**:
  - `will-navigate` bloqueia redirecionamentos fora da origem da aplicação (`http://localhost:3000` em desenvolvimento ou `file://` na versão empacotada).
  - `setWindowOpenHandler` nega abertura de novas janelas no Electron e encaminha ao navegador do sistema (`shell.openExternal`) apenas URLs com prefixos permitidos: `https://wa.me/`, `https://github.com/`, `https://maps.google.com/` e `https://www.google.com/maps/`.
- **Permissões do sistema**: `session.defaultSession.setPermissionRequestHandler` nega todas as requisições de permissão (`callback(false)`).
- **Logs rotativos locais**: Erros não tratados e falhas do renderer são registrados em `userData/logs/zinc-errors-AAAA-MM-DD.log`, com retenção de **30 dias** e teto total de **20 MB**.

### B. Barramento IPC e Validação (`electron/ipcSchemas.ts` e `electron/main.ts`)
- **Verificação de remetente e autorização (estado real):**
  - Validam explicitamente `event.sender === mainWindow?.webContents`: todos os canais `zinc:backup:*`, `zinc:contract:*` e `zinc:whatsapp:*`. Os canais de janela (`zinc:window:*`) resolvem a janela alvo via `resolveTargetWindow(event.sender)`.
  - **Lacuna aberta identificada na auditoria:** `zinc:app:info`, `zinc:update:check`, `zinc:update:install` e os 11 canais `zinc:db:*` (`ALLOWED_REPO_CHANNELS`) ainda **não** verificam `event.sender === mainWindow?.webContents` nem validam autorização por papel do usuário ativo dentro do processo principal.
- **Validação de entrada com Zod**: Payloads são validados via schemas Zod (`WindowActionSchema`, `UpdateCheckPayloadSchema`, `UpdateInstallPayloadSchema`, `ExtraFolderBackupSchema`, `ReadBackupFileSchema`, `ContractAttachmentKeySchema`, `ContractAttachmentSaveSchema`, `WhatsAppSendPayloadSchema`, `RepoCreatePayloadSchema`, `RepoGetByIdPayloadSchema`, `RepoListPayloadSchema`, `RepoUpdatePayloadSchema`, `RepoSoftDeletePayloadSchema`, `RepoNextNumberPayloadSchema`).
- **Canais mapeados**:
  - Repositório (`ALLOWED_REPO_CHANNELS`): `zinc:db:init`, `zinc:db:schemaVersion`, `zinc:db:create`, `zinc:db:getById`, `zinc:db:list`, `zinc:db:update`, `zinc:db:softDelete`, `zinc:db:hardDeleteForTest`, `zinc:db:nextNumber`, `zinc:db:clearDemo`, `zinc:db:selfTest`.
  - Janela e metadados: `zinc:window:action`, `zinc:app:info` (além dos eventos unidirecionais `zinc:window:minimize`, `zinc:window:maximize`, `zinc:window:close`).
  - Backups: `zinc:backup:selectFolder`, `zinc:backup:saveExtraFolder`, `zinc:backup:readFile` (limitado a extensão `.zip` e teto de **50 MB**).
  - Anexos de contratos: `zinc:contract:saveAttachment`, `zinc:contract:readAttachment`, `zinc:contract:listAttachments`, `zinc:contract:openAttachment` (restritos ao diretório `userData/contratos-assinados` via `resolveAttachmentPathSafe`, impedindo *path traversal*, com limite de **15 MB** e extensões `.pdf`, `.png`, `.jpg`, `.jpeg`, `.webp`).
  - WhatsApp e Atualizações: `zinc:whatsapp:status`, `zinc:whatsapp:send`, `zinc:update:check`, `zinc:update:install`.

### C. Camada SQLite Nativa (`electron/sqliteBridge.ts`)
- **Engine e Pragmas**: Utiliza `better-sqlite3` com `PRAGMA journal_mode = WAL` e `PRAGMA foreign_keys = ON`.
- **Prevenção de SQL Injection**: O nome da tabela é validado contra a lista fixa `ZINC_TABLES` (`assertValidTable`) e todas as leituras/escritas usam *prepared statements* parametrizados (`?`).
- **Controle de Migrações**: Tabela `schema_migrations` gerenciada em transação (`ZINC_MIGRATIONS`), testada em `tests/migrationGate.test.ts`.

### D. Autenticação, Criptografia, Sessão e LGPD (`src/modules/acesso/`)
- **Senhas e Chaves de Recuperação (`src/modules/acesso/crypto.ts`)**: Derivação com **PBKDF2-HMAC-SHA256** (100.000 iterações), sal aleatório de **16 bytes** (`crypto.getRandomValues`) e comparação em tempo constante (`zinc-pbkdf2$sha256$100000$...`).
- **PIN do PDV**: Protegido com **PBKDF2-HMAC-SHA256** (100.000 iterações, formato `zinc-pin-pbkdf2$sha256$100000$...`).
- **Migração automática de legado**: Hashes antigos (`zinc-h1$...`) e PINs legados de 4 dígitos são aceitos somente na verificação para conversão imediata para PBKDF2-HMAC-SHA256.
- **Proteção contra força bruta e ociosidade**: Bloqueio temporário de **60 segundos** após **5 tentativas** inválidas (`LOCKOUT_MS = 60_000`) e bloqueio automático configurável por inatividade (`src/modules/acesso/inactivity.ts`).
- **Recuperação de acesso e último administrador**: A chave mestra é exibida uma única vez (download em `.txt`) e rotacionada após o uso; o sistema impede excluir ou desativar o último administrador ativo.
- **Controle de permissões**: Ações sensíveis validam permissões do usuário ativo nos stores e nas telas (`defaults.ts`, `accessStore.ts`, `tests/permissionsEnforcement.test.ts`).
- **LGPD**: Cadastro de clientes suporta registro de consentimento e anonimização (`customersStore.ts:anonymizeLgpd`), ocultando dados pessoais em fluxos comerciais, pacote do contador e relatórios.

### E. Planilhas, Contratos, WhatsApp Web e Atualizações
- **Planilhas (`src/modules/relatorios/exportHelpers.ts`)**: `sanitizeSpreadsheetCell` e `buildCsvContent` neutralizam células iniciadas por `=`, `+`, `-`, `@`, `\t` ou `\r` com apóstrofo (`'`) contra *CSV/Formula Injection*. Exportações geram `.csv` e `.xlsx`.
- **Integridade de Contratos (`src/modules/contratos/`)**:
  - `contractHash.ts` e `contractsStore.ts` calculam hash **SHA-256** determinístico de 64 caracteres sobre o documento canônico; `rentalsStore.signRentalContract` grava o mesmo SHA-256 para novos contratos assinados, preservando registros legados com sinalização visual.
  - Botões e funções de simulação de adulteração/atualização (`Simular alteração externa do PDF` e `Simular 1.0.1`) ficam restritos ao modo de desenvolvimento (`import.meta.env.DEV` / guarda `import.meta.env.PROD`).
- **Renderização HTML**: O código não utiliza `dangerouslySetInnerHTML` com entradas livres de usuário; os únicos usos pontuais renderizam SVGs determinísticos de prévia OpenGraph e QR Code gerados internamente (`src/modules/vitrine/VitrineEditorAndPublishTabs.tsx`).
- **WhatsApp Server Proxy (`server.ts`, modo Web)**: Credenciais Meta (`WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`) ficam somente em `process.env` no servidor/processo principal; requisições `POST /api/whatsapp/send` no Express exigem validação de `Origin`, cookie `zinc_session` (`HttpOnly; SameSite=Strict`) e cabeçalho `X-Zinc-CSRF-Token`. No Desktop Electron, o envio usa IPC direto (`zinc:whatsapp:send`) sem passar por HTTP local.
- **Backups (`src/modules/backup/backupCryptoAndZip.ts`)**:
  - Gera pacotes `.zip` (`ZiNC_backup_*.zip`, formato `zinc-backup-v1`), com criptografia opcional **AES-256-GCM** e derivação **PBKDF2-SHA256 com 60.000 iterações** (sal de 16 bytes + IV de 12 bytes).
  - Inclui os anexos físicos de contratos assinados (pasta `anexos-contratos/` no ZIP simples ou em `__zincContractAttachments` dentro do payload cifrado).
- **Atualizador Desktop (`electron/main.ts`)**:
  - Restringe downloads ao domínio `https://github.com` e `.githubusercontent.com` (`UpdateInstallPayloadSchema`).
  - Valida integridade criptográfica por **SHA-256** (digest da release) ou **SHA-512** (`latest.yml`) em modo **fail-closed**: se o hash oficial não estiver disponível ou não conferir, exclui o arquivo temporário e cancela a execução.

---

## 3. Correções de Auditoria Verificadas em Testes

| ID | Área | Problema Original | Solução Implementada |
|---|---|---|---|
| **VULN-01** | Exportação CSV/Excel | Risco de *Formula Injection* em células iniciadas com `=`, `+`, `-`, `@` | `sanitizeSpreadsheetCell` em `src/modules/relatorios/exportHelpers.ts` |
| **VULN-02** | Datas locais | Falhas de conversão em datas brasileiras (`DD/MM/AAAA`) | Normalização e proteção em `src/shared/utils/dates.ts` (`normalizeToLocalDate`, `parseLocalDateToUtcMs`) |
| **VULN-03** | Cálculos em centavos | Risco de `NaN`/`Infinity` propagarem para totais e parcelas | Blindagem em `src/shared/utils/money.ts` (`assertIntegerCents`, `multiplyCents`, `splitInstallmentsCents`) |
| **VULN-04** | Cadastro de produtos | Falhas quando código opcional vinha indefinido | Fallback automático de código por categoria em `src/modules/catalogo/` |
| **VULN-05** | Código EAN-13 | Exceção para entradas com tamanho diferente de 12 dígitos | Normalização segura em `src/shared/utils/codes.ts:computeEan13CheckDigit` |
| **VULN-06** | Dados de exemplo | Dificuldade de limpar registros demo antes do uso em produção | Motor `src/modules/acesso/demoCleanup.ts` com backup prévio obrigatório |
| **VULN-07** | Integridade e ativos offline | Hash aleatório em `signRentalContract`, anexo apenas em metadado e emblema de login sob caminho excluído do build | SHA-256 unificado, gravação real em disco/IndexedDB + backup e ativo local empacotado no bundle |
| **VULN-08** | Fechamento contábil mensal | Lançamentos e edições podiam alterar meses já encerrados no Pacote do Contador | `assertCompetenciaAberta` aplicado em Financeiro, PDV, Locação, Orçamentos e Compras (`tests/closedMonthLock.test.ts`) |
| **VULN-09** | Liberação de saída na Locação | Saída física podia ocorrer sem contrato assinado nem sinal mínimo pago | Trava obrigatória em `rentalsStore.ts` e `RentalOperationsModal.tsx` exigindo contrato assinado e sinal mínimo, com exceção exclusiva de Administrador registrada na auditoria (`tests/checkoutLocks.test.ts`) |

---

## 4. Limpeza de Demonstração (Começar do Zero)

A rotina oficial está disponível em **Administração → Aba "Importar/Exportar" → Bloco "Limpeza de Demonstração (Começar do Zero)"** (`src/modules/acesso/demoCleanup.ts`).

- **Pré-requisito obrigatório**: Gera e confirma a gravação de um backup completo (`pre_limpeza`) antes de remover qualquer dado; se o backup falhar, a limpeza é cancelada sem alterações.
- **O que remove**: Somente registros comprovadamente de demonstração (flag `demonstracao: true` ou IDs exatos dos dados de exemplo de fábrica em clientes, catálogo, locações, aditivos/reservas/espera demo, kits/álbuns, contratos demo, orçamentos demo, financeiro demo, estoque demo, cartões operacionais/checklists de locações demo, fila/funil/notas WhatsApp demo, compromisso de agenda demo, usuários demo, lixeira demo e erros simulados), além de chamar `repo.clearDemoRecords()`.
- **O que preserva**: Todos os registros reais criados pelo usuário, vendas/caixa do PDV, compras, logística, fechamentos contábeis, fidelização, modelos de contrato, dados da empresa, regras de locação e o usuário administrador atual.

---

## 5. Verificação Automatizada Atual

- **Suíte Vitest (`npm test` / `npx vitest run`)**: **54 arquivos de teste** e **309 testes aprovados** cobrindo autenticação/PBKDF2, permissões, limpeza de demonstração, backups cifrados e pasta extra, integridade SHA-256 e anexos de contratos, travas de mês fechado (`tests/closedMonthLock.test.ts`), travas de saída na locação (`tests/checkoutLocks.test.ts`), CSRF/cookie no servidor Express WhatsApp, normalização de telefones, datas, centavos, planilhas e migrações SQLite.
- **Observação de escopo**: Ainda não há suíte automatizada de benchmark de carga (10.000 produtos / 50.000 locações / 20.000 clientes) nem auditoria contínua de assinaturas binárias de sistema operacional.

---

## 6. Módulos Implementados Hoje no Sistema

Conforme a navegação principal (`src/design/tokens.ts` e `src/App.tsx`):
1. **Painel** e **Agenda**
2. **Atendimento**: Locação (Contrato com aditivos, reservas e lista de espera), Orçamentos, Calculadora Rápida, PDV / Caixa, Clientes, Fidelização (pesquisas e cupons) e WhatsApp
3. **Operação**: Etapas do Dia, Checklists, Logística / Rotas, Estoque e Compras
4. **Catálogo**: Produtos, Kits e Temas, Galeria de Fotos e Vitrine Online
5. **Financeiro**: Financeiro Completo (incluindo Fechamento Contábil), Simulador de Precificação e Relatórios (CSV, XLSX e resumos)
6. **Administração**: Equipe e Usuários, Administração (Empresa, Regras, Contratos, Lixeira, Importar/Exportar, Diagnóstico/Backup/Atualizações) e Configurações (Aparência e Parâmetros)

---

## 7. Limitações Conhecidas e Evoluções Pendentes

Itens identificados no estado atual que exigem etapas próprias de engenharia:
1. **Migração integral do armazenamento para SQLite**: Transferir os stores de negócio atualmente persistidos em `localStorage` para uso primário de leitura e escrita transacional em SQLite (`electron/sqliteBridge.ts`), reduzindo exposição em texto local e eliminando limite de quota de `localStorage`.
2. **Endurecimento completo de IPC e `safeStorage` no Electron**: Adicionar verificação de `event.sender === mainWindow?.webContents` e autorização por papel nos canais `zinc:db:*`, `zinc:update:*` e `zinc:app:info`, além de implementar o cofre nativo `safeStorage` (atualmente o token de repositório privado em `backupStore.ts` fica apenas em memória RAM).
3. **Fontes 100% embutidas (offline-first):** Remover o carregamento externo de Google Fonts em `index.html` e fechar `style-src`/`font-src` da CSP em `electron/main.ts`.
4. **Auditoria de dependências (`npm audit`)**: Atualizações compatíveis já aplicadas (`vite@8.4.5`, `@vitejs/plugin-react@6.4.0`, `zustand@5.1.1`, `electron-builder@26.18.1` e `electron-updater@6.8.12`, sem `--force`). Permanecem **11 alertas transitivos** (5 altos e 6 moderados) originados em `tar@7.5.24`, `plist@3.1.0`, `minimatch@9/10` e `semver@7.7.4` dentro de `electron-builder` (empacotamento em desenvolvimento) e `electron-updater` (`semver ~7.7.3`), aguardando liberação estável do ramo `v27`/`v7` pelos mantenedores.
5. **Assinatura digital dos instaladores**: Configurar certificado Authenticode (`.exe`) e assinatura GPG (`.deb`) na esteira de release.
6. **Recursos do Guia Mestre ainda não implementados ou parciais**: Layout do salão 2D (Prompt 25), Assistente inteligente offline (Prompt 27), Central de ajuda offline + Modo treinamento isolado (Prompt 29), Dossiê técnico e Roteiro de revisão (Prompt 30), WhatsApp API Etapa B com webhook/inbox e guia de configuração (Prompt 31), publicação direta automática da Vitrine em GitHub/Cloudflare (Prompt 20) e testes de carga 10k/50k (Prompt 23).

---

## 8. Recomendações Operacionais para a Loja

1. Criar contas individuais por colaborador (evitar compartilhamento de senha de Administrador) e configurar bloqueio por inatividade.
2. Guardar a Chave Mestra de Recuperação do Administrador em local seguro fora do computador da loja.
3. Manter rotina de backup protegido por senha exportado para pasta externa, pendrive ou armazenamento fora do terminal principal.
