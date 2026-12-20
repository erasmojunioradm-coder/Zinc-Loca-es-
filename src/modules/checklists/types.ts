export type ChecklistPhaseId = 'entrega' | 'devolucao' | 'higienizacao' | 'cliente';

export interface ChecklistTemplateItem {
  id: string;
  fase: ChecklistPhaseId;
  texto: string;
  obrigatorio: boolean;
}

export interface RentalChecklistCustomItem {
  id: string;
  fase: ChecklistPhaseId;
  texto: string;
  obrigatorio: boolean;
}

export interface RentalChecklistProgress {
  rentalId: string;
  checkedIds: string[];
  customItems: RentalChecklistCustomItem[];
  observacoes: string;
  atualizadoEm: string;
}

export interface PortalBuildOptions {
  incluirValores: boolean;
  incluirReposicao: boolean;
  incluirPix: boolean;
  incluirRegras: boolean;
  incluirChecklistCliente: boolean;
  mensagemExtra?: string;
}
