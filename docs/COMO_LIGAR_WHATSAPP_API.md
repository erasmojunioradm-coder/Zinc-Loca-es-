# Como Ligar a API Oficial do WhatsApp (Meta Cloud API) — ZiNC Decor & Festas

Este guia explica passo a passo como ativar o **envio direto (Etapa A)** e o **recebimento de mensagens via Webhook / Caixa de Entrada (Etapa B)** usando exclusivamente a **API Oficial do WhatsApp Cloud da Meta** — sem risco de bloqueio de chip por automações não oficiais.

> **Regra importante:** Sem configurar nada aqui, o ZiNC continua funcionando normalmente no **Modo Link oficial `wa.me`** (gratuito).

---

## 1. Pré-requisitos na Meta

1. Uma conta no **Meta Business Manager** com a empresa verificada (recomendado para limites maiores).
2. Um aplicativo criado em **Meta for Developers** (`developers.facebook.com`) com o produto **WhatsApp** adicionado.
3. Um número de telefone dedicado conectado ao WhatsApp Cloud API (não pode estar logado simultaneamente no aplicativo comum de celular).

---

## 2. Variáveis de ambiente no servidor (`.env`)

Por segurança, os tokens e segredos da Meta **nunca são digitados na tela do navegador** — eles ficam apenas nas variáveis de ambiente do servidor (`.env` ou variáveis do host):

```env
# Versão da Graph API da Meta
WHATSAPP_API_VERSION="v21.0"

# ID do número no painel WhatsApp > Configuração da API
WHATSAPP_PHONE_NUMBER_ID="123456789012345"

# Token de acesso permanente de Usuário do Sistema (Meta Business Settings)
WHATSAPP_ACCESS_TOKEN="EAAG..."

# Senha secreta inventada por você para validar a assinatura do Webhook no Meta
WHATSAPP_WEBHOOK_VERIFY_TOKEN="zinc_meu_token_seguro_2026"

# App Secret encontrado em Meta for Developers > Configurações do App > Básico
WHATSAPP_APP_SECRET="abcdef1234567890abcdef1234567890"
```

---

## 3. Como ligar a Caixa de Entrada (Webhook — Etapa B)

1. Exponha o servidor web do ZiNC em um endereço **HTTPS** público (por exemplo, proxy reverso Nginx, Cloudflare Tunnel ou servidor cloud).
2. No painel **Meta for Developers > WhatsApp > Configuração > Webhook**:
   - **URL de retorno de chamada (Callback URL):** `https://SEU-DOMINIO/api/whatsapp/webhook`
   - **Token de verificação:** o mesmo valor definido em `WHATSAPP_WEBHOOK_VERIFY_TOKEN`
3. Clique em **Verificar e salvar**. O servidor ZiNC valida o token em tempo constante no endpoint `GET /api/whatsapp/webhook` e devolve o desafio da Meta.
4. Na lista **Campos do Webhook**, assine:
   - `messages` (para receber respostas dos clientes na aba **Caixa de entrada**)
   - Acompanhe também atualizações `sent`, `delivered`, `read` e `failed` nos **Disparos**.

---

## 4. Segurança verificada no ZiNC

- **Assinatura HMAC-SHA256 (`X-Hub-Signature-256`):** todo `POST /api/whatsapp/webhook` é recusado (`403` ou `503` em modo fail-closed) se `WHATSAPP_APP_SECRET` não estiver definido ou se a assinatura da Meta não bater com os bytes originais da requisição.
- **Proteção Anti-CSRF e Cookie `HttpOnly`:** a leitura da caixa de entrada (`GET /api/whatsapp/inbox`) e o disparo ativo (`POST /api/whatsapp/send`) exigem sessão interna (`zinc_session`) e cabeçalho `X-Zinc-CSRF-Token`.
- **LGPD & Limites:** a loja mantém controle na interface do ZiNC para **horário de silêncio**, **limite diário de disparos** e flag **Não perturbe (LGPD)** por cliente.

---

## 5. Templates recomendados para aprovar na Meta (`zinc_*`)

Para iniciar conversas fora da janela de 24h, cadastre na Meta os templates em **Português (Brasil)** alinhados aos modelos da aba **Modelos**:

- `zinc_confirmacao_sinal` — Confirmação de recebimento do sinal e reserva das peças.
- `zinc_lembrete_entrega` — Janela de entrega/retirada do pedido.
- `zinc_lembrete_devolucao` — Lembrete amigável da data de devolução.
- `zinc_retorno_orcamento` — Acompanhamento de proposta comercial.

---

## 6. Resolução rápida de problemas

- **"API Oficial em espera (.env)":** confirme que `WHATSAPP_PHONE_NUMBER_ID` e `WHATSAPP_ACCESS_TOKEN` estão preenchidos no ambiente do servidor e reinicie o processo. Enquanto isso, o botão verde **`wa.me`** funciona automaticamente como fallback.
- **"Assinatura HMAC inválida":** verifique se o proxy reverso não alterou o corpo JSON nem removeu o cabeçalho `X-Hub-Signature-256`.
- **Webhook não verifica na Meta:** confirme que o endereço é HTTPS válido e que `WHATSAPP_WEBHOOK_VERIFY_TOKEN` no servidor é idêntico ao digitado no painel da Meta.
