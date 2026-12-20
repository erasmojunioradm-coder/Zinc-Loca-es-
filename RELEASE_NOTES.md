# Notas da Versão — ZiNC v1.20.0

## Novidade: Instaladores Automáticos (.exe e .deb) + Banco SQLite no Desktop
- **Instalador próprio para Windows e Linux:** o ZiNC agora gera o instalador tradicional de **Windows (`ZiNC-Setup-X.Y.Z.exe`)** com atalhos e escolha de pasta, e o pacote oficial de **Linux Pop!_OS / Ubuntu (`zinc-decor-festas_X.Y.Z_amd64.deb`)** com ícone dourado no menu de aplicativos.
- **Banco local rápido e definitivo (SQLite):** no computador instalado, todos os seus clientes, locações, contratos, caixas e estoque agora rodam no banco SQLite nativo com gravação segura em arquivo único.
- **Publicação automática com trava de proteção:** toda vez que uma nova versão subir no GitHub, os testes automáticos e a checagem de migrações de banco rodam antes de criar a nova versão; se tudo passar, os instaladores aparecem sozinhos na aba **Releases**.
