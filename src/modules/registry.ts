/**
 * Registro central dos módulos de negócio do ZiNC (src/modules/<modulo>).
 * Cada módulo seguinte (Prompts 3 a 23) adicionará suas pastas aqui:
 * tipos, serviços, repositórios e componentes.
 */
export const PLANNED_MODULES = [
  { id: 'erros', name: 'Central de Erros', prompt: 3, status: 'pronto' },
  { id: 'acesso', name: 'Acesso, Equipe, Administração e Configurações', prompt: 4, status: 'pronto' },
  { id: 'catalogo', name: 'Produtos e serviços', prompt: 5, status: 'pronto' },
  { id: 'kits_galeria', name: 'Kits (Tema) e Galeria de fotos', prompt: 6, status: 'pronto' },
  { id: 'estoque', name: 'Estoque', prompt: 7, status: 'pronto' },
  { id: 'clientes', name: 'Clientes', prompt: 8, status: 'pronto' },
  { id: 'locacao', name: 'Locação (Contrato)', prompt: 9, status: 'pronto' },
  { id: 'contratos', name: 'Contrato completo e assinatura', prompt: 10, status: 'pronto' },
  { id: 'orcamentos', name: 'Orçamentos', prompt: 12, status: 'pronto' },
  { id: 'pdv', name: 'PDV · Vendas', prompt: 13, status: 'pronto' },
  { id: 'whatsapp', name: 'Central de WhatsApp', prompt: 14, status: 'pronto' },
  { id: 'agenda', name: 'Agenda', prompt: 15, status: 'pronto' },
  { id: 'operacao', name: 'Etapas do dia', prompt: 16, status: 'pronto' },
  { id: 'painel', name: 'Painel com dados reais e busca', prompt: 17, status: 'pronto' },
  { id: 'financeiro', name: 'Financeiro', prompt: 18, status: 'pronto' },
  { id: 'relatorios', name: 'Relatórios', prompt: 19, status: 'pronto' },
  { id: 'vitrine', name: 'Vitrine Site (Catálogo)', prompt: 20, status: 'pronto' },
  { id: 'backup', name: 'Backup e atualização assistida', prompt: 21, status: 'pronto' },
  { id: 'instaladores', name: 'Instaladores automáticos (.exe e .deb) + SQLite Desktop', prompt: 22, status: 'pronto' },
  { id: 'calculadora', name: 'Calculadora de Eventos', prompt: 24, status: 'pronto' },
  { id: 'checklists', name: 'Checklists & Portal do Cliente', prompt: 25, status: 'pronto' },
  { id: 'precificacao', name: 'Simulador de Lucro & Precificação', prompt: 26, status: 'pronto' },
  { id: 'logistica', name: 'Rotas & Romaneio de Entregas/Coletas', prompt: 27, status: 'pronto' },
  { id: 'financeiro_avancado', name: 'Financeiro Avançado: Metas, Previsão 90d & Inadimplência', prompt: 28, status: 'pronto' },
  { id: 'compras', name: 'Compras & Reposição de Estoque', prompt: 29, status: 'pronto' },
  { id: 'fidelizacao', name: 'Pós-Evento, NPS & Fidelização de Clientes', prompt: 30, status: 'pronto' },
  { id: 'whatsapp_api_oficial', name: 'WhatsApp API Oficial & Disparo Automatizado', prompt: 31, status: 'pronto' },
  { id: 'pacote_contador', name: 'Pacote do Contador & Fechamento Mensal', prompt: 32, status: 'pronto' },
  { id: 'salao2d', name: 'Layout do Salão 2D', prompt: 25, status: 'pronto' },
  { id: 'assistente', name: 'Assistente Inteligente Offline', prompt: 27, status: 'pronto' },
] as const;
