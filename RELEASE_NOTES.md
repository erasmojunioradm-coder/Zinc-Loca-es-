# Notas da Versão — ZiNC v1.29.0

## Novidade: WhatsApp API Oficial & Disparo Automatizado
- **Alternância entre Link wa.me e API Oficial Meta Cloud:** escolha na aba **Configuração** da Central de WhatsApp entre continuar abrindo conversas via `wa.me` ou enviar direto pelo servidor com a API oficial da Meta.
- **Proteções automáticas (LGPD e limite diário):** antes de disparar, o ZiNC bloqueia contatos marcados como **Não perturbe (LGPD)**, respeita o horário de silêncio configurado e controla o limite diário de mensagens.
- **Histórico de Disparos e Fallback garantido:** acompanhe na nova aba **Disparos** o ID de cada envio pela API, eventuais bloqueios de regra e use o fallback automático via `wa.me` caso o servidor esteja offline.
