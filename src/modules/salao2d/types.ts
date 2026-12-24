export type SalonElementKind =
  | 'mesa_redonda'
  | 'mesa_retangular'
  | 'mesa_bistro'
  | 'cadeira'
  | 'aparador'
  | 'lounge_sofa'
  | 'pista_danca'
  | 'palco'
  | 'arco_floral'
  | 'bar'
  | 'buffet'
  | 'entrada'
  | 'pilar';

export type SalonShape = 'circle' | 'rect';

export interface SalonElement {
  id: string;
  kind: SalonElementKind;
  label: string;
  shape: SalonShape;
  xM: number; // canto superior esquerdo em metros
  yM: number;
  widthM: number;
  heightM: number;
  rotationDeg: number; // 0 a 360
  seats: number;
  color: string;
  productId?: string;
  linkedQty?: number;
  locked?: boolean;
}

export interface SalonLayout {
  id: string;
  nome: string;
  localNome: string;
  eventoTipo: string;
  rentalId?: string;
  dataEvento?: string;
  widthM: number;
  lengthM: number;
  gridStepM: number;
  targetGuests: number;
  elements: SalonElement[];
  observacoes: string;
  atualizadoEm: string;
  demonstracao?: boolean;
}

export interface SalonElementPreset {
  kind: SalonElementKind;
  label: string;
  shape: SalonShape;
  widthM: number;
  heightM: number;
  seats: number;
  color: string;
  catalogHint: string;
}

export interface SalonCollisionIssue {
  id: string;
  elementAId: string;
  elementBId?: string;
  kind: 'overlap' | 'out_of_bounds';
  message: string;
}

export interface SalonStockCheckLine {
  productId: string;
  productName: string;
  requiredQty: number;
  availableQty: number;
  ok: boolean;
}

export interface SalonLayoutMetrics {
  areaM2: number;
  totalSeats: number;
  seatCoveragePercent: number;
  elementCount: number;
  occupiedAreaM2: number;
  circulationPercent: number;
  collisions: SalonCollisionIssue[];
  stockChecks: SalonStockCheckLine[];
  hasStockAlert: boolean;
}
