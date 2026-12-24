# ROTEIRO DE REVISÃO PROFISSIONAL — ZiNC Decor & Festas (`v1.30.8`)

> **Objetivo:** Guia prático para revisão técnica por programador independente (estimativa de 4–8 horas focadas em risco) **e** roteiro de aceitação manual para o proprietário da empresa validar antes do uso real.  
> **Base:** Estado real verificado do código em `v1.30.8` (`ZINC_SCHEMA_VERSION = 3`, `58` arquivos de teste / `336` testes Vitest).

---

## Parte 1 — Pontos críticos que NÃO podem falhar (Revisão de Código)

### 1. Dinheiro, centavos, juros, multas, PDV e Pacote do Contador
- **Arquivos para inspecionar:**
  - `src/shared/utils/money.ts` (`roundHalfUp`, `multiplyCents`, `percentageOfCents`, `splitInstallmentsCents`)
  - `src/shared/utils/pix.ts` (`buildPixBrCodeResult`, cálculo CRC-16)
  - `src/modules/locacao/rentalPricing.ts` (`computeRentalFinancials`, multa sem diária, caução, fechamento de quantidades)
  - `src/modules/financeiro/financeCalculations.ts`, `financeStore.ts`, `accountantPackageEngine.ts`, `accountantStore.ts`
  - `src/modules/pdv/pdvStore.ts` e `src/modules/pdv/PdvView.tsx`
- **O que verificar:**
  1. Ausência de `float` solto em somas/rateios de parcelas (centavo residual sempre ajustado de forma determinística e somando exatamente o total).
  2. Regra de **valor único** sem multiplicação por dias nem na locação nem na multa de atraso (carência, valor fixo ou `%`, e teto máximo em `rentalRules`).
  3. **Trava de mês fechado:** verificar se `assertCompetenciaAberta` bloqueia de fato criação, edição, pagamento, baixa, estorno e exclusão em `financeStore.ts`, `pdvStore.ts`, `rentalsStore.ts`, `quotesStore.ts` e `purchaseStore.ts`, e se reabertura exige permissão e justificativa auditada.
  4. **Batimento do Pacote do Contador:** conferir se a soma dos recebimentos, despesas, taxas de cartão, cauções retidas e DRE no ZIP (`CSV`/`XLSX`/`HTML`) bate ao centavo com o `FinanceView.tsx` e os `Relatórios`.
  5. **Fechamento de caixa no PDV:** conferir se abertura, sangria, suprimento, vendas em dinheiro, recebimentos de locação em dinheiro e estornos (inclusive de turno anterior) batem com `esperadoCents`, exigindo PIN quando configurado.
- **Como testar:**
  ```bash
  npx vitest run tests/utils.test.ts tests/financeiro.test.ts tests/financeAddendumNoDoubleCount.test.ts tests/accountantPackage.test.ts tests/closedMonthLock.test.ts tests/pdv.test.ts tests/pdvCashCalculation.test.ts tests/commissionsMonthly.test.ts tests/pix.test.ts tests/newFeaturesUpgrade.test.ts
  ```
  Manual: fechar um mês em *Financeiro > Pacote do Contador*, tentar baixar/estornar/criar lançamento naquele mês em Financeiro, PDV e Locação (deve bloquear), reabrir com justificativa e conferir o log na Auditoria.

---

### 2. Contratos, assinatura, trava pós-assinatura, aditivos e danos
- **Arquivos para inspecionar:**
  - `src/modules/contratos/contractGenerator.ts`, `contractHash.ts`, `contractsStore.ts`, `signedAttachmentStorage.ts`, `ContractPrintPreviewModal.tsx`, `defaults.ts`
  - `src/modules/locacao/rentalsStore.ts`, `RentalOperationsModal.tsx`, `CancelRentalModal.tsx`
  - `src/modules/locacao/advanced/advancedStore.ts`
- **O que verificar:**
  1. Presença das 16 cláusulas numeradas, Anexos A–D, numeração `CTR-AAAA-NNNN` / `ADT-AAAA-NNNN` e aviso *"Modelo de partida. Revise com um advogado antes de usar"*.
  2. **Imutabilidade pós-assinatura:** após assinar na tela ou anexar arquivo externo, tentar editar itens, datas ou valores da locação deve bloquear exigindo Termo Aditivo.
  3. **Consistência do hash SHA-256:** confirmar que `contractsStore` e `rentalsStore.signRentalContract` gravam o mesmo SHA-256 de 64 caracteres (com preservação segura apenas para registros legados).
  4. **Trava de saída na Locação:** verificar em `rentalsStore.performCheckout` e `RentalOperationsModal.tsx` que não há como liberar retirada/entrega sem contrato assinado + sinal mínimo atingido, salvo exceção marcada por **Administrador** com motivo obrigatório gravado em auditoria/histórico.
  5. **Aditivos e cancelamento:** conferir cálculo de diferença do aditivo sem dupla contagem no financeiro, cálculo de devolução com tolerância de quebra e faixas escalonadas de cancelamento.
- **Como testar:**
  ```bash
  npx vitest run tests/contracts.test.ts tests/contractIntegrityAndAttachments.test.ts tests/checkoutLocks.test.ts tests/addendumPersistence.test.ts tests/cancelRental.test.ts tests/returnAddendumPreservation.test.ts tests/returnValidation.test.ts
  ```
  Manual: criar contrato, assinar na tela, tentar alterar item sem aditivo (deve impedir); testar saída com pagamento abaixo do sinal (deve bloquear operador comum e permitir somente Administrador com justificativa).

---

### 3. Disponibilidade de estoque e casos de borda
- **Arquivos para inspecionar:**
  - `src/modules/locacao/rentalAvailabilityEngine.ts`
  - `src/modules/estoque/availabilityEngine.ts`, `stockStore.ts`
  - `src/modules/kits_galeria/kitCalculations.ts`
  - `src/modules/orcamentos/quotesStore.ts`
  - `src/modules/vitrine/vitrineEngine.ts` (`buildPublicAvailability12Months`)
- **O que verificar:**
  1. Sobreposição de períodos levando em conta `folgaPreparoHoras` antes da retirada e `folgaHigienizacaoHoras` depois da devolução.
  2. **Devolução atrasada:** contrato ainda na rua após `dataDevolucaoPrevista` deve continuar bloqueando o estoque até a devolução efetiva.
  3. **Opções 24h e Orçamentos:** bloqueio provisório ativo reduz disponível; ao expirar, libera automaticamente.
  4. **Kits e subitens:** kit com vários componentes deve ser limitado pelo componente de menor saldo no período, respeitando itens em manutenção/higienização/perdidos e sublocação de terceiros.
  5. **Conversão de orçamento / lead:** ao converter orçamento ou card do funil WhatsApp em locação, o estoque precisa ser rechecado no ato.
- **Como testar:**
  ```bash
  npx vitest run tests/stock.test.ts tests/rentals.test.ts tests/kitReservationAndReturn.test.ts tests/reservationsAndConversionGuards.test.ts tests/rentalAndPaymentGuards.test.ts tests/rentalRulesEffects.test.ts tests/advancedRentals.test.ts tests/scaleBenchmark.test.ts
  ```

---

### 4. Persistência, Backup, Restauração e Migrações
- **Arquivos para inspecionar:**
  - `src/shared/storage/safeLocalStorage.ts`
  - `src/modules/backup/backupCryptoAndZip.ts`, `backupStore.ts`, `restoreLock.ts`
  - `src/data/repository.ts`, `sqliteMigrationEngine.ts`, `relationalExtractor.ts`, `migrations.ts`, `schema.ts`, `dexieRepository.ts`, `electron/sqliteBridge.ts`
  - `src/modules/acesso/demoCleanup.ts`
  - `tests/fixtures/v1_0_0_migration_001.json`
- **O que verificar:**
  1. Integridade do ZIP (com e sem senha AES-256-GCM / PBKDF2 60k) e inclusão/restauração real dos anexos binários de contratos (`anexos-contratos/` ou `__zincContractAttachments`).
  2. Bloqueio de compatibilidade: backup gerado em `schemaVersion > ZINC_SCHEMA_VERSION` não pode ser restaurado em versão mais antiga do app.
  3. **Race condition na restauração:** confirmar que `setRestoreWriteLock(true)` impede que stores em memória sobrescrevam os dados restaurados antes do `reload`.
  4. Comportamento da migração `runSafeLocalStorageToDatabaseMigration` (snapshot prévio, paridade centavo-a-centavo + SHA-256, rollback automático em caso de falha e limpeza das chaves legadas).
  5. **Auditoria de `purgeAllDemoData()`:** confirmar que limpa dados demo (inclusive nas tabelas relacionais SQLite/Dexie) sem tocar em registros reais, vendas do PDV ou administrador atual.
- **Como testar:**
  ```bash
  npx vitest run tests/backupAndUpdates.test.ts tests/backupRestoreSafety.test.ts tests/storageSafetyAndAutoBackup.test.ts tests/migrationGate.test.ts tests/sqliteMigrationParity.test.ts tests/schema.test.ts tests/demoCleanupSafety.test.ts
  ```

---

### 5. Atualização assistida e instaladores Desktop (`.exe` / `.deb`)
- **Arquivos para inspecionar:**
  - `electron/main.ts` (`zinc:update:check`, `zinc:update:install`, cofre `secretsVault.ts`)
  - `src/modules/backup/githubUpdateService.ts`, `UpdateWizardModal.tsx`
  - `src/shared/utils/semver.ts` (`isRemoteVersionNewer`, `extractSha512FromBuilderYml`)
  - `package.json` (`build`), `electron-builder.yml`, `.github/workflows/build.yml`
- **O que verificar:**
  1. Comparação SemVer (`isRemoteVersionNewer`) usando `app.getVersion()`, sem falsos positivos ou loop de atualização.
  2. **Validação fail-closed de integridade:** se `expectedHash` (SHA-256 do GitHub ou SHA-512 do `latest.yml` / `latest-linux.yml`) estiver ausente ou divergir, o arquivo temporário deve ser removido e a execução cancelada.
  3. Fluxo offline (sem internet, retornando erro controlado antes do IPC Desktop) e tratamento real de erro caso `pkexec` no Linux seja cancelado ou falhe.
  4. Presença do pré-backup obrigatório antes do download/instalação no `UpdateWizardModal`.
- **Como testar:**
  - Conferir `semver.ts` e fallback offline via `tests/backupAndUpdates.test.ts` e `tests/sqliteMigrationParity.test.ts`; em dev, acionar modo teste `Simular 1.0.1` e validar barra de etapas e bloqueio quando hash está ausente.

---

### 6. Segurança do Electron, IPC, Senhas, Permissões e Central de Erros
- **Arquivos para inspecionar:**
  - `electron/main.ts`, `electron/preload.ts`, `electron/ipcSchemas.ts`, `electron/secretsVault.ts`
  - `src/modules/acesso/crypto.ts`, `accessStore.ts`, `permissions.ts`, `inactivity.ts`, `LoginOverlay.tsx`
  - `src/modules/relatorios/exportHelpers.ts` (`sanitizeSpreadsheetCell`)
  - `src/modules/erros/sanitizer.ts`, `reportBuilder.ts`
  - `server.ts` (CSRF, `Origin`, `HttpOnly` no endpoint `/api/whatsapp/*`)
- **O que verificar:**
  1. Flags do BrowserWindow (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`, bloqueio de `will-navigate` e `setWindowOpenHandler`, permissão negada por padrão) e CSP estrita (`style-src 'self' 'unsafe-inline'; font-src 'self' data:`).
  2. Validação Zod, whitelist `ALLOWED_REPO_CHANNELS` e aplicação uniforme de `assertAuthorizedSender(event)` em 100% dos `ipcMain.handle`.
  3. Força de senha/PIN (`PBKDF2-HMAC-SHA256` 100k iterações com comparação em tempo constante), bloqueio 5 tentativas/60s, trava do último admin e rotação da chave mestra.
  4. Proteção contra XSS, CSV/Formula Injection e vazamento de tokens/CPF nos relatórios da Central de Erros (`sanitizer.ts`) e cofre `safeStorage`.
- **Como testar:**
  ```bash
  npx vitest run tests/accessAndRules.test.ts tests/permissionsEnforcement.test.ts tests/auditAndSecurity.test.ts tests/securityAudit.test.ts tests/errorCenter.test.ts tests/whatsapp.test.ts tests/sqliteMigrationParity.test.ts tests/prompts25_27_31.test.ts
  ```

---

### 7. LGPD (Privacidade e Vitrine Pública)
- **Arquivos para inspecionar:**
  - `src/modules/clientes/customersStore.ts`, `CustomerModal.tsx`
  - `src/modules/kits_galeria/GalleryView.tsx`
  - `src/modules/whatsapp/whatsappProvider.ts`, `whatsappStore.ts`
  - `src/modules/vitrine/vitrineEngine.ts`
- **O que verificar:**
  1. Consentimento registrado e funcionalidade de exportação/anonimização (`anonymizeLgpd`), garantindo que cliente anonimizado não vaze em relatórios, fidelização, Pacote do Contador nem vitrine.
  2. Álbuns sem `autorizacaoUsoImagem` nunca entram na Vitrine pública (`buildVitrineSnapshot`).
  3. Arquivos públicos da Vitrine (`assets/vitrine-data.json`, `disponibilidade.json` e HTMLs) nunca incluem custo de compra, fornecedor, estoque exato nem nome/CPF de cliente.
- **Como testar:**
  ```bash
  npx vitest run tests/customers.test.ts tests/vitrine.test.ts tests/loyalty.test.ts tests/kitsGallery.test.ts
  ```

---

## Parte 2 — Painel de lacunas verificadas na revisão final

| ID | Gravidade | Onde / Arquivo | Situação verificada no código atual | Estado / Próxima ação |
|---|---|---|---|---|
| **OPEN-01** | **RESOLVIDO** | `src/data/sqliteMigrationEngine.ts`, `relationalExtractor.ts`, `electron/sqliteBridge.ts`, `dexieRepository.ts` | Migração segura `localStorage -> SQLite/Dexie` ativa no boot, sincronizando `module_snapshots` + 49 tabelas relacionais com snapshot preventivo, paridade 100% e rollback automático. | Concluído e testado em `tests/sqliteMigrationParity.test.ts`. |
| **OPEN-02** | **RESOLVIDO** | `electron/main.ts`, `electron/ipcSchemas.ts` | `assertAuthorizedSender(event)` aplicado de forma uniforme em 100% dos `ipcMain.handle` (`zinc:db:*`, `zinc:update:*`, `zinc:secrets:*`, `zinc:app:info`, etc.) com validação Zod. | Concluído e verificado por teste automatizado. *(Controle de papéis segue nos stores do renderer.)* |
| **OPEN-03** | **RESOLVIDO** | `electron/secretsVault.ts`, `electron/main.ts`, `src/modules/backup/backupStore.ts` | Token privado do GitHub armazenado no cofre nativo `electron.safeStorage` em `secrets.enc.json` (fail-closed, sem retorno em texto aberto ao renderer); WhatsApp Desktop usa `process.env`. | Concluído. |
| **OPEN-04** | **RESOLVIDO** | `index.html`, `src/main.tsx`, `electron/main.ts` | Google Fonts removido do `index.html`; fontes `@fontsource/*` embutidas no bundle e CSP travada (`style-src 'self' 'unsafe-inline'; font-src 'self' data:`). | Concluído. |
| **OPEN-05** | **PARCIALMENTE RESOLVIDO** | `src/modules/contratos/signedAttachmentStorage.ts`, `ContractPrintPreviewModal.tsx`, `src/modules/acesso/crypto.ts` | `readSignedAttachment` e `openOrDownloadSignedAttachment` agora verificam `expectedSha256` contra os bytes reais antes de abrir/baixar; hashing de senhas mantém `PBKDF2-HMAC-SHA256` (100k iterações) por compatibilidade Browser/Electron. | Proteção anti-adulteração de anexos concluída; migração eventual para `scrypt` fica opcional. |
| **OPEN-06** | **BAIXA/MÉDIA** | `src/modules/locacao/`, `orcamentos/QuotesView.tsx`, `whatsapp/`, `vitrine/vitrineEngine.ts` | Funcionalidades parciais vs Guia Mestre *(após entrega de Ajuda/Treinamento, troca/`F3`/`F6`/`Esc` no PDV, Agenda DnD e fotos de avaria na devolução)*: sem locação recorrente; sem PNG no WhatsApp; sem follow-up/motivos de perda avançados em Orçamentos; Vitrine "Publicar" gera apenas ZIP sem push GitHub/Cloudflare nem imagens WebP no HTML exportado. | Priorizar conforme demanda operacional da loja. |
| **OPEN-07** | **BAIXA/MÉDIA** | `package.json`, `.github/workflows/build.yml` | **9 vulnerabilidades transitivas** (`0` críticas, `1` alta, `8` moderadas) na toolchain de empacotamento (`electron-builder`/`electron-updater`/Vite); sem assinatura digital Authenticode/GPG nos instaladores; módulos do Guia ainda ausentes (Prompts 25, 27 e Etapa B/guia do 31). *(Benchmark 10k/20k/50k concluído em `tests/scaleBenchmark.test.ts`.)* | Atualizar toolchain quando houver major compatível e configurar certificados de release quando necessário. |

---

## Parte 3 — Quadro-modelo de parecer para o revisor preencher

| Área revisada | Gravidade (Alta / Média / Baixa) | Arquivo(s) analisado(s) | Achado / Evidência | Sugestão de correção | Status / Parecer |
|---|---|---|---|---|---|
| Dinheiro, centavos e Pacote do Contador | | | | | |
| Contratos, trava pós-assinatura e trava de saída | | | | | |
| Disponibilidade de estoque e atrasos | | | | | |
| Persistência, backup ZIP/AES e migrações | | | | | |
| Atualização assistida (`.exe` / `.deb`) e hashes | | | | | |
| Segurança Electron, IPC, senhas e erros | | | | | |
| LGPD, anonimização e Vitrine pública | | | | | |

---

## Parte 4 — Roteiro de teste manual de aceitação (para o dono/operador executar em linguagem simples)

Execute na sequência abaixo antes de colocar na operação real da loja:

1. **Primeiro uso limpo e senha:** Abra em *Administração > Importar/Exportar*, faça a **Limpeza de Demonstração** (confirme que pediu backup antes), recarregue o sistema e confirme que abre limpo sem dados falsos. Troque a senha do administrador e guarde a Chave Mestra baixada em `.txt`.
2. **Cadastro real de acervo e cliente:** Cadastre 1 produto com foto, valor único de locação, valor de reposição e 10 unidades; crie 1 kit com esse produto; cadastre 1 cliente com CEP e telefone válido.
3. **Orçamento e conversão:** Crie um orçamento com opção de 24h, gere a prévia com QR Pix do sinal, aprove e clique em **Virar locação**. Tente criar outra locação para o mesmo dia usando mais unidades do que existe no estoque e confira se o sistema explica o conflito e sugere similar.
4. **Contrato, pagamento do sinal e trava de saída:** Gere o contrato, assine na tela (ou anexe PDF), tente mudar um item depois de assinado (deve bloquear e pedir aditivo). Tente registrar a **Saída** pagando menos que o sinal mínimo (deve bloquear para atendente comum e só liberar se Administrador autorizar com motivo).
5. **Devolução com avaria, caixa e mês fechado:** Registre devolução com 1 peça quebrada e confira se gerou cobrança no Financeiro e enviou o item para manutenção no Estoque. Abra o **PDV**, faça 1 venda dividida (Pix + Dinheiro), faça 1 sangria e feche o caixa conferindo o valor esperado. Feche o mês em *Financeiro > Pacote do Contador*, gere o ZIP e tente alterar ou excluir qualquer lançamento daquele mês (deve bloquear).
6. **Backup, restauração e busca:** Exporte um backup com senha para uma pasta externa/pen drive, teste a busca global (`Ctrl+K`) e a consulta rápida (`F2`), simule um erro controlado ou abra a Central de Erros e confira se o relatório para copiar não expõe senhas nem tokens.

---

## Parte 5 — Perguntas que o revisor técnico deve responder ao final

1. Todos os cálculos de centavos, descontos, multas sem diária, caixa do PDV e **Pacote do Contador** batem exatamente entre telas, relatórios e arquivos exportados? Existe algum ponto com risco de arredondamento divergente?
2. O motor de disponibilidade de estoque (`rentalAvailabilityEngine.ts`) protege contra reservas simultâneas, devoluções atrasadas, folgas de higienização em horas, kits e opções expiradas? Qual é o risco de perda ou sobrescrita enquanto os dados estiverem em `localStorage`?
3. As travas de contrato assinado, saída na locação e fechamento contábil mensal podem ser contornadas pela interface ou pelos stores sem permissão e sem rastro na auditoria?
4. O backup completo (com anexos de contrato) e a restauração funcionam em um computador limpo sem perder dados nem deixar registros misturados em memória?
5. Quais canais IPC do Electron (`electron/main.ts`) e armazenamento de segredos precisam de correção imediata antes de distribuir instaladores para vários funcionários?
6. Considerando a memória disponível e o tamanho previsto do acervo da empresa, quantos registros estimados o formato atual em `localStorage` suporta antes de exigir a migração para SQLite?
7. Dos itens listados como falhas/lacunas abertas na Parte 2, quais são **bloqueadores de produção** (corrigir antes de usar) e quais podem ficar para versões seguintes?
