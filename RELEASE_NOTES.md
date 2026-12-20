# Notas da Versão — ZiNC v1.30.5

## Atualização Automática Real no Desktop (Linux & Windows)
- **Linux (Pop!_OS / Ubuntu):** após o backup de segurança, o ZiNC baixa o pacote `.deb` oficial, solicita sua senha do sistema (`pkexec dpkg -i`), instala a atualização diretamente e reinicia o programa já na versão nova.
- **Windows:** utiliza o `electron-updater` (e, em caso de falha, baixa o instalador `.exe` direto do GitHub e executa silenciosamente com `/S`), substituindo e reabrindo o aplicativo automaticamente.
- **Tratamento real de falhas:** qualquer cancelamento ou erro no download/instalação é exibido imediatamente na tela do assistente.
