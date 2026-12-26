import pkg from '../package.json';
import { BRAND_CONFIG } from './config/brand.config';

/**
 * Fonte única da versão: package.json.
 */
export const PRODUCT_VERSION: string = pkg.version;
export const PRODUCT_NAME = BRAND_CONFIG.productName;
export const APP_SCHEMA_VERSION = 3;
