export interface ProductBrandConfig {
  productName: string;
  shortName: string;
  tagline: string;
  copyright: string;
  documentFooter: string;
  supportContact: string;
  projectUrl: string;
}

export function getProductCopyright(year: number = new Date().getFullYear()): string {
  return `© ${year} LocaDecora Er. Jr`;
}

/**
 * Fonte única de identidade do produto LocaDecora Er. Jr.
 * TypeScript puro: não importe React, CSS, imagens ou hooks aqui,
 * pois este arquivo também é consumido pelo processo principal do Electron.
 */
export const BRAND_CONFIG: ProductBrandConfig = {
  productName: 'LocaDecora Er. Jr',
  shortName: 'LocaDecora',
  tagline: 'Gestão completa para locação de decoração e festas',
  copyright: getProductCopyright(),
  documentFooter: 'Gerado pelo LocaDecora Er. Jr',
  supportContact: '',
  projectUrl: '',
};

export const DEFAULT_COMPANY_DISPLAY_NAME = 'Sua empresa';

export function resolveCompanyDisplayName(nomeFantasia?: string | null): string {
  const trimmed = typeof nomeFantasia === 'string' ? nomeFantasia.trim() : '';
  return trimmed || DEFAULT_COMPANY_DISPLAY_NAME;
}
