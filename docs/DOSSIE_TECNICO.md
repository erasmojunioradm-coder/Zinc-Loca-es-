# DOSSIÊ TÉCNICO — ZiNC Decor & Festas (`v1.30.8`)

> **Destinatário:** Programador / Revisor Técnico Independente  
> **Data de referência:** 24 de Dezembro de 2026  
> **Versão atual:** `1.30.8` (`package.json`) · **Esquema de banco/backup:** `ZINC_SCHEMA_VERSION = 3` (`src/version.ts`)

Este dossiê descreve exatamente **como o ZiNC funciona no código atual**, sem ocultar débitos técnicos, decisões temporárias ou falhas conhecidas em aberto. Use-o em conjunto com `docs/ROTEIRO_REVISAO_PROFISSIONAL.md` e `docs/RELATORIO_DE_SEGURANCA.md`.

---

## 1. Visão geral da arquitetura

O **ZiNC Decor & Festas** é uma aplicação desktop/web **Local-First** voltada a locadoras de móveis e artigos de festa no Brasil:

- **Interface (Renderer):** React 19 + TypeScript + Vite 8 + Tailwind CSS v4 + Zustand 5 + Zod 4 + Recharts + Lucide Icons, com famílias tipográficas embarcadas offline via `@fontsource/*`.
- **Processo Desktop (`electron/`):** Electron 45 compilado em CommonJS (`dist-electron/*.cjs`) via `scripts/build-electron.mjs`, expondo uma ponte restrita (`window.zincDesktop`) via `contextBridge` (`electron/preload.ts`) e cofre nativo `electron.safeStorage` (`electron/secretsVault.ts`).
- **Servidor Web opcional (`server.ts`):** Express 4 + `vite.middlewares` (dev) ou estático (`dist/` em produção), necessário apenas para rodar em navegador fora do Electron ou atuar como proxy/webhook seguro da **WhatsApp Cloud API (Etapas A e B)** (`/api/whatsapp/status`, `/api/whatsapp/send`, `/api/whatsapp/webhook` e `/api/whatsapp/inbox`).
- **Arquitetura de persistência real (SQLite / IndexedDB com migração automática segura):**
  - **Onde persiste hoje em produção:** Na inicialização (`runSafeLocalStorageToDatabaseMigration` em `src/data/sqliteMigrationEngine.ts`), eventuais dados legados de `localStorage` (`zinc_*`) passam por backup preventivo automático, gravação transacional em `SqliteIpcRepository` (`better-sqlite3` no Electron) ou `DexieRepository` (IndexedDB no navegador) com sincronização de `module_snapshots` + **49 tabelas relacionais** (`ZINC_TABLES`) via `src/data/relationalExtractor.ts` e conferência rigorosa de **paridade 100%** (contagens, somas em centavos e SHA-256) com *rollback* automático em caso de erro. Após verificado, o sistema ativa o runtime de banco (`activateDatabaseRuntime`) em `safeLocalStorage.ts` e remove as chaves operacionais legadas do `localStorage`.
  - **Arquivos binários fora dos snapshots:** anexos externos de contratos assinados (`.pdf`, `.png`, `.jpg`, `.jpeg`, `.webp`, até 15 MB) são gravados em disco no diretório `userData/contratos-assinados/` no Electron (via IPC) ou no IndexedDB `zinc_signed_attachments_v1` no navegador (`src/modules/contratos/signedAttachmentStorage.ts`), com conferência de SHA-256 na leitura e antes de abrir ou baixar.

---

## 2. Mapa das pastas e arquivos principais

```text
/
├── package.json                          # Versão oficial, scripts, deps e config electron-builder
├── electron-builder.yml                  # Espelho de empacotamento NSIS (.exe) e .deb (Linux)
├── server.ts                             # Express (dev/web) + proxy seguro Meta WhatsApp API
├── index.html                            # Entrada HTML 100% offline (fontes @fontsource em src/main.tsx)
├── RELEASE_NOTES.md / CHANGELOG.md       # Notas de lançamento lidas no release do GitHub
│
├── electron/
│   ├── main.ts                           # Janela frameless, CSP estrita, logs rotativos, assertAuthorizedSender, updater fail-closed
│   ├── preload.ts                        # contextBridge -> window.zincDesktop
│   ├── ipcSchemas.ts                     # Schemas Zod e whitelist ALLOWED_REPO_CHANNELS (18 canais)
│   ├── secretsVault.ts                   # Cofre seguro fail-closed respaldado por electron.safeStorage
│   └── sqliteBridge.ts                   # SqliteDatabaseManager (better-sqlite3, WAL, module_snapshots, 49 tabelas)
│
├── scripts/
│   ├── build-electron.mjs                # Compila electron/*.ts para dist-electron/*.cjs
│   └── ensure-icons.mjs                  # Gera/valida ícones em build/ para empacotamento
│
├── .github/workflows/
│   └── build.yml                         # CI/CD: typecheck + lint + vitest + build -> .exe + .deb + Release
│
├── src/
│   ├── App.tsx                           # Shell principal, Ctrl+K global, rotas, bloqueio de inatividade
│   ├── version.ts                        # ZINC_VERSION (de package.json) e ZINC_SCHEMA_VERSION = 3
│   ├── config/app.config.ts              # Repositório GitHub padrão do atualizador
│   ├── design/tokens.ts                  # Menu lateral, rotas e tokens visuais
│   ├── data/
│   │   ├── repository.ts                 # Seletor Desktop (SQLite IPC) vs Browser (Dexie IndexedDB)
│   │   ├── schema.ts                     # DDL SQLite / tabelas previstas (ZINC_TABLES, 49 tabelas)
│   │   ├── migrations.ts                 # Migrações transacionais (001, 002 e 003_persistencia_sql_completa)
│   │   ├── sqliteMigrationEngine.ts      # Migração segura localStorage -> SQLite/Dexie com paridade e rollback
│   │   ├── relationalExtractor.ts        # Sincronização relacional das 49 tabelas e limpeza demo
│   │   ├── sqliteIpcRepository.ts        # Cliente IPC no renderer
│   │   └── dexieRepository.ts            # Implementação IndexedDB
│   ├── shared/
│   │   ├── storage/safeLocalStorage.ts   # Runtime SQLite/Dexie + fallback localStorage com detecção de corrupção
│   │   └── utils/
│   │       ├── money.ts                  # Toda matemática em centavos inteiros (roundHalfUp, rateio, parcelas)
│   │       ├── dates.ts                  # Datas locais YYYY-MM-DD, diffDaysLocal, parseLocalDateToUtcMs
│   │       ├── pix.ts                    # Gerador EMVCo BR Code Pix com CRC-16/CCITT
│   │       ├── codes.ts                  # IDs, códigos internos e dígito verificador EAN-13
│   │       ├── masks.ts / validators.ts  # CPF, CNPJ, telefone e validações de entrada
│   │       └── semver.ts                 # Comparação estrita SemVer vX.Y.Z para atualizações
│   └── modules/
│       ├── acesso/                       # Auth PBKDF2-HMAC-SHA256, 6 papéis, wizard, regras, demoCleanup.ts
│       ├── catalogo/                     # Produtos, serviços, variações, câmera, lote de fotos, QR/EAN-13
│       ├── kits_galeria/                 # Combos com economia automática e álbuns LGPD
│       ├── estoque/                      # Inventário cíclico, manutenção/higienização, terceiros, disponibilidade
│       ├── clientes/                     # PF/PJ, ViaCEP, duplicados, autorizados, risco e anonimização LGPD
│       ├── locacao/                      # Núcleo + NewRentalWizard + RentalOperationsModal + locks Tarefa 32
│       │   └── advanced/                 # Aditivos ADT-*, opções 24h, lista de espera, cancelamento e danos
│       ├── contratos/                    # 4 modelos, 16 cláusulas, Anexos A–D, SignaturePad, SHA-256, anexos
│       ├── orcamentos/                   # Propostas em 3 faixas, Pix sinal, opção 24h, conversão 1 clique
│       ├── pdv/                          # Frente de caixa, F2/F3/F4/F6/F8/F9/Esc, PIN, troca de item e estorno
│       ├── whatsapp/                     # ProvedorWhatsApp (wa.me + Meta Cloud API Etapas A e B, Caixa de entrada, funil, fila)
│       ├── agenda/                       # 5 visões, drag-and-drop com validação de estoque, feriados, .ics
│       ├── operacao/                     # Roteiro do dia (11 etapas), Quadro Kanban (11 colunas), picking/QR
│       ├── painel/                       # Métricas e gráficos reativos + Busca Global otimizada + sino de alertas
│       ├── assistente/                   # Assistente Offline: previsão 8–12 sem., curva ABC, simulador E se (Prompt 27)
│       ├── ajuda/                        # Central de Ajuda Offline (33 artigos), checklist e Modo Treinamento (Prompt 29)
│       ├── financeiro/                   # Receber/pagar, caução, caixas, OFX/CSV, DRE, Pacote do Contador + lock Tarefa 31
│       ├── relatorios/                   # 11 relatórios + XLSX OOXML nativo + CSV protegido contra formula injection
│       ├── vitrine/                      # Gerador de catálogo estático mobile-first + preview + ZIP
│       ├── backup/                       # Backup ZIP, AES-256-GCM, restoreLock.ts, GitHub Update Wizard
│       ├── erros/                        # ErrorBoundary, captura global e relatório sanitizado para IA
│       ├── calculadora/                  # Calculadora de evento (Prompt 24)
│       ├── salao2d/                      # Editor interativo de Layout do Salão 2D em escala (Prompt 25)
│       ├── fidelizacao/                  # Pós-evento NPS, cashback, indicação e cupons (Prompt 26)
│       ├── checklists/                   # Módulo extra fora do Guia: conferência e portal HTML
│       ├── precificacao/                 # Módulo extra fora do Guia: simulador de lucro e ponto de equilíbrio
│       ├── logistica/                    # Módulo extra fora do Guia: rotas, frota e romaneio
│       └── compras/                      # Módulo extra fora do Guia: pedidos CMP-* e entrada no estoque
│
└── tests/                                # 58 arquivos Vitest (336 testes automatizados, incl. escala 10k/50k)
    └── fixtures/v1_0_0_migration_001.json
```

---

## 3. Como rodar em desenvolvimento, testar e gerar instaladores

### 3.1 Desenvolvimento (Preview Web / Express)
```bash
npm install --legacy-peer-deps
npm run dev
```
- O servidor Express sobe na porta `3000` (`http://localhost:3000`) com Vite em middleware.

### 3.2 Verificação de tipos, lint e testes automatizados
```bash
npm run typecheck      # tsc --noEmit && tsc -p tsconfig.electron.json --noEmit
npm run lint           # Mesmo check estrito de TypeScript no renderer + main/preload
npm test               # npx vitest run (executa os 58 arquivos / 336 testes)
```

### 3.3 Build de produção e geração de instaladores Desktop
```bash
npm run build          # Gera dist/ (Vite) e dist-electron/*.cjs (esbuild/tsc electron)
npm run dist:dir       # Gera pasta empacotada unpacked em release/ (para teste rápido local)
npm run dist           # Gera instaladores finais sem publicar:
                       #   - Windows: release/ZiNC-Setup-<versao>.exe (NSIS x64)
                       #   - Linux:   release/zinc-decor-festas_<versao>_amd64.deb
```
- **CI/CD oficial (`.github/workflows/build.yml`):** dispara ao enviar uma tag `v*` (ou manualmente via `workflow_dispatch`), exige aprovação prévia de `typecheck`, `lint`, `test` e `build`, gera os ícones em `build/` e publica `.exe`, `latest.yml` e `.deb` na Release do GitHub com o conteúdo de `RELEASE_NOTES.md`.

---

## 4. Como funciona o banco de demonstração e a limpeza ("Começar do zero")

1. **Dados iniciais de fábrica (`demonstracao: true` ou IDs fixos):**
   - Cada módulo possui `defaults.ts` com registros de exemplo marcados ou catalogados (`DEFAULT_CUSTOMERS`, `DEFAULT_CATALOG`, `DEFAULT_RENTALS`, `DEFAULT_QUOTES`, `DEFAULT_RECEIVABLES`, `DEFAULT_PAYABLES`, etc.).
   - Ao abrir sem chaves pré-existentes no `localStorage`, cada store carrega seus dados de demonstração para que o usuário veja o sistema populado imediatamente no primeiro contato.
2. **Assistente de Primeiro Uso (`src/modules/acesso/FirstRunWizardModal.tsx`):**
   - Quando a empresa opta por **Começar do zero**, é acionado `purgeAllDemoData()` (`src/modules/acesso/demoCleanup.ts`).
   - Também fica disponível manualmente em **Administração > Importar/Exportar > Limpeza de Demonstração**.
3. **Garantias e comportamento de `purgeAllDemoData()` (`demoCleanup.ts`):**
   - **Backup prévio obrigatório:** chama `useBackupStore.getState().createFullBackup({ reason: 'pre_limpeza' })` e confirma persistência antes de apagar qualquer registro; se falhar, aborta sem alterações.
   - Remove apenas registros com `demonstracao: true` ou pertencentes às listas de IDs demo originais (e invoca `getRepository().clearDemoRecords()` no SQLite/Dexie).
   - **Preserva** clientes/produtos/locações reais cadastrados pelo usuário, vendas do PDV, compras, logística, fechamentos contábeis, cupons/regras de fidelização, modelos de contrato, dados da empresa, regras e o administrador atual.

---

## 5. Decisões de projeto e por quê

1. **Precificação por valor único (NUNCA por diária):**
   - Regra central do negócio de decoração brasileira: o preço cobrado ao cliente é o valor único do evento no contrato; não existe cálculo automático de multiplicação por número de dias nem no aluguel nem na multa de atraso (multa segue carência + valor fixo ou `%` com teto em `rentalRules`).
2. **Aritmética estritamente em centavos inteiros (`Cents`):**
   - Todos os valores financeiros circulam como inteiros (`number` representando centavos) em `src/shared/utils/money.ts` (`roundHalfUp`, `multiplyCents`, `splitInstallmentsCents`), eliminando erros binários de ponto flutuante em descontos, taxas de cartão, rateios e no batimento do Pacote do Contador.
3. **Trava dupla no ciclo de locação:**
   - **Disponibilidade (`rentalAvailabilityEngine.ts`):** bloqueia peças do início (`retirada - folga preparo`) até `devolução + folga higienização` em horas, considerando devoluções atrasadas que ainda ocupam estoque físico.
   - **Competência contábil e saída (`closedMonthLock.test.ts` + `checkoutLocks.test.ts`):** meses fechados travam mutações em 5 stores (`financeiro`, `pdv`, `locacao`, `orcamentos`, `compras`), e a saída física na locação exige contrato assinado + sinal mínimo atingido (salvo exceção exclusiva de Administrador registrada em auditoria).
4. **WhatsApp seguro sem automação pirata:**
   - Adotou-se a abstração `ProvedorWhatsApp` (`src/modules/whatsapp/whatsappProvider.ts`) alternando entre links oficiais `wa.me` e a **Cloud API oficial da Meta (Etapa A)** via servidor/IPC com fallback automático para `wa.me`, evitando bibliotecas que emulam WhatsApp Web e geram banimento do número da loja.
5. **Persistência unificada em SQLite/Dexie com migração automática segura:**
   - O runtime em `safeLocalStorage.ts` é hidratado a partir de `module_snapshots` e sincronizado com as 49 tabelas relacionais de `ZINC_TABLES` (`sqliteMigrationEngine.ts` + `relationalExtractor.ts`), mantendo paridade 100% verificada em testes (`tests/sqliteMigrationParity.test.ts`) e preservando o fallback síncrono em memória para a suíte Vitest.

---

## 6. Limitações e falhas conhecidas ainda abertas (Estado real em `v1.30.8`)

> **Transparência obrigatória para o revisor e para o contratante:** os pontos abaixo existem no código atual e precisam ser considerados no parecer técnico.

### 6.1 Segurança, Electron e Persistência (Endurecidos vs. Pendentes)
1. **Já endurecido na auditoria final (`OPEN-01` a `OPEN-05`):**
   - Persistência migrada com paridade e rollback para SQLite (`better-sqlite3`) no Desktop e Dexie (IndexedDB) no navegador.
   - `assertAuthorizedSender(event)` aplicado em **100% dos `ipcMain.handle`** (`electron/main.ts`).
   - Cofre `SecretsVaultManager` (`electron/secretsVault.ts`) via `electron.safeStorage` em modo fail-closed.
   - Fontes `@fontsource/*` embarcadas offline e CSP estrita (`style-src 'self' 'unsafe-inline'; font-src 'self' data:`).
   - Conferência de `expectedSha256` aplicada na leitura/abertura de anexos de contratos assinados (`signedAttachmentStorage.ts`).
2. **Hash de senhas em `PBKDF2-HMAC-SHA256` (100k iterações) em vez de `scrypt`:** mecanismo criptograficamente sólido (`src/modules/acesso/crypto.ts`), mantido para portabilidade entre Web Crypto e Electron.
3. **Dependências (`npm audit`):** restam **9 alertas transitivos** (`0` críticos, **1 alto** e **8 moderados**) na cadeia de empacotamento/desenvolvimento (`electron-builder`/`electron-updater`/Vite) aguardando atualização upstream compatível.
4. **Assinatura digital dos binários:** o workflow publica `.exe` e `.deb` sem certificado Authenticode/GPG ativo (`docs/ASSINATURA_DIGITAL_WINDOWS.md`).

### 6.2 Funcionalidades parciais frente ao Guia Mestre
1. **Concluídos recentemente sobre a base SQLite estável (`v1.30.8`):**
   - **Prompt 25:** Editor 2D interativo de Layout do Salão (`src/modules/salao2d/`).
   - **Prompt 27:** Assistente inteligente offline com previsão sazonal 8–12 semanas, curva ABC e simulador "E se" (`src/modules/assistente/`).
   - **Prompt 31 (Etapa B + Guia):** Webhook Meta com validação HMAC-SHA256 (`X-Hub-Signature-256`), endpoint autenticado `/api/whatsapp/inbox`, aba `Caixa de entrada` e guia `docs/COMO_LIGAR_WHATSAPP_API.md`.
2. **Parciais que merecem atenção do revisor:**
   - **Locação (`Prompt 9–11`):** comparativo de fotos de avaria na devolução implementado (`RentalOperationsModal.tsx`), mas ainda falta locação recorrente automática e PDF dedicado apenas de avarias; impressão de contratos usa `window.print()` e falta rechecagem periódica do `fileSha256` de anexos já gravados em disco.
   - **Orçamentos (`Prompt 12`):** faltam indicadores por atendente, motivos de perda detalhados e injeção automática de follow-ups vencendo na fila `WhatsApp > Hoje`.
   - **WhatsApp (`Prompt 14`):** falta geração de cartão-resumo em PNG e pasta `Envios/` por cliente.
   - **Vitrine (`Prompt 20`):** *"Publicar agora"* apenas empacota ZIP localmente (não envia via API GitHub/Cloudflare); os HTMLs estáticos gerados não otimizam fotos em WebP e `orcamento/index.html` exportado não contém o formulário completo.
   - **Fidelização (`Prompt 26`):** cupons funcionam na Locação, mas faltam no PDV, limite de uso por cliente, código automático de indicação ao fechar 1ª locação e link configurável do Google Avaliações.

---

## 7. Backup e Atualização Assistida (`src/modules/backup/` e `electron/main.ts`)

1. **Estrutura do Backup (`backupCryptoAndZip.ts` + `backupStore.ts`):**
   - Captura todas as chaves `zinc_*` conhecidas (`COLLECTED_KEYS`) e grava em JSON envelopado (`zinc-backup-v1`) dentro de um arquivo `.zip` não comprimido (`STORE`), contendo metadados de versão (`zincVersion`, `schemaVersion`, SHA-256 prefixo).
   - **Com senha:** cifra o envelope com **AES-256-GCM** derivado via **PBKDF2-SHA256 (60.000 iterações)** com sal aleatório (16 bytes) e IV (12 bytes), embutindo os anexos binários de contratos em `__zincContractAttachments` dentro do payload cifrado.
   - **Sem senha:** grava os anexos físicos em `anexos-contratos/` dentro do `.zip`.
   - **Pasta extra / Retenção:** copia o `.zip` via IPC (`zinc:backup:saveExtraFolder`) para pen drive/pasta sincronizada, aplicando retenção configurável (`maxKeepCount`, padrão 15) e alerta após 7 dias sem backup.
   - **Restauração segura:** exige backup prévio obrigatório (`pre_restauracao`), valida `schemaVersion <= ZINC_SCHEMA_VERSION` (impede abrir banco mais novo em app antigo) e ativa `setRestoreWriteLock(true)` (`restoreLock.ts`) até recarregar a página para impedir que stores antigos em memória sobrescrevam os dados recém-restaurados.
2. **Atualização Assistida (`githubUpdateService.ts` + `UpdateWizardModal.tsx` + `electron/main.ts`):**
   - Consulta a última Release do GitHub (`erasmojunioradm-coder/Zinc-Loca-es-`) comparando SemVer contra `app.getVersion()`.
   - **Assistente em 5 etapas:** verifica pendências (caixa aberto/formulários) → cria e valida backup ZIP completo → baixa o instalador verificando **SHA-256** (digest da API do GitHub) ou **SHA-512** (`latest.yml`) em modo **fail-closed** (exclui e aborta se o hash faltar ou divergir) → instala:
     - **Linux (`.deb`):** executa `pkexec dpkg -i <arquivo>.deb` e reinicia via `app.relaunch()` + `app.exit(0)`.
     - **Windows (`.exe`):** tenta `electron-updater` (`checkForUpdates` + `downloadUpdate` + `quitAndInstall`) e, em caso de indisponibilidade, faz download direto verificado do `ZiNC-Setup-*.exe` executando com `/S` e `app.quit()`.

---

## 8. Dependências e Licenças (`package.json`)

| Pacote | Versão (`package.json`) | Finalidade | Licença |
|---|---|---|---|
| `react` / `react-dom` / `react-is` | `^19.0.1` | Interface do usuário | MIT |
| `zustand` | `^5.1.0` | Gerenciamento de estado dos módulos | MIT |
| `zod` | `^4.6.7` | Validação de payloads IPC e configurações | MIT |
| `better-sqlite3` | `^13.2.0` | Engine SQLite nativa no Electron (CJS) | MIT |
| `dexie` | `^4.4.7` | Wrapper IndexedDB para Preview/anexos | Apache-2.0 |
| `express` | `^4.21.2` | Servidor web opcional e proxy WhatsApp API | MIT |
| `date-fns` | `^4.4.0` | Utilitários de data | MIT |
| `recharts` | `^3.11.3` | Gráficos no Painel e Relatórios | MIT |
| `lucide-react` | `^0.546.0` | Biblioteca de ícones offline | ISC |
| `qrcode` | `^1.5.4` | Geração auxiliar de QR Codes | MIT |
| `dotenv` | `^17.2.3` | Variáveis de ambiente em `server.ts` | BSD-2-Clause |
| `@google/genai` | `^2.4.0` | Presente no `package.json` base (não utilizado em chamadas de negócio offline) | Apache-2.0 |
| `electron` / `electron-builder` / `electron-updater` | `^45.8.2` / `^26.18.0` / `^6.8.11` | Shell Desktop, empacotamento e auto-update | MIT |
| `vite` / `vitest` / `esbuild` / `tsx` / `typescript` | `^8.3.0` / `^5.1.2` / `^0.28.0` / `^4.21.0` / `^7.0.2` | Build, testes e toolchain TypeScript | MIT |
| `tailwindcss` / `@tailwindcss/vite` / `autoprefixer` | `^4.3.3` / `^10.4.21` | Estilização utility-first | MIT |

> **Observação ao revisor sobre `@google/genai`:** verificar se o pacote permanece apenas como resíduo do template base no `package.json` e recomendar remoção caso não haja uso futuro planejado no ZiNC.
