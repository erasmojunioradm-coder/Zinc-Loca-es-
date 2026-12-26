import { BRAND_CONFIG } from '../../config/brand.config';
import { APP_SCHEMA_VERSION, PRODUCT_VERSION } from '../../version';
import { detectRuntimeMode } from '../../data/repository';
import { maskTextSensitive, sanitizeValue } from './sanitizer';
import type { ErrorRecord } from './types';

export interface ReportOptions {
  maskPersonalData?: boolean;
  dbVersion?: number;
}

function formatHour(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function readEnvironmentInfo(dbVersion?: number) {
  const isBrowser = typeof window !== 'undefined';
  const mode = detectRuntimeMode() === 'desktop' ? 'Desktop (Electron)' : 'Preview (Navegador)';
  const resolution = isBrowser
    ? `${window.innerWidth}x${window.innerHeight} (tela ${window.screen.width}x${window.screen.height}, escala ${window.devicePixelRatio}x)`
    : 'Ambiente Node/CLI';
  const language = isBrowser ? navigator.language : 'pt-BR';
  const os = isBrowser ? navigator.platform || navigator.userAgent.slice(0, 60) : process.platform;

  return {
    mode,
    os,
    resolution,
    language,
    dbVersion: dbVersion ?? APP_SCHEMA_VERSION,
  };
}

export function buildShortErrorSummary(record: ErrorRecord, maskPersonalData = true): string {
  const safeMsg = maskTextSensitive(record.message, maskPersonalData);
  return [
    `[${BRAND_CONFIG.shortName} v${PRODUCT_VERSION}] Erro ${record.id} (${record.severity})`,
    `Nome: ${record.name}`,
    `Mensagem: ${safeMsg}`,
    `Módulo/tela: ${record.moduleName} (${record.route})`,
    `Data/hora: ${formatHour(record.lastSeenIso)} · Ocorrências: ${record.occurrences}`,
    record.userNote ? `O que eu fazia: ${maskTextSensitive(record.userNote, maskPersonalData)}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildFullErrorReportMarkdown(
  record: ErrorRecord,
  options: ReportOptions = {}
): string {
  const maskPersonal = options.maskPersonalData ?? true;
  const env = readEnvironmentInfo(options.dbVersion);

  const safeMsg = maskTextSensitive(record.message, maskPersonal);
  const safeStack = maskTextSensitive(record.stack || '(sem stack trace disponível)', maskPersonal);
  const safeNote = record.userNote
    ? maskTextSensitive(record.userNote, maskPersonal)
    : '(não informado)';
  const safeContext = record.contextData
    ? JSON.stringify(sanitizeValue(record.contextData, maskPersonal), null, 2)
    : '{}';

  const actionsLines =
    record.breadcrumbs.length > 0
      ? record.breadcrumbs
          .map(
            (b, i) =>
              `${i + 1}. [${formatHour(b.timestampIso)}] (${b.type}) ${maskTextSensitive(
                b.description,
                maskPersonal
              )}`
          )
          .join('\n')
      : '- Nenhuma ação recente registrada.';

  const consoleLines =
    record.consoleLogs.length > 0
      ? record.consoleLogs
          .map(
            (c) =>
              `- [${formatHour(c.timestampIso)}] [${c.level.toUpperCase()}] ${maskTextSensitive(
                c.message,
                maskPersonal
              )}`
          )
          .join('\n')
      : '- Nenhum aviso/erro recente no console.';

  const dbLines =
    record.dbCalls.length > 0
      ? record.dbCalls
          .map(
            (d) =>
              `- [${formatHour(d.timestampIso)}] ${d.channel} → ${
                d.ok ? 'OK' : 'FALHA'
              } (${d.durationMs} ms)${d.summary ? ` · ${maskTextSensitive(d.summary, maskPersonal)}` : ''}`
          )
          .join('\n')
      : '- Nenhuma chamada recente ao banco/IPC.';

  const reproSteps =
    record.breadcrumbs.length > 0
      ? record.breadcrumbs
          .slice(-6)
          .map((b, i) => `${i + 1}. ${maskTextSensitive(b.description, maskPersonal)}`)
          .join('\n')
      : '1. Abrir a tela "' + record.moduleName + '".\n2. Repetir a ação que originou o erro.';

  return `# RELATÓRIO DE ERRO — ${BRAND_CONFIG.productName}

## Instrução para a IA
Você é o engenheiro responsável pelo ${BRAND_CONFIG.shortName}. Corrija o erro abaixo SEM remover nenhuma função existente. Entregue: (1) causa raiz em português simples, (2) arquivos alterados COMPLETOS, (3) como testar, (4) nova versão (aumente package.json), CHANGELOG.md e RELEASE_NOTES.md. Se faltar informação, me diga exatamente qual.

## Resumo
- **ID do erro:** ${record.id}
- **Nome do erro:** ${record.name}
- **Mensagem:** ${safeMsg}
- **Data/hora:** ${formatHour(record.lastSeenIso)}
- **Módulo/tela:** ${record.moduleName}
- **Gravidade:** ${record.severity}
- **Recorrência:** ${record.occurrences} vez(es) (primeiro registro: ${formatHour(record.firstSeenIso)})

## Ambiente
- **Versão do ${BRAND_CONFIG.shortName}:** v${PRODUCT_VERSION}
- **Modo:** ${env.mode}
- **Sistema / Plataforma:** ${env.os}
- **Resolução e escala:** ${env.resolution}
- **Idioma:** ${env.language}
- **Versão do banco (migração atual):** #${String(env.dbVersion).padStart(3, '0')}
- **Privacidade:** Senhas/tokens removidos · Dados pessoais mascarados: ${maskPersonal ? 'SIM' : 'NÃO'}

## Onde aconteceu
- **Rota atual:** ${record.route}
- **Origem:** ${record.source}
- **Stack trace COMPLETO:**
\`\`\`text
${safeStack}
\`\`\`
${
  record.componentStack
    ? `- **Component stack do React:**\n\`\`\`text\n${maskTextSensitive(record.componentStack, maskPersonal)}\n\`\`\``
    : ''
}

## O que eu estava fazendo
- **Relato do usuário:** ${safeNote}
- **Últimas ações registradas:**
${actionsLines}

## Dados envolvidos
\`\`\`json
${safeContext}
\`\`\`

## Registros recentes
### Console (avisos e erros)
${consoleLines}

### Banco de dados / IPC
${dbLines}

## Como reproduzir (gerado automaticamente a partir das ações)
${reproSteps}

## Observação
${safeNote}
`;
}

export function buildSystemDiagnosticsMarkdown(
  errors: ErrorRecord[],
  dbVersion: number,
  tableCount: number,
  maskPersonalData = true
): string {
  const env = readEnvironmentInfo(dbVersion);
  const recent = errors.slice(0, 10);
  return `# DIAGNÓSTICO DO SISTEMA — ${BRAND_CONFIG.productName}
- **Versão:** v${PRODUCT_VERSION}
- **Modo:** ${env.mode}
- **Sistema / Plataforma:** ${env.os}
- **Resolução:** ${env.resolution}
- **Idioma:** ${env.language}
- **Banco:** Migração #${String(dbVersion).padStart(3, '0')} · ${tableCount} tabelas
- **Erros registrados:** ${errors.length} (${errors.filter((e) => e.status === 'aberto').length} em aberto)

## Últimos erros
${
  recent.length > 0
    ? recent
        .map(
          (e) =>
            `- **${e.id}** [${e.severity}] ${e.name}: ${maskTextSensitive(e.message, maskPersonalData)} (${e.moduleName}, ${e.occurrences}x)`
        )
        .join('\n')
    : '- Nenhum erro registrado até o momento.'
}
`;
}
