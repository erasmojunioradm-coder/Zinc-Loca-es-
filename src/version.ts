import pkg from '../package.json';
import { BRAND_CONFIG } from './config/brand.config';

/**
 * Fonte única da versão: package.json.
 */
export const ZINC_VERSION: string = pkg.version;
export const ZINC_PRODUCT_NAME = BRAND_CONFIG.productName;
export const ZINC_SCHEMA_VERSION = 3;
