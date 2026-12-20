# Notas da Versão — ZiNC v1.16.1

## Erro corrigido (`ERR-2026-0001`)
- **Correção na abertura do Financeiro (`Data local inválida`):** corrigimos a leitura de datas que vinham no formato `dd/mm/aaaa` (como em aditivos de locação ou registros antigos) para que o módulo **Financeiro** converta tudo automaticamente e abra normalmente sem exibir erro.
- O registro do erro anterior (`ERR-2026-0001`) também é limpo automaticamente ao abrir esta versão atualizada.
