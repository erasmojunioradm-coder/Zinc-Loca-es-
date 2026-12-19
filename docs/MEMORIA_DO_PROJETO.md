# MEMÓRIA DO PROJETO — ZiNC (Decor & Festas)

> Atualizado em: Dezembro/2026 · Versão atual: **1.7.0** (lida de `package.json` via `src/version.ts`).

## 1. Arquitetura
- **Interface:** React 19 + TypeScript + Vite (`sourcemap: true`) + Tailwind CSS v4 + Zustand + Zod + Recharts + lucide-react + date-fns.
- **Modo duplo de dados (`src/data/repository.ts`):** IndexedDB (Dexie) no Preview; SQLite via IPC seguro no Desktop (Electron).
- **Central de Erros (`src/modules/erros/`):** ErrorBoundary raiz + por módulo, captura global, botão vermelho flutuante, modal paginado com relatório Markdown para IA, mascaramento de segredos e dados pessoais.
- **Acesso e Administração (`src/modules/acesso/`):** Login com bloqueio após 5 tentativas, hash salgado, assistente de primeiro uso (6 etapas), 6 papéis e matriz de permissões sensíveis (menu dinâmico), proteção do último Administrador, Regras da locação (valor único, atraso sem diária), modelos, auditoria e lixeira restaurável.
- **Catálogo (`src/modules/catalogo/`):** Categorias e subcategorias de fábrica editáveis, cadastro em abas, fotos múltiplas, importação em lote, variações, controle peça a peça com EAN-13/QR, similares e histórico.
- **Kits (Tema) e Galeria (`src/modules/kits_galeria/`):** Combos com economia automática, item limitante, expansão para separação, álbuns com autorização de imagem e vínculos para vitrine/orçamentos.
- **Estoque (`src/modules/estoque/`):** 8 abas + motor base de disponibilidade por data reutilizável pelo módulo de Locação.
- **Clientes (`src/modules/clientes/`):** Cadastro PF/PJ em abas, cliente rápido (5 segundos), validação CPF/CNPJ, busca de CEP (ViaCEP com fallback manual), detecção de duplicidade e mesclagem de fichas, checklist de documentos, pessoas autorizadas a retirar, marcador discreto de risco, aniversariantes, inativos, ranking VIP e LGPD (exportar/anonimizar).
- **Locação — o núcleo (`src/modules/locacao/`):** Motor unificado de disponibilidade por período com folgas de preparo/higienização e trava de devolução atrasada, precificação de valor único por locação (sem diária), multa de atraso com teto, assistente em 6 etapas + **Locação rápida balcão**, painel reutilizável **"Receber pagamento"** (Pix, dinheiro c/ troco, débito, crédito c/ parcelas e taxa líquida, transferência, crédito do cliente e dividido), saída/devolução com envio automático de avarias para manutenção e baixa de perdas, e **Consulta rápida (F2)** global integrada com resposta pronta para WhatsApp.

## 2. Status dos prompts
- **Design visual + Logo 3D dourado (Prompt 2):** ✅ Pronto e preservado.
- **Prompts 0 e 1 (Base técnica + 49 tabelas):** ✅ Concluídos.
- **Prompt 3 (Central de Erros):** ✅ Concluído (v1.1.0).
- **Prompt 4 (Acesso, Equipe, Administração e Configurações):** ✅ Concluído (v1.2.0).
- **Prompt 5 (Produtos e serviços):** ✅ Concluído (v1.3.0).
- **Prompt 6 (Kits / Tema e Galeria de fotos):** ✅ Concluído (v1.4.0).
- **Prompt 7 (Estoque):** ✅ Concluído (v1.5.0).
- **Prompt 8 (Clientes):** ✅ Concluído (v1.6.0).
- **Prompt 9 (Locação / Contrato: o núcleo):** ✅ Concluído (v1.7.0).
- **Próximo prompt:** **Prompt 10 — Contrato completo e assinatura**.

## 3. Como rodar
- `npm run dev` · `npm run test` · `npm run typecheck` · `npm run build`
