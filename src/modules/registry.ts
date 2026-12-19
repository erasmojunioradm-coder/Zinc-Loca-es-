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
  { id: 'contratos', name: 'Contrato completo e assinatura', prompt: 10, status: 'pendente' },
  { id: 'orcamentos', name: 'Orçamentos', prompt: 12, status: 'pendente' },
  { id: 'pdv', name: 'PDV · Vendas', prompt: 13, status: 'pendente' },
  { id: 'whatsapp', name: 'Central de WhatsApp', prompt: 14, status: 'pendente' },
  { id: 'agenda', name: 'Agenda', prompt: 15, status: 'pendente' },
  { id: 'operacao', name: 'Etapas do dia', prompt: 16, status: 'pendente' },
  { id: 'painel', name: 'Painel com dados reais e busca', prompt: 17, status: 'pendente' },
  { id: 'financeiro', name: 'Financeiro', prompt: 18, status: 'pendente' },
  { id: 'relatorios', name: 'Relatórios', prompt: 19, status: 'pendente' },
  { id: 'vitrine', name: 'Vitrine Site (Catálogo)', prompt: 20, status: 'pendente' },
  { id: 'backup', name: 'Backup e atualização assistida', prompt: 21, status: 'pendente' },
] as const;
