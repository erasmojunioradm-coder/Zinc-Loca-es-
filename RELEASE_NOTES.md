# Notas da Versão — ZiNC v1.30.2

## Melhorias de Instalação, Janela e Atualização Automática
- **Empacotamento Linux (.deb) corrigido:** padronizado o executável `zinc-decor-festas` com arquivo `.desktop` integrado para Pop!_OS e Ubuntu, gerando exclusivamente o instalador `.deb` junto com o instalador Windows `.exe`.
- **Botões da janela no Desktop:** carregamento seguro do preload garantindo resposta imediata nos botões **Minimizar**, **Maximizar/Restaurar** e **Fechar** no Windows e Linux.
- **Atualização oficial via GitHub (`erasmojunioradm-coder/Zinc-Loca-es-`):** no Windows via `electron-updater` e no Linux baixando o pacote `.deb` na pasta *Downloads* após o backup de segurança.
