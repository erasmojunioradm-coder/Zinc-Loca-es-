# RELATÓRIO TÉCNICO DE SEGURANÇA E ARQUITETURA — ZiNC Decor & Festas

> **Data da Revisão:** 24 de Dezembro de 2026  
> **Versão do Sistema:** ZiNC v1.30.8 (`ZINC_SCHEMA_VERSION = 3`)  
> **Escopo:** Estado real verificado diretamente no código-fonte (`src/`, `electron/`, `server.ts`, `tests/`)

---

## 1. Resumo Arquitetural (Como o Sistema Opera Hoje)

O **ZiNC Decor & Festas** opera sob arquitetura **Local-First** (Desktop Electron com Vite/React/TypeScript e modo navegador/servidor web Express opcional):

1. **Persistência atual dos módulos de negócio (SQLite / IndexedDB com migração segura)**: Na inicialização (`runSafeLocalStorageToDatabaseMigration` em `src/data/sqliteMigrationEngine.ts`), o sistema executa backup preventivo automático, migra chaves legadas `zinc_*` de `localStorage` para o repositório unificado (`SqliteIpcRepository` via `better-sqlite3` no Electron ou `DexieRepository` via IndexedDB no navegador), sincroniza snapshots em `module_snapshots` + **49 tabelas relacionais** (`ZINC_TABLES`) via `src/data/relationalExtractor.ts` e valida **100% de paridade** (contagens, totais em centavos e checksums SHA-256) com *rollback* automático em caso de divergência. Após verificado, os stores Zustand passam a operar sobre o runtime de banco (`activateDatabaseRuntime`), removendo as chaves operacionais antigas do `localStorage`.
2. **Proteção de escrita e backup**: Leituras/escritas em `src/shared/storage/safeLocalStorage.ts` mantêm compatibilidade em testes/fallback e trava contra sobrescrita durante restauração (`restoreLock.ts`).
3. **Anexos binários de contratos assinados**: Arquivos anexados (`.pdf`, `.png`, `.jpg`, `.jpeg`, `.webp`, até **15 MB**) são gravados fora do JSON dos módulos: em disco no diretório **`userData/contratos-assinados/`** no Electron (via IPC) ou no **IndexedDB (`zinc_signed_attachments_v1`)** no navegador (`src/modules/contratos/signedAttachmentStorage.ts`), com **verificação automática de integridade SHA-256 na leitura e antes de abrir/baixar**.
4. **Ativos e fontes 100% locais (offline-first)**: O emblema da tela de login (`src/assets/images/zinc_crown_emblem.png`), o favicon (`public/favicon.png`) e as famílias tipográficas (`@fontsource/plus-jakarta-sans`, `@fontsource/playfair-display`, `@fontsource/jetbrains-mono` e `@fontsource/great-vibes` em `src/main.tsx`) são empacotados localmente no bundle final (`dist/`), operando sem CDN externa.

---

## 2. Controles de Segurança Verificados no Código

### A. Processo Principal Electron e Janela (`electron/main.ts` e `electron/preload.ts`)
- **Isolamento do Renderer**: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`, `devTools: isDev`.
- **Preload restrito (`electron/preload.ts`)**: Expõe apenas o objeto **`window.zincDesktop`** via `contextBridge.exposeInMainWorld('zincDesktop', ...)`. Chamadas genéricas de repositório via `repoInvoke` passam por uma lista branca (`ALLOWED_REPO_CHANNELS`).
- **Content Security Policy (CSP) (`applySecurityPolicies`)**:
  - `default-src 'self'`
  - `script-src 'self'`
  - `style-src 'self' 'unsafe-inline'` *(sem domínios externos de fontes)*
  - `font-src 'self' data:` *(100% offline via `@fontsource/*`)*
  - `img-src 'self' data: blob:` (nenhum domínio externo `http:`/`https:` permitido para imagens)
  - `connect-src 'self' https://api.github.com https://viacep.com.br`
  - `object-src 'none'; base-uri 'self'; frame-ancestors 'none'`
- **Navegação e abertura de links externos**:
  - `will-navigate` bloqueia redirecionamentos fora da origem da aplicação (`http://localhost:3000` em desenvolvimento ou `file://` na versão empacotada).
  - `setWindowOpenHandler` nega abertura de novas janelas no Electron e encaminha ao navegador do sistema (`shell.openExternal`) apenas URLs com prefixos permitidos: `https://wa.me/`, `https://github.com/`, `https://maps.google.com/` e `https://www.google.com/maps/`.
- **Permissões do sistema**: `session.defaultSession.setPermissionRequestHandler` nega todas as requisições de permissão (`callback(false)`).
- **Logs rotativos locais**: Erros não tratados e falhas do renderer são registrados em `userData/logs/zinc-errors-AAAA-MM-DD.log`, com retenção de **30 dias** e teto total de **20 MB**.

### B. Barramento IPC, Cofre Nativo (`safeStorage`) e Validação (`electron/ipcSchemas.ts`, `electron/secretsVault.ts`, `electron/main.ts`)
- **Verificação uniforme de remetente**: **100% dos handlers `ipcMain.handle`** (`zinc:app:info`, `zinc:window:action`, `zinc:secrets:*`, `zinc:update:*`, `zinc:backup:*`, `zinc:contract:*`, `zinc:whatsapp:*` e os **18 canais** `zinc:db:*` listados em `ALLOWED_REPO_CHANNELS`) passam por `assertAuthorizedSender(event)`, garantindo `event.sender === mainWindow?.webContents`. Canais unidirecionais de janela verificam janela alvo via `resolveTargetWindow(event.sender)`.
- **Cofre de segredos do sistema (`electron/secretsVault.ts`)**: Token privado de releases no GitHub é cifrado exclusivamente via **`electron.safeStorage`** em `userData/data/secrets.enc.json` (permissão `0600`) em modo **fail-closed** (recusa gravação em texto puro se o cofre do SO estiver indisponível e nunca retorna o token descriptografado para o renderer via IPC — o processo principal consome internamente e retorna apenas status e dica mascarada).
- **Validação de entrada com Zod**: Todos os payloads IPC são validados via schemas Zod em `electron/ipcSchemas.ts` (`WindowActionSchema`, `SecretSetPayloadSchema`, `SecretKeyPayloadSchema`, `UpdateCheckPayloadSchema`, `UpdateInstallPayloadSchema`, `ExtraFolderBackupSchema`, `ReadBackupFileSchema`, `ContractAttachmentKeySchema`, `ContractAttachmentSaveSchema`, `WhatsAppSendPayloadSchema`, `SaveModuleStatePayloadSchema`, `Repo*PayloadSchema`, etc.).
- **Canais mapeados**:
  - Repositório (`ALLOWED_REPO_CHANNELS`, 18 canais): `zinc:db:init`, `zinc:db:schemaVersion`, `zinc:db:create`, `zinc:db:getById`, `zinc:db:list`, `zinc:db:update`, `zinc:db:softDelete`, `zinc:db:hardDeleteForTest`, `zinc:db:nextNumber`, `zinc:db:clearDemo`, `zinc:db:selfTest`, `zinc:db:saveModuleState`, `zinc:db:getModuleState`, `zinc:db:listModuleStates`, `zinc:db:deleteModuleState`, `zinc:db:createSafetySnapshotFile`, `zinc:db:restoreSafetySnapshotFile`, `zinc:db:recordMigrationAudit`.
  - Janela e metadados: `zinc:window:action`, `zinc:app:info` (além dos eventos unidirecionais `zinc:window:minimize`, `zinc:window:maximize`, `zinc:window:close`).
  - Cofre de segredos: `zinc:secrets:getStatus`, `zinc:secrets:set`, `zinc:secrets:delete`.
  - Backups: `zinc:backup:selectFolder`, `zinc:backup:saveExtraFolder`, `zinc:backup:readFile` (limitado a extensão `.zip` e teto de **50 MB**).
  - Anexos de contratos: `zinc:contract:saveAttachment`, `zinc:contract:readAttachment`, `zinc:contract:listAttachments`, `zinc:contract:openAttachment` (restritos ao diretório `userData/contratos-assinados` via `resolveAttachmentPathSafe`, impedindo *path traversal*, com limite de **15 MB** e extensões `.pdf`, `.png`, `.jpg`, `.jpeg`, `.webp`).
  - WhatsApp e Atualizações: `zinc:whatsapp:status`, `zinc:whatsapp:send`, `zinc:update:check`, `zinc:update:install`.

### C. Camada SQLite Nativa (`electron/sqliteBridge.ts`)
- **Engine e Pragmas**: Utiliza `better-sqlite3` com `PRAGMA journal_mode = WAL` e `PRAGMA foreign_keys = ON`.
- **Prevenção de SQL Injection**: O nome da tabela é validado contra a lista fixa `ZINC_TABLES` (`assertValidTable`, **49 tabelas**) e todas as leituras/escritas usam *prepared statements* parametrizados (`?`), incluindo `module_snapshots` e `migration_audit`.
- **Controle de Migrações**: Tabela `schema_migrations` gerenciada em transação (`ZINC_MIGRATIONS`), testada em `tests/migrationGate.test.ts` e `tests/sqliteMigrationParity.test.ts`.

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
  - `signedAttachmentStorage.ts` (`readSignedAttachment` e `openOrDownloadSignedAttachment`) revalida o `expectedSha256` contra os bytes reais antes de baixar ou abrir no sistema operacional, bloqueando em modo **fail-closed** caso um arquivo tenha sido alterado fora do ZiNC.
  - Botões e funções de simulação de adulteração/atualização (`Simular alteração externa do PDF` e `Simular 1.0.1`) ficam restritos ao modo de desenvolvimento (`import.meta.env.DEV` / guarda `import.meta.env.PROD`).
- **Renderização HTML**: O código não utiliza `eval`/`new Function` nem `dangerouslySetInnerHTML` com entradas livres de usuário; os dois únicos usos pontuais renderizam SVGs determinísticos de prévia OpenGraph e QR Code gerados internamente com escape HTML (`src/modules/vitrine/VitrineEditorAndPublishTabs.tsx`).
- **WhatsApp Server Proxy & Webhook (`server.ts`, modo Web)**: Credenciais Meta (`WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`) ficam somente em `process.env` no servidor/processo principal; requisições `POST /api/whatsapp/send` e `GET /api/whatsapp/inbox` exigem validação de `Origin`, cookie `zinc_session` (`HttpOnly; SameSite=Strict`) e cabeçalho `X-Zinc-CSRF-Token`. O receptor `POST /api/whatsapp/webhook` processa *raw bytes* e exige assinatura **HMAC-SHA256 (`X-Hub-Signature-256`)** validada via `crypto.timingSafeEqual` em modo **fail-closed** (retorna `503` sem segredo configurado e `403` em assinatura inválida). No Desktop Electron, o envio usa IPC direto (`zinc:whatsapp:send`) sem passar por HTTP local.
- **Backups (`src/modules/backup/backupCryptoAndZip.ts`)**:
  - Gera pacotes `.zip` (`ZiNC_backup_*.zip`, formato `zinc-backup-v1`), com criptografia opcional **AES-256-GCM** e derivação **PBKDF2-SHA256 com 60.000 iterações** (sal de 16 bytes + IV de 12 bytes).
  - Inclui os anexos físicos de contratos assinados (pasta `anexos-contratos/` no ZIP simples ou em `__zincContractAttachments` dentro do payload cifrado).
- **Atualizador Desktop (`electron/main.ts`)**:
  - Restringe downloads ao domínio `https://github.com` e `.githubusercontent.com` (`UpdateInstallPayloadSchema`), suportando repositórios públicos e privados via token guardado no cofre `safeStorage` (incluindo *asset API URL* com `Accept: application/octet-stream` e cabeçalhos autenticados no `autoUpdater`).
  - Valida integridade criptográfica por **SHA-256** (digest da release) ou **SHA-512** (`latest.yml` no Windows e `latest-linux.yml` no Linux via `extractSha512FromBuilderYml`) em modo **fail-closed**: se o hash oficial não estiver disponível ou não conferir, exclui o arquivo temporário e cancela a execução.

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

- **Suíte Vitest (`npm test` / `npx vitest run`)**: **58 arquivos de teste** e **336 testes aprovados** cobrindo autenticação/PBKDF2, permissões, limpeza de demonstração (incluindo linhas relacionais), migração segura `localStorage -> SQLite/Dexie` com paridade e rollback (`tests/sqliteMigrationParity.test.ts`), proteção uniforme `assertAuthorizedSender` em IPC, cofre `SecretsVaultManager`, backups cifrados e pasta extra, integridade SHA-256 e bloqueio anti-adulteração de anexos de contratos, travas de mês fechado (`tests/closedMonthLock.test.ts`), travas de saída na locação (`tests/checkoutLocks.test.ts`), CSRF/cookie e HMAC SHA-256 do webhook WhatsApp (`tests/prompts25_27_31.test.ts`), Editor de Salão 2D, Assistente Offline, normalização de telefones, datas, centavos, planilhas, migrações SQLite, novos fluxos operacionais (`tests/newFeaturesUpgrade.test.ts`) e **benchmark automatizado de carga (`tests/scaleBenchmark.test.ts`: 10.000 produtos / 20.000 clientes / 50.000 locações)**.
- **Verificação estática e build**: `npm run typecheck`, `npm run lint` e `npm run build` (Vite + CommonJS Electron) aprovados com 0 erros; servidor local Express validado em execução real na porta `3000` (`/` e `/api/whatsapp/status`).
- **Observação de escopo**: Ainda não há auditoria contínua de assinaturas binárias Authenticode/GPG de sistema operacional na esteira de release.

---

## 6. Módulos Implementados Hoje no Sistema

Conforme a navegação principal (`src/design/tokens.ts` e `src/App.tsx`):
1. **Painel**, **Assistente Offline** e **Agenda**
2. **Atendimento**: Locação (Contrato com aditivos, reservas e lista de espera), Orçamentos, Calculadora Rápida, **Layout do Salão 2D**, PDV / Caixa, Clientes, Fidelização (pesquisas e cupons) e WhatsApp (incl. Caixa de entrada oficial)
3. **Operação**: Etapas do Dia, Checklists, Logística / Rotas, Estoque e Compras
4. **Catálogo**: Produtos, Kits e Temas, Galeria de Fotos e Vitrine Online
5. **Financeiro**: Financeiro Completo (incluindo Fechamento Contábil), Simulador de Precificação e Relatórios (CSV, XLSX e resumos)
6. **Administração**: Equipe e Usuários, Administração (Empresa, Regras, Contratos, Lixeira, Importar/Exportar, Diagnóstico/Backup/Atualizações) e Configurações (Aparência e Parâmetros)

---

## 7. Itens Endurecidos vs. Limitações Residuais Conhecidas

### Endurecimentos já concluídos na auditoria final
- **SQLite / Dexie como armazenamento operacional ativo (`OPEN-01`)**: Migração automática segura implementada em `src/data/sqliteMigrationEngine.ts` + sincronização das 49 tabelas relacionais (`src/data/relationalExtractor.ts`).
- **Segurança uniforme de IPC (`OPEN-02`)**: `assertAuthorizedSender(event)` aplicado em 100% dos canais `ipcMain.handle` em `electron/main.ts` e validado por teste automatizado.
- **Cofre nativo `safeStorage` (`OPEN-03`)**: `electron/secretsVault.ts` protege o token de atualização em repouso em modo fail-closed.
- **Fontes 100% offline e CSP travada (`OPEN-04`)**: Pacotes `@fontsource/*` embutidos localmente e domínios externos de fontes removidos da CSP.
- **Anti-adulteração de anexos assinados (`OPEN-05`)**: `signedAttachmentStorage.ts` valida `expectedSha256` antes de abrir ou baixar qualquer contrato externo anexado.
- **Isolamento do Modo Treinamento (`src/modules/ajuda/trainingMode.ts`)**: Ao entrar no sandbox de treinamento, realiza snapshot completo em chave isolada preservando `zinc_acesso_v1` e `zinc_backup_v1`, e restaura integralmente os dados reais ao sair sem misturar registros fictícios com a produção (`tests/newFeaturesUpgrade.test.ts`).

### Limitações residuais conhecidas (evoluções futuras)
1. **Hashing de senhas (`PBKDF2-HMAC-SHA256`)**: Mantido deliberadamente em **PBKDF2-HMAC-SHA256 (100.000 iterações)** em vez de `scrypt` para compatibilidade homogênea Web Crypto / Electron (com migração transparente caso se opte por `scrypt` nativo no futuro).
2. **Auditoria de dependências (`npm audit`)**: Restam **9 alertas transitivos** (`0` críticos, **1 alto** e **8 moderados**) na cadeia de empacotamento/desenvolvimento (`electron-builder` / `electron-updater` / toolchain Vite), sem uso direto no código de negócio em produção e sem correção upstream compatível sem quebra maior de API.
3. **Assinatura digital dos instaladores**: Configurar certificado Authenticode (`.exe`) e assinatura GPG (`.deb`) na esteira de release.
4. **Recursos parciais do Guia Mestre em evoluções futuras**: locação recorrente automática (Prompt 9), publicação direta automática da Vitrine em GitHub/Cloudflare (Prompt 20) e cupons no PDV (Prompt 26). *(Prompts 25, 27 e 31 Etapa B + Guia concluídos e testados.)*

---

## 8. Recomendações Operacionais para a Loja

1. Criar contas individuais por colaborador (evitar compartilhamento de senha de Administrador) e configurar bloqueio por inatividade.
2. Guardar a Chave Mestra de Recuperação do Administrador em local seguro fora do computador da loja.
3. Manter rotina de backup protegido por senha exportado para pasta externa, pendrive ou armazenamento fora do terminal principal.
