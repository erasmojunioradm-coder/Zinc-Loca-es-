# MEMÓRIA DO PROJETO — ZiNC (Decor & Festas)

> Atualizado em: Dezembro/2026 · Versão atual: **1.30.6** (lida de `package.json` via `src/version.ts`).

## 1. Arquitetura
- **Interface:** React 19 + TypeScript + Vite (`sourcemap: true`) + Tailwind CSS v4 + Zustand + Zod + Recharts + lucide-react + date-fns.
- **Modo duplo de dados (`src/data/repository.ts`):** IndexedDB (Dexie) no Preview; SQLite via IPC seguro no Desktop (Electron).
- **Central de Erros (`src/modules/erros/`):** ErrorBoundary raiz + por módulo, captura global, botão vermelho flutuante, modal paginado com relatório Markdown para IA, mascaramento de segredos e dados pessoais.
- **Acesso e Administração (`src/modules/acesso/`):** Login com bloqueio após 5 tentativas, hash salgado, assistente de primeiro uso (6 etapas), 6 papéis e matriz de permissões sensíveis (menu dinâmico), proteção do último Administrador, Regras da locação (valor único, atraso sem diária), modelos (incluindo os 4 modelos de contrato), auditoria e lixeira restaurável.
- **Catálogo (`src/modules/catalogo/`):** Categorias e subcategorias de fábrica editáveis, cadastro em abas, fotos múltiplas, importação em lote, variações, controle peça a peça com EAN-13/QR, similares e histórico.
- **Kits (Tema) e Galeria (`src/modules/kits_galeria/`):** Combos com economia automática, item limitante, expansão para separação, álbuns com autorização de imagem e vínculos para vitrine/orçamentos.
- **Estoque (`src/modules/estoque/`):** 8 abas + motor base de disponibilidade por data reutilizável pelo módulo de Locação.
- **Clientes (`src/modules/clientes/`):** Cadastro PF/PJ em abas, cliente rápido (5 segundos), validação CPF/CNPJ, busca de CEP (ViaCEP com fallback manual), detecção de duplicidade e mesclagem de fichas, checklist de documentos, pessoas autorizadas a retirar, marcador discreto de risco, aniversariantes, inativos, ranking VIP e LGPD (exportar/anonimizar).
- **Locação — o núcleo (`src/modules/locacao/`):** Motor unificado de disponibilidade por período com folgas de preparo/higienização e trava de devolução atrasada, precificação de valor único por locação (sem diária), multa de atraso com teto, assistente em 6 etapas + **Locação rápida balcão**, painel reutilizável **"Receber pagamento"**, saída/devolução com envio automático de avarias para manutenção e baixa de perdas, e **Consulta rápida (F2)** global integrada com WhatsApp.
- **Contrato completo e assinatura (`src/modules/contratos/`):** 4 modelos editáveis e versionados em português claro com 16 cláusulas numeradas e variáveis automáticas (`Administração > Modelos`), aviso jurídico fixo, anexos automáticos A–D, numeração `CTR-AAAA-NNNN`, 3 formas de assinatura (na tela com mouse/dedo, papel anexado ou PDF externo gov.br), selo SHA-256 síncrono com código de verificação, trava de edição pós-assinatura, alerta de adulteração externa e impressão A4 com rubricas e `Página X de Y`.
- **Locação avançada (`src/modules/locacao/advanced/`):** Termos aditivos (`ADT-AAAA-NNNN`) com versionamento do contrato assinado (`v2`, `v3`...), cálculo automático de prorrogação, opções com prazo, lista de espera com aviso WhatsApp, locais de evento com restrições e sugestão de equipe, simulador de cancelamento escalonado e tabela de danos com tolerância de quebra.
- **Orçamentos (`src/modules/orcamentos/`):** Propostas em 3 opções (Básico/Completo/Premium), PDF imprimível com Pix do sinal, opção de 24h e conversão em 1 clique para Locação checando disponibilidade.
- **PDV · Vendas (`src/modules/pdv/`):** Frente de caixa rápida com atalhos de teclado (F2/F4/F8/F9), abertura/fechamento de caixa, sangria/suprimento, Pix BR Code com CRC-16, pagamento dividido, cupom não fiscal 80mm, estorno devolvendo estoque e quitação de saldo de locação.
- **Central de WhatsApp (`src/modules/whatsapp/` + `server.ts`):** Arquitetura `ProvedorWhatsApp` com alternância entre `LinkWaMeProvider` (`wa.me`) e `OfficialCloudApiProvider` (Meta Cloud API via proxy `/api/whatsapp/*` com credenciais apenas no servidor), fila inteligente "Hoje", trava automática de horário de silêncio/limite diário/LGPD ("Não perturbe"), aba **Disparos** com histórico e fallback automático, funil Kanban que converte lead em locação, caderno de conversas, modelos Meta (`zinc_*`), automações e roteiro do dia da equipe.
- **Agenda (`src/modules/agenda/`):** Calendário sem rolagem em 5 visões (Mês, Semana, Dia, Lista e Quem faz o quê), 3 marcações por locação (retirada, evento e devolução prevista + atraso em vermelho), orçamentos em aberto, manutenções, bloqueios/compromissos manuais, feriados nacionais, alerta de sobrecarga diária, painel lateral com atalhos para locação/WhatsApp/Google Maps, impressão e exportação `.ics` (RFC 5545).
- **Etapas do dia (`src/modules/operacao/`):** Duas abas (**Roteiro do dia** com 11 etapas editáveis, tarefas reais dinâmicas, progresso %, alertas de atraso, justificativa ao pular, resumo PDF/WhatsApp e modo **Tela da equipe** para o depósito; **Quadro de operação** com 11 colunas de *A separar* a *Finalizado*, picking agrupado por local com código de barras/QR e falta com similar/WhatsApp, conferência em dupla, checklist/fotos de veículo e montagem, assinatura na tela, coleta rápida, fila de higienização integrada ao Estoque e desempenho por pessoa). Selo do menu lateral conectado às etapas pendentes de hoje.
- **Painel real, alertas e busca (`src/modules/painel/`):** KPIs reativos, gráficos **Locações por Mês** e **Produtos Mais Procurados** com dados reais, **Financeiro do Mês**, **Status da Operação** (verde/amarelo/vermelho), aba **Hoje** com atenção imediata, ocupação, peças na rua, mini-agenda e fila WhatsApp, selos dinâmicos no menu (**Locação**, **Etapas do dia** e **WhatsApp**), **Central de Alertas** no sino (filtros, marcar lida e preferências em Configurações) e **Busca Global (`Ctrl+K`)** agrupada por módulo, cliente, contrato, orçamento, produto/kit e peça respeitando permissões.
- **Financeiro (`src/modules/financeiro/`):** Resumo mensal (receitas, despesas, saldo, lucro, variação % e previsão 30 dias), **Contas a receber** ligadas a locações/aditivos/danos/PDV fiado/manuais com juros/multa em centavos sem diária, baixa parcial/total com comprovante, recibo PDF e cobrança WhatsApp; **Caução** (receber, devolver, reter com motivo); **Contas a pagar** com recorrência semanal/mensal e centros de custo; **Fornecedores** integrados ao Estoque; **Fluxo de caixa** previsto × realizado; **Metas & Cobrança** (previsão 90d e régua de inadimplência); **Caixas** (PDV + contas financeiras + conciliação + importador OFX/CSV); **Comissões**, **DRE simplificado** e **Pacote do Contador** (ZIP com CSV/XLSX/HTML, plano de contas configurável e fechamento mensal auditado).
- **Relatórios (`src/modules/relatorios/`):** 11 relatórios gerenciais sem rolagem externa (incluindo *Relatório Mensal do Dono 1 pág.*, *ROI por Peça* com sugestão de compra/descarte, *Taxa de Utilização & Parados* e *Avarias*), filtros por período (*Hoje/Semana/Mês/Ano/Personalizado*) com variação vs período anterior, gráficos adaptativos, tabelas paginadas e exportação em **PDF**, **Excel (`.xlsx` OOXML nativo)**, **CSV (UTF-8 BOM)**, **Impressão** e **WhatsApp do dono**.
- **Vitrine Site (`src/modules/vitrine/`):** Catálogo estático mobile-first gerado pelo ZiNC (rotas curtas `/produto/*`, `/kit/*`, `/categoria/*`, `/links`, `/galeria`, `/orcamento`, `/faq`), pré-visualização interativa em moldura de celular (390px) e computador, disponibilidade aproximada de 12 meses sem expor estoque exato/clientes/custos, pedido direto para o WhatsApp com `?origem=instagram`, OpenGraph 1200×630, QR Code SVG puro, gerador de legendas, editor por item/categoria e empacotamento ZIP gratuito para Cloudflare Pages / GitHub Pages.
- **Backup e Atualização Assistida (`src/modules/backup/` + `src/config/app.config.ts`):** Detecção automática de novas releases no GitHub (silenciosa se offline, frequência configurável e repositório público ou privado via token no cofre), Assistente de Atualização em 5 etapas (pré-verificação do PDV, backup ZIP obrigatório antes de baixar/instalar, checagem de `.exe`/`.deb` e validação de migração), backup completo com retenção das últimas `N` cópias, senha opcional **AES-256**, trava de versão de esquema para impedir abrir banco mais novo em app antigo, exportação/importação `.zip`/`.json` entre computadores e **Modo de Teste (`Simular 1.0.1`)**.
- **Empacotamento Desktop e SQLite Real (`electron/` + `electron-builder.yml` + `.github/workflows/build.yml`):** Banco SQLite nativo (`better-sqlite3`) 100% parametrizado com transações e auditoria, compilação CJS segura do processo principal (`scripts/build-electron.mjs`), ícones gerados em `build/`, fluxo automático no GitHub Actions gerando `ZiNC-Setup-*.exe`, `latest.yml` e `*.deb` somente após aprovação da trava de testes e migrações (`tests/fixtures/`), além de suporte opcional a assinatura digital e guias completos em `docs/`.

## 2. Status dos prompts
- **Design visual + Logo 3D dourado (Prompt 2):** ✅ Pronto e preservado (sidebar rolável e sem frase abaixo da logo).
- **Prompts 0 e 1 (Base técnica + 49 tabelas):** ✅ Concluídos.
- **Prompt 3 (Central de Erros):** ✅ Concluído (v1.1.0).
- **Prompt 4 (Acesso, Equipe, Administração e Configurações):** ✅ Concluído (v1.2.0).
- **Prompt 5 (Produtos e serviços):** ✅ Concluído (v1.3.0).
- **Prompt 6 (Kits / Tema e Galeria de fotos):** ✅ Concluído (v1.4.0).
- **Prompt 7 (Estoque):** ✅ Concluído (v1.5.0).
- **Prompt 8 (Clientes):** ✅ Concluído (v1.6.0).
- **Prompt 9 (Locação / Contrato: o núcleo):** ✅ Concluído (v1.7.0).
- **Prompt 10 (Contrato completo e assinatura):** ✅ Concluído (v1.8.0).
- **Prompt 11 (Locação avançada):** ✅ Concluído (v1.9.0).
- **Prompt 12 (Orçamentos):** ✅ Concluído (v1.10.0).
- **Prompt 13 (PDV · Vendas):** ✅ Concluído (v1.11.0).
- **Prompt 14 (Central de WhatsApp):** ✅ Concluído (v1.12.0).
- **Fase 3 — Atendimento:** ✅ **100% CONCLUÍDA!**
- **Prompt 15 (Agenda):** ✅ Concluído (v1.13.0).
- **Prompt 16 (Etapas do dia):** ✅ Concluído (v1.14.0).
- **Prompt 17 (Painel com dados reais, alertas e busca global):** ✅ Concluído (v1.15.0).
- **Fase 4 — Operação e rotina:** ✅ **100% CONCLUÍDA!**
- **Prompt 18 (Financeiro):** ✅ Concluído (v1.16.0 / v1.16.1).
- **Prompt 19 (Relatórios):** ✅ Concluído (v1.17.0).
- **Prompt 20 (Vitrine Site / Catálogo online):** ✅ Concluído (v1.18.0).
- **Fase 5 — Dinheiro e vitrine:** ✅ **100% CONCLUÍDA!**
- **Prompt 21 (Backup e atualização assistida pelo GitHub):** ✅ Concluído (v1.19.0).
- **Prompt 22 (Instaladores .exe e .deb automáticos no GitHub + trava de testes):** ✅ Concluído (v1.20.0).
- **Prompt 23 (Auditoria de Segurança, Hacker Ético, Limpeza de Demonstração e Qualidade Final):** ✅ Concluído (v1.21.0) — Relatório oficial em `docs/RELATORIO_DE_SEGURANCA.md`.
- **Fase 6 — Proteção e entrega:** ✅ **100% CONCLUÍDA!**
- **Prompt 24 (Calculadora de Eventos):** ✅ Concluído (v1.22.0) — Módulo `src/modules/calculadora/` integrado ao catálogo, estoque, orçamentos e WhatsApp.
- **Prompt 25 (Checklists & Portal do Cliente):** ✅ Concluído (v1.23.0) — Módulo `src/modules/checklists/` com conferência em 4 fases, portal HTML autossuficiente e modelos editáveis.
- **Prompt 26 (Simulador de Lucro & Precificação):** ✅ Concluído (v1.24.0) — Módulo `src/modules/precificacao/` com margem real, ponto de equilíbrio, gráfico e comparativo de taxas.
- **Prompt 27 (Rotas & Romaneio de Entregas/Coletas):** ✅ Concluído (v1.25.0) — Módulo `src/modules/logistica/` com roteiro reordenável, carga consolidada, alerta de sobrecarga, romaneio HTML/PDF, WhatsApp com Google Maps e frota.
- **Prompt 28 (Financeiro Avançado: Metas, Previsão 90d & Inadimplência):** ✅ Concluído (v1.26.0) — Aba `Metas & Cobrança` em `src/modules/financeiro/` com meta mensal, ritmo diário, previsão 30/60/90 dias, régua de inadimplência, cobrança WhatsApp, CSV seguro e recorrências em 1 clique.
- **Prompt 29 (Compras & Reposição de Estoque):** ✅ Concluído (v1.27.0) — Módulo `src/modules/compras/` com sugestões priorizadas, pedidos `CMP-AAAA-NNNN`, recebimento real no estoque, lançamento em Contas a pagar, WhatsApp, PDF e CSV seguro.
- **Prompt 30 (Pós-Evento, NPS & Fidelização de Clientes):** ✅ Concluído (v1.28.0) — Módulo `src/modules/fidelizacao/` com NPS pós-evento, cashback automático, níveis VIP, reativação LGPD, cupons, PDF/HTML e CSV seguro.
- **Prompt 31 (WhatsApp API Oficial & Disparo Automatizado):** ✅ Concluído (v1.29.0) — Proxy `/api/whatsapp/*` em `server.ts`, `OfficialCloudApiProvider`, travas LGPD/horário/limite diário, aba `Disparos` e fallback `wa.me`.
- **Prompt 32 (Pacote do Contador & Fechamento Mensal):** ✅ Concluído (v1.30.0) — Aba `Pacote do Contador` no `Financeiro` com batimento em centavos, pacote ZIP (CSV/XLSX/HTML 1 pág.), plano de contas configurável e fechamento mensal com reabertura auditada.
- **Fase 7 — Melhorias e integrações avançadas:** ✅ **Concluída até o Prompt 32** (pronta para novos módulos sob demanda).

## 3. Como rodar
- `npm run dev` · `npm run test` · `npm run typecheck` · `npm run build`

## 4. Processo de lançar nova versão (referência para o Prompt 22 e uso diário)
1. Garantir todos os testes passando (`npm test`) e build limpo (`npm run build` / `npm run typecheck`).
2. Atualizar o número da versão em `package.json`, adicionar as mudanças em `CHANGELOG.md` e resumir em português simples no `RELEASE_NOTES.md`.
3. Se houver alteração de tabelas, incrementar a migração SQLite em `src/data/migrations.ts` (o sistema impede versões antigas do ZiNC de abrirem backups com migração mais nova).
4. Criar a tag Git (`git tag vX.Y.Z`) e enviar para o GitHub (`git push origin main --tags`).
5. O fluxo automático do GitHub (configurado no Prompt 22) compila os instaladores `.exe` e `.deb` e publica o **Release** com o texto do `RELEASE_NOTES.md`.
6. Nos computadores da loja, o ZiNC detecta a versão no Painel/Sino, cria um backup ZIP verificado e guia a atualização com segurança.
