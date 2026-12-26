import { BRAND_CONFIG } from '../../config/brand.config';
import type { NavRouteId } from '../../design/tokens';

export type HelpCategoryId =
  | 'todos'
  | 'primeiros_passos'
  | 'locacao_contratos'
  | 'estoque_operacao'
  | 'pdv_financeiro'
  | 'clientes_comercial'
  | 'seguranca_backup';

export interface HelpArticle {
  id: string;
  category: Exclude<HelpCategoryId, 'todos'>;
  categoryLabel: string;
  title: string;
  summary: string;
  steps: string[];
  tip?: string;
  route: NavRouteId;
  routeLabel: string;
  shortcut?: string;
}

export interface TrainingChecklistStep {
  id: string;
  title: string;
  description: string;
  route: NavRouteId;
  routeLabel: string;
}

export const HELP_CATEGORIES: Array<{ id: HelpCategoryId; label: string }> = [
  { id: 'todos', label: 'Todos (33)' },
  { id: 'primeiros_passos', label: 'Primeiros passos' },
  { id: 'locacao_contratos', label: 'Locação & Contratos' },
  { id: 'estoque_operacao', label: 'Estoque & Logística' },
  { id: 'pdv_financeiro', label: 'PDV & Financeiro' },
  { id: 'clientes_comercial', label: 'Clientes & Vitrine' },
  { id: 'seguranca_backup', label: 'Segurança & Backups' },
];

export const HELP_ARTICLES: HelpArticle[] = [
  {
    id: 'art-01',
    category: 'primeiros_passos',
    categoryLabel: 'Primeiros passos',
    title: 'Como começar do zero (Limpeza de Demonstração)',
    summary: 'Remova todos os dados fictícios de fábrica antes do primeiro atendimento real sem apagar suas configurações.',
    steps: [
      'Acesse Administração > Importar / Exportar.',
      'Clique em Executar Limpeza de Demonstração.',
      'Confirme a geração automática do backup prévio obrigatório antes de limpar.',
    ],
    tip: 'Registros criados por você, contas reais e o usuário Administrador atual são preservados.',
    route: 'administracao',
    routeLabel: 'Abrir Administração',
  },
  {
    id: 'art-02',
    category: 'primeiros_passos',
    categoryLabel: 'Primeiros passos',
    title: `Atalhos rápidos do teclado no ${BRAND_CONFIG.shortName}`,
    summary: 'Ganhe agilidade no balcão usando atalhos globais e do PDV sem tirar a mão do teclado.',
    steps: [
      'F1 abre esta Central de Ajuda e o Modo Treinamento em qualquer tela.',
      'F2 abre a Consulta Rápida de Disponibilidade por data.',
      'Ctrl + K abre a Busca Global em clientes, produtos, orçamentos e locações.',
    ],
    route: 'painel',
    routeLabel: 'Ir para Painel',
    shortcut: 'F1 · F2 · Ctrl+K',
  },
  {
    id: 'art-03',
    category: 'primeiros_passos',
    categoryLabel: 'Primeiros passos',
    title: 'Cadastro de colaboradores e controle de permissões',
    summary: 'Crie logins individuais para atendimento, depósito, financeiro e motoristas com bloqueio por inatividade.',
    steps: [
      'Entre em Equipe Usuários.',
      'Cadastre cada colaborador com e-mail único, papel adequado e PIN de 4 dígitos para o PDV.',
      'Defina o limite de desconto máximo permitido por perfil em Papéis e permissões.',
    ],
    tip: 'O sistema impede excluir ou desativar o último Administrador ativo.',
    route: 'equipe',
    routeLabel: 'Gerenciar Equipe',
  },
  {
    id: 'art-04',
    category: 'primeiros_passos',
    categoryLabel: 'Primeiros passos',
    title: 'Chave Mestra de Recuperação e troca de senha',
    summary: 'Como recuperar acesso caso esqueça a senha do Administrador mantendo o cofre seguro.',
    steps: [
      'No primeiro acesso, salve o arquivo .txt com a Chave Mestra fora do computador da loja.',
      'Na tela de login, clique em Recuperar senha e informe a Chave Mestra.',
      'Após o uso, uma nova Chave Mestra é rotacionada automaticamente.',
    ],
    route: 'administracao',
    routeLabel: 'Ver Administração',
  },
  {
    id: 'art-05',
    category: 'primeiros_passos',
    categoryLabel: 'Primeiros passos',
    title: 'Modo claro/escuro do menu e regras da empresa',
    summary: 'Personalize identidade visual, endereço, chave Pix oficial e folgas padrão da locadora.',
    steps: [
      'Em Configurações > Aparência escolha entre menu lateral claro ou escuro.',
      'Em Administração > Empresa preencha CNPJ, endereço e chave Pix para gerar QR Codes válidos.',
      'Em Administração > Regras da locação defina sinal mínimo, tolerância de devolução e multa fixa sem diária.',
    ],
    route: 'configuracoes',
    routeLabel: 'Abrir Configurações',
  },
  {
    id: 'art-06',
    category: 'locacao_contratos',
    categoryLabel: 'Locação & Contratos',
    title: 'Regra de valor único por locação (sem diária)',
    summary: `Entenda por que o ${BRAND_CONFIG.shortName} cobra valor fechado por evento e nunca multiplica preços por dias.`,
    steps: [
      'Cada item locado cobra exatamente o valor unitário × quantidade para o contrato inteiro.',
      'O prazo de devolução sugerido segue a regra (ex.: evento + 2 dias), podendo ser ajustado manualmente.',
      'Em caso de atraso, aplica-se carência e multa fixa ou percentual com teto máximo, nunca diária automática.',
    ],
    route: 'locacao',
    routeLabel: 'Abrir Locação',
  },
  {
    id: 'art-07',
    category: 'locacao_contratos',
    categoryLabel: 'Locação & Contratos',
    title: 'Criar nova locação em 6 etapas ou Balcão Rápido',
    summary: 'Registre reservas com checagem em tempo real de estoque e sugestões de similares em conflito.',
    steps: [
      'Clique em Nova Locação no módulo Locação (Contrato) ou use o modo Balcão Rápido para retiradas imediatas.',
      'Informe cliente, data do evento, retirada e devolução prevista.',
      'Adicione produtos ou kits; se faltar saldo na data, escolha um item similar sugerido pelo motor.',
    ],
    route: 'locacao',
    routeLabel: 'Ir para Locação',
  },
  {
    id: 'art-08',
    category: 'locacao_contratos',
    categoryLabel: 'Locação & Contratos',
    title: 'Trava de saída (Contrato assinado + Sinal mínimo)',
    summary: 'Proteção obrigatória para impedir saída de mercadoria sem documentação ou entrada financeira.',
    steps: [
      'Antes de marcar um contrato como Na Rua, o sistema exige assinatura registrada e sinal mínimo atingido.',
      'Caso falte algum requisito, atendentes comuns ficam bloqueados.',
      'Somente usuários com permissão de Administrador podem autorizar exceção, gravada na auditoria.',
    ],
    route: 'locacao',
    routeLabel: 'Conferir Saídas',
  },
  {
    id: 'art-09',
    category: 'locacao_contratos',
    categoryLabel: 'Locação & Contratos',
    title: 'Assinatura na tela, PDF externo e selo SHA-256',
    summary: 'Gere contratos completos com 16 cláusulas, Anexos A–D e proteção anti-adulteração.',
    steps: [
      'Abra o contrato da locação e clique em Assinar na tela ou anexar PDF/imagem assinado (até 15 MB).',
      'O documento recebe um hash SHA-256 único salvo em arquivo e no banco local.',
      `Ao abrir ou baixar o anexo posteriormente, o ${BRAND_CONFIG.shortName} valida novamente o SHA-256 contra alterações externas.`,
    ],
    route: 'locacao',
    routeLabel: 'Ver Contratos',
  },
  {
    id: 'art-10',
    category: 'locacao_contratos',
    categoryLabel: 'Locação & Contratos',
    title: 'Imutabilidade pós-assinatura e Termos Aditivos (ADT)',
    summary: 'Como incluir peças ou alterar datas depois que o contrato já foi assinado pelo cliente.',
    steps: [
      'Contratos assinados bloqueiam edição direta de valores, itens e datas.',
      'Para ajustar qualquer detalhe, utilize a aba Aditivos ou o botão Termo Aditivo no contrato.',
      'A diferença financeira do aditivo ajusta o saldo sem gerar duplicidade no Financeiro.',
    ],
    route: 'locacao',
    routeLabel: 'Abrir Aditivos',
  },
  {
    id: 'art-11',
    category: 'locacao_contratos',
    categoryLabel: 'Locação & Contratos',
    title: 'Conferência de devolução com fotos de avaria',
    summary: 'Compare foto de referência com registro fotográfico na devolução e encaminhe peças quebradas para oficina.',
    steps: [
      'Na locação Na Rua, clique em Registrar Devolução.',
      'Informe quantidades OK, Quebradas e Perdidas em cada linha.',
      'Anexe a foto da avaria para visualização lado a lado com a foto do catálogo e conclua.',
    ],
    tip: 'Peças quebradas abrem automaticamente ordem de manutenção no Estoque; perdidas geram cobrança de reposição.',
    route: 'locacao',
    routeLabel: 'Registrar Devolução',
  },
  {
    id: 'art-12',
    category: 'locacao_contratos',
    categoryLabel: 'Locação & Contratos',
    title: 'Cancelamento escalonado e Lista de espera',
    summary: 'Aplique faixas de retenção/multa por antecedência e reaproveite datas liberadas automaticamente.',
    steps: [
      'Ao cancelar uma locação, o assistente calcula o percentual de retenção conforme dias até o evento.',
      'Quando uma reserva ou locação cai, consulte a Lista de espera para atender clientes interessados naquela data.',
    ],
    route: 'locacao',
    routeLabel: 'Gerenciar Locações',
  },
  {
    id: 'art-13',
    category: 'estoque_operacao',
    categoryLabel: 'Estoque & Logística',
    title: 'Disponibilidade real com folgas de preparo e higienização',
    summary: 'Como o motor evita choque entre dois eventos considerando limpeza em horas.',
    steps: [
      'Cada categoria possui folga de preparo (antes da retirada) e folga de higienização (após a devolução).',
      'Contratos atrasados que ainda estão na rua continuam bloqueando o saldo até a baixa efetiva.',
      'Opções provisórias de 24h também reservam o estoque enquanto estiverem válidas.',
    ],
    route: 'estoque',
    routeLabel: 'Abrir Estoque',
  },
  {
    id: 'art-14',
    category: 'estoque_operacao',
    categoryLabel: 'Estoque & Logística',
    title: 'Cadastro de produtos, variações, lote de fotos e códigos QR/EAN-13',
    summary: 'Mantenha catálogo completo com custo de reposição e etiquetas imprimíveis.',
    steps: [
      'Acesse Produtos e serviços para cadastrar valor de locação, valor de reposição e estoque físico.',
      'Use Importar fotos em lote para vincular imagens rapidamente aos produtos.',
      'Imprima etiquetas com QR ou código interno na aba Etiquetas do Estoque.',
    ],
    route: 'produtos',
    routeLabel: 'Abrir Catálogo',
  },
  {
    id: 'art-15',
    category: 'estoque_operacao',
    categoryLabel: 'Estoque & Logística',
    title: 'Kits por tema e estoque do item limitante',
    summary: 'Monte combos com desconto automático sem risco de vender mais kits que o componente mais escasso.',
    steps: [
      'Em Kits (Tema), selecione os componentes e defina o preço promocional do combo.',
      `O ${BRAND_CONFIG.shortName} calcula a economia automática frente aos itens avulsos e trava o saldo pelo componente limitante.`,
    ],
    route: 'kits',
    routeLabel: 'Gerenciar Kits',
  },
  {
    id: 'art-16',
    category: 'estoque_operacao',
    categoryLabel: 'Estoque & Logística',
    title: 'Agenda visual, sobrecarga e remarcação por arrastar e soltar',
    summary: 'Consulte eventos em 5 visões e remarque rascunhos/compromissos arrastando no calendário.',
    steps: [
      'Alterne entre Mês, Semana, Dia, Lista e Quem faz o quê.',
      'Arraste um compromisso ou locação ainda não assinada para outra data no calendário.',
      'O sistema verifica a disponibilidade de estoque na data destino antes de confirmar a mudança.',
    ],
    tip: 'Contratos já assinados exigem Termo Aditivo para alteração de data.',
    route: 'agenda',
    routeLabel: 'Abrir Agenda',
  },
  {
    id: 'art-17',
    category: 'estoque_operacao',
    categoryLabel: 'Estoque & Logística',
    title: 'Roteiro do dia (11 etapas), Checklists e Rotas de Caminhão',
    summary: 'Acompanhe separação, conferência dupla, carregamento por veículo e assinaturas de entrega.',
    steps: [
      'Em Etapas do dia acompanhe o andamento completo das ordens e abra a Tela da equipe.',
      'Em Rotas & Romaneio organize a sequência de entregas/coletas e verifique a capacidade em kg/peças do veículo.',
      'Gere checklists específicos ou romaneio imprimível em HTML/PDF para o motorista.',
    ],
    route: 'etapas',
    routeLabel: 'Abrir Etapas do Dia',
  },
  {
    id: 'art-18',
    category: 'estoque_operacao',
    categoryLabel: 'Estoque & Logística',
    title: 'Compras e reposição automática de estoque',
    summary: 'Converta demandas perdidas e saldo abaixo do mínimo em pedidos CMP para fornecedores.',
    steps: [
      'Em Compras & Reposição veja as sugestões priorizadas por falta em estoque.',
      'Crie pedidos de compra e envie o resumo para o fornecedor via WhatsApp.',
      'Ao receber o pedido, dê entrada automática no catálogo e lance em Contas a pagar.',
    ],
    route: 'compras',
    routeLabel: 'Abrir Compras',
  },
  {
    id: 'art-19',
    category: 'pdv_financeiro',
    categoryLabel: 'PDV & Financeiro',
    title: 'Atalhos do PDV (F2, F3, F4, F6, F8, F9 e Esc)',
    summary: 'Opere vendas no balcão, suspensões, recebimento de locação e pagamentos divididos com agilidade.',
    steps: [
      'F2 foca a busca/leitor de código · F4 abre o pagamento · F8 limpa o carrinho.',
      'F3 suspende o carrinho atual ou retoma a venda suspensa · F9 suspende rapidamente.',
      'F6 abre o recebimento de saldo de locação no PDV · Esc fecha janelas abertas.',
    ],
    route: 'pdv',
    routeLabel: 'Abrir PDV',
    shortcut: 'F2 · F3 · F4 · F6 · F8 · F9 · Esc',
  },
  {
    id: 'art-20',
    category: 'pdv_financeiro',
    categoryLabel: 'PDV & Financeiro',
    title: 'Troca de item e estorno seguro no PDV',
    summary: 'Substitua mercadoria com devolução de estoque, dedução do novo item e cobrança/devolução da diferença.',
    steps: [
      'Abra Histórico no PDV para localizar uma venda concluída.',
      'Clique em Trocar item para selecionar a peça devolvida e o novo item desejado com verificação de estoque.',
      'Ou use Estornar com confirmação por PIN para cancelar integralmente a venda.',
    ],
    route: 'pdv',
    routeLabel: 'Histórico no PDV',
  },
  {
    id: 'art-21',
    category: 'pdv_financeiro',
    categoryLabel: 'PDV & Financeiro',
    title: 'Abertura, sangria, suprimento e fechamento cego de caixa',
    summary: 'Controle o dinheiro esperado por turno isolando corretamente estornos e quitações de locação.',
    steps: [
      'Abra o caixa no início do turno informando o fundo de troco inicial.',
      'Registre sangrias e suprimentos com justificativa e PIN do operador.',
      'No fechamento, confira a diferença apurada entre o dinheiro contado e o esperado em caixa.',
    ],
    route: 'pdv',
    routeLabel: 'Gerenciar Caixa',
  },
  {
    id: 'art-22',
    category: 'pdv_financeiro',
    categoryLabel: 'PDV & Financeiro',
    title: 'Financeiro, metas 90d, cobrança e importação OFX/CSV',
    summary: 'Controle contas a receber, cauções, régua de inadimplência, DRE e conciliação bancária.',
    steps: [
      'Acompanhe títulos a vencer, atrasos e envie cobranças amigáveis na aba Metas & Cobrança.',
      'Importe extratos OFX ou CSV para conciliar saldos das contas financeiras.',
      'Analise margem líquida real no Simulador de Lucro & Precificação antes de fechar descontos.',
    ],
    route: 'financeiro',
    routeLabel: 'Abrir Financeiro',
  },
  {
    id: 'art-23',
    category: 'pdv_financeiro',
    categoryLabel: 'PDV & Financeiro',
    title: 'Pacote do Contador e trava de mês fechado',
    summary: 'Encerre a competência mensal protegendo lançamentos contra edições acidentais.',
    steps: [
      'Em Financeiro > Pacote do Contador gere o ZIP contábil com CSV, Excel DRE e resumo gerencial.',
      'Feche o mês encerrado; após fechado, Financeiro, PDV, Locação, Orçamentos e Compras bloqueiam mutações no período.',
      'Caso seja necessário ajustar algo, apenas usuário autorizado pode reabrir o mês com justificativa auditada.',
    ],
    route: 'financeiro',
    routeLabel: 'Abrir Contador',
  },
  {
    id: 'art-24',
    category: 'pdv_financeiro',
    categoryLabel: 'PDV & Financeiro',
    title: 'Relatórios gerenciais, ROI por peça e planilhas protegidas',
    summary: 'Exporte relatórios em XLSX nativo e CSV blindado contra fórmulas maliciosas.',
    steps: [
      'Escolha entre os 11 relatórios incluindo Resumo Mensal do Dono e ROI por Peça.',
      'Compare o resultado com o período anterior e exporte em XLSX ou CSV seguro.',
    ],
    route: 'relatorios',
    routeLabel: 'Ver Relatórios',
  },
  {
    id: 'art-25',
    category: 'clientes_comercial',
    categoryLabel: 'Clientes & Vitrine',
    title: 'Cadastro PF/PJ, ViaCEP, duplicados e anonimização LGPD',
    summary: 'Mantenha base limpa, pessoas autorizadas a retirar e atenda solicitações de privacidade LGPD.',
    steps: [
      'Cadastre clientes com validação automática de CPF/CNPJ e busca de endereço por CEP.',
      'Identifique e mescle fichas duplicadas mantendo o histórico unificado.',
      'Para pedidos de exclusão LGPD, use Anonimizar dados pessoais protegendo relatórios e contabilidade.',
    ],
    route: 'clientes',
    routeLabel: 'Abrir Clientes',
  },
  {
    id: 'art-26',
    category: 'clientes_comercial',
    categoryLabel: 'Clientes & Vitrine',
    title: 'Orçamentos em 3 faixas, Calculadora de evento e conversão 1 clique',
    summary: 'Envie propostas Básico/Completo/Premium com Pix de entrada e transforme em locação instantaneamente.',
    steps: [
      'Estime peças por convidado na Calculadora e converta em orçamento.',
      'No Orçamento, configure opção de reserva provisória 24h e gere PDF com Pix.',
      'Com aprovação do cliente, clique em Virar locação para reservar o estoque definitivo.',
    ],
    route: 'orcamentos',
    routeLabel: 'Abrir Orçamentos',
  },
  {
    id: 'art-27',
    category: 'clientes_comercial',
    categoryLabel: 'Clientes & Vitrine',
    title: 'Central de WhatsApp (wa.me e Cloud API oficial) + Funil Kanban',
    summary: 'Organize fila de disparos do dia respeitando janela de silêncio e marcação Não Perturbe.',
    steps: [
      'Converta leads do funil Kanban diretamente em orçamento ou locação.',
      'Use links oficiais wa.me no dia a dia ou configure a Meta Cloud API via variáveis de ambiente.',
      'As travas LGPD impedem disparos fora do horário comercial ou além do limite diário.',
    ],
    route: 'whatsapp',
    routeLabel: 'Abrir WhatsApp',
  },
  {
    id: 'art-28',
    category: 'clientes_comercial',
    categoryLabel: 'Clientes & Vitrine',
    title: 'Vitrine Online (Catálogo estático) e Fidelização / NPS',
    summary: 'Publique catálogo seguro para bio do Instagram e acompanhe pesquisas de satisfação e cashback.',
    steps: [
      'Na Vitrine Site configure kits, álbuns autorizados pela LGPD e gere o pacote ZIP estático com disponibilidade de 12 meses.',
      'Em Fidelização & NPS envie pesquisa 0–10 após o evento, acompanhe níveis VIP e emita cupons promocionais.',
    ],
    route: 'vitrine',
    routeLabel: 'Abrir Vitrine',
  },
  {
    id: 'art-29',
    category: 'seguranca_backup',
    categoryLabel: 'Segurança & Backups',
    title: 'Backup completo em ZIP com senha AES-256 e pasta externa',
    summary: 'Proteja banco local e arquivos assinados de contrato contra perda de disco.',
    steps: [
      'Acesse Administração > Backup para gerar pacote .zip completo (com ou sem senha AES-256-GCM).',
      'Configure uma pasta extra em pen drive ou nuvem local sincronizada com retenção automática.',
      'Ao restaurar um backup, o sistema cria cópia de segurança prévia e valida compatibilidade da versão.',
    ],
    route: 'administracao',
    routeLabel: 'Configurar Backup',
  },
  {
    id: 'art-30',
    category: 'seguranca_backup',
    categoryLabel: 'Segurança & Backups',
    title: 'Central de Erros sanitizada e atualização assistida com verificação SHA',
    summary: 'Compartilhe diagnósticos sem expor tokens nem CPFs e atualize o app desktop com checagem criptográfica.',
    steps: [
      'Caso ocorra alguma falha, abra o botão de Diagnóstico para copiar o relatório mascarado.',
      'Em atualizações desktop pelo GitHub, tokens privados ficam cifrados no cofre nativo do sistema (safeStorage).',
      'Todo instalador (.exe ou .deb) tem integridade SHA-256/SHA-512 validada em modo fail-closed antes de executar.',
    ],
    route: 'configuracoes',
    routeLabel: 'Abrir Diagnóstico',
  },
  {
    id: 'art-31',
    category: 'clientes_comercial',
    categoryLabel: 'Clientes & Vitrine',
    title: 'Layout do Salão 2D: planta em escala, colisão e estoque real',
    summary: 'Monte a planta baixa do evento com medidas reais, detecte sobreposições e confira o saldo das peças no catálogo.',
    steps: [
      'Acesse Layout do Salão 2D e clique em Nova planta para definir largura, comprimento em metros e convidados.',
      'Clique nos itens da biblioteca (mesas, cadeiras, aparador, pista, palco) e arraste na planta com encaixe na grade.',
      'Vincule cada elemento a um produto ou locação para checar o estoque disponível na data do evento.',
      'Use Baixar SVG ou Imprimir / PDF para enviar a planta limpa à equipe de montagem ou ao cliente.',
    ],
    tip: 'Elementos sobrepostos ou fora da parede ficam destacados automaticamente para evitar erros no dia da montagem.',
    route: 'salao2d',
    routeLabel: 'Abrir Salão 2D',
  },
  {
    id: 'art-32',
    category: 'pdv_financeiro',
    categoryLabel: 'PDV & Financeiro',
    title: 'Assistente Offline: previsão 8–12 semanas, Curva ABC e simulador',
    summary: 'Planeje compras e faturamento 100% offline com base nas suas locações, orçamentos e estoque reais.',
    steps: [
      'Abra Assistente Offline no menu principal para ver o Resumo da Semana com alertas priorizados e atalhos diretos.',
      'Na aba Previsão 8–12 Semanas escolha o horizonte desejado e acompanhe receita confirmada, orçamentos em aberto e pico sazonal.',
      'Use Curva ABC & Simulador para identificar peças campeãs de receita, itens parados e simular impacto de ticket ou conversão.',
      'Use o campo de perguntas rápidas para consultar orçamentos vencendo, devoluções em atraso e saldo a receber.',
    ],
    tip: 'Todos os cálculos rodam localmente em centavos inteiros, sem enviar dados da loja para a internet.',
    route: 'assistente',
    routeLabel: 'Abrir Assistente Offline',
  },
  {
    id: 'art-33',
    category: 'clientes_comercial',
    categoryLabel: 'Clientes & Vitrine',
    title: 'Caixa de entrada do WhatsApp API Oficial (Etapa B)',
    summary: `Receba respostas de clientes dentro do ${BRAND_CONFIG.shortName}, responda rápido e transforme conversas em leads do funil em 1 clique.`,
    steps: [
      'Configure no servidor as variáveis de ambiente da Meta Cloud API seguindo o guia docs/COMO_LIGAR_WHATSAPP_API.md.',
      'No módulo WhatsApp, abra a aba Caixa de entrada e clique em Sincronizar para buscar as novas mensagens recebidas.',
      'Responda diretamente pela API Oficial (ou pelo fallback wa.me caso a API não esteja configurada).',
      'Clique em Criar lead no funil para registrar o contato instantaneamente na etapa Novo do Kanban comercial.',
    ],
    tip: 'O receptor de webhook valida assinatura digital HMAC-SHA256 e bloqueia automaticamente chamadas não autorizadas.',
    route: 'whatsapp',
    routeLabel: 'Abrir WhatsApp',
  },
];

export const TRAINING_CHECKLIST: TrainingChecklistStep[] = [
  {
    id: 'trn-1',
    title: '1. Revisar dados da empresa, chave Pix e regras da locação',
    description: 'Confirme CNPJ, endereço, sinal mínimo e folgas de higienização antes da operação.',
    route: 'administracao',
    routeLabel: 'Ir para Administração',
  },
  {
    id: 'trn-2',
    title: '2. Executar Limpeza de Demonstração (quando for iniciar produção)',
    description: 'Gere o backup prévio e limpe os dados de fábrica com segurança.',
    route: 'administracao',
    routeLabel: 'Abrir Importar/Backup',
  },
  {
    id: 'trn-3',
    title: '3. Cadastrar 1 produto real e 1 cliente teste/real',
    description: 'Pratique informar valor de locação único, valor de reposição e estoque total.',
    route: 'produtos',
    routeLabel: 'Ir para Produtos',
  },
  {
    id: 'trn-4',
    title: '4. Simular 1 orçamento e converter em locação',
    description: 'Veja a reserva provisória de 24h e a checagem de conflito de disponibilidade.',
    route: 'orcamentos',
    routeLabel: 'Ir para Orçamentos',
  },
  {
    id: 'trn-5',
    title: '5. Assinar contrato, testar trava de saída e registrar devolução',
    description: 'Confira o bloqueio pós-assinatura e o encaminhamento automático de avarias.',
    route: 'locacao',
    routeLabel: 'Ir para Locação',
  },
  {
    id: 'trn-6',
    title: '6. Abrir caixa no PDV, fazer 1 venda e testar troca/fechamento',
    description: 'Pratique atalhos F2/F3/F4/F6, recebimento dividido e conferência de dinheiro esperado.',
    route: 'pdv',
    routeLabel: 'Ir para PDV',
  },
  {
    id: 'trn-7',
    title: '7. Testar backup em ZIP com senha e conferir Pacote do Contador',
    description: 'Valide a geração do arquivo protegido e a conferência mensal em centavos.',
    route: 'financeiro',
    routeLabel: 'Ir para Financeiro',
  },
];
