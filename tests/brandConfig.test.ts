import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BRAND_CONFIG, getProductCopyright } from '../src/config/brand.config';
import { ZincLogo } from '../src/components/brand/ZincLogo';
import { LoginOverlay } from '../src/modules/acesso/LoginOverlay';

describe('Central de marca (src/config/brand.config.ts)', () => {
  it('define todos os campos obrigatórios e é TypeScript puro sem importar React, CSS, imagens ou hooks', () => {
    expect(BRAND_CONFIG.productName).toBe('LocaDecora Er. Jr');
    expect(BRAND_CONFIG.shortName).toBe('LocaDecora');
    expect(BRAND_CONFIG.tagline).toBe('Gestão completa para locação de decoração e festas');
    expect(BRAND_CONFIG.copyright).toBe(`© ${new Date().getFullYear()} LocaDecora Er. Jr`);
    expect(getProductCopyright(2028)).toBe('© 2028 LocaDecora Er. Jr');
    expect(BRAND_CONFIG.documentFooter).toBe('Gerado pelo LocaDecora Er. Jr');
    expect(typeof BRAND_CONFIG.supportContact).toBe('string');
    expect(typeof BRAND_CONFIG.projectUrl).toBe('string');

    const src = fs.readFileSync(
      path.resolve(process.cwd(), 'src/config/brand.config.ts'),
      'utf8'
    );
    expect(src).not.toMatch(/from\s+['"]react['"]/i);
    expect(src).not.toMatch(/\.css['"]/i);
    expect(src).not.toMatch(/\.(png|jpg|jpeg|svg|webp)['"]/i);
    expect(src).not.toMatch(/\buse(State|Effect|Memo|Callback|Ref)\b/);
  });

  it('exibe LocaDecora Er. Jr e a tagline na tela de login usando brand.config.ts', () => {
    const html = renderToStaticMarkup(
      React.createElement(LoginOverlay, {
        onNotify: () => {},
      })
    );
    expect(html).toContain('LocaDecora Er. Jr');
    expect(html).toContain('Gestão completa para locação de decoração e festas');
    expect(html).toContain('LD');
  });

  it('renderiza a logo provisória LD nos temas claro e escuro e aceita customImageUrl', () => {
    const lightHtml = renderToStaticMarkup(React.createElement(ZincLogo, { theme: 'light' }));
    const darkHtml = renderToStaticMarkup(React.createElement(ZincLogo, { theme: 'dark', compact: true }));
    const customHtml = renderToStaticMarkup(
      React.createElement(ZincLogo, {
        theme: 'light',
        customImageUrl: 'data:image/png;base64,iVBORw0KGgo=',
      })
    );

    expect(lightHtml).toContain('LD');
    expect(lightHtml).toContain('LocaDecora');
    expect(darkHtml).toContain('LD');
    expect(darkHtml).toContain('LocaDecora');
    expect(customHtml).toContain('data:image/png;base64,iVBORw0KGgo=');
  });

  it('configura o título da janela do Electron a partir de BRAND_CONFIG.productName', () => {
    const mainSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'electron/main.ts'),
      'utf8'
    );
    expect(mainSrc).toContain("from '../src/config/brand.config'");
    expect(mainSrc).toContain('${BRAND_CONFIG.productName}');
    expect(mainSrc).not.toContain('title: `ZiNC Decor e Festas');
  });
});
