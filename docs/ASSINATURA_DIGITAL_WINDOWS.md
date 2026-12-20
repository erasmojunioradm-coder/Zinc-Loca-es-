# Assinatura Digital do Instalador no Windows (Opcional)

O ZiNC está preparado para **construir normalmente sem certificado digital** (sem custo e sem travar no GitHub). Quando você quiser eliminar o rótulo *"Editor desconhecido"* e exibir o nome oficial da sua empresa no Windows, basta cadastrar os segredos no GitHub.

---

## O que é e o que muda para quem instala?

- **Sem certificado:** o Windows mostra a tela *"O Windows protegeu o computador"* com *"Editor desconhecido"*. O cliente precisa clicar em *Mais informações → Executar assim mesmo*.
- **Com certificado digital:** o instalador passa a exibir o **nome da sua empresa** como publicadora verificada.
- **Atenção importante sobre o aviso do Windows (SmartScreen):** mesmo com certificado padrão pago, o Windows só para de mostrar qualquer aviso **depois que o instalador ganha reputação** (vários downloads sem reclamação ao longo do tempo). Certificados mais caros (**EV**) ou o **Azure Artifact Signing** costumam ganhar confiança mais rápido, mas a construção de reputação faz parte do processo da Microsoft.

---

## Opções vigentes (para empresas no Brasil com CNPJ)

| Opção | Custo aproximado | Aceita empresa do Brasil? | Documentos exigidos | Como funciona na prática |
| :--- | :--- | :--- | :--- | :--- |
| **Azure Artifact Signing** *(antigo Trusted Signing, da Microsoft)* | **US$ 9,99/mês** no plano Basic *(até 5.000 assinaturas/mês; conta Azure paga obrigatória)* | **Sim** (para empresas/CNPJ verificadas; regiões *Brazil South/Southeast* disponíveis) | CNPJ ativo, contrato social, comprovante de endereço da empresa e validação de identidade do representante | Chave guardada nos servidores seguros da Microsoft na nuvem (HSM), sem precisar de pen drive/token físico |
| **Certificado Tradicional OV ou EV** *(DigiCert, Sectigo, SSL.com, etc.)* | **US$ 200 a US$ 600+ por ano** *(mais envio de token USB físico no caso de EV)* | **Sim** | CNPJ, documentos societários, telefone comercial verificável e chamada de confirmação | Gera/envia certificado em arquivo `.pfx` (OV legado) ou exige token USB físico / HSM em nuvem |

---

## Como ativar no futuro (sem mexer no código)

Tudo já está preparado e desligado por padrão em `.github/workflows/build.yml`. Quando contratar um certificado:

1. Abra o repositório no GitHub → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**.
2. Para certificado `.pfx` em base64, cadastre:
   - `CSC_LINK` *(conteúdo do certificado em base64)*
   - `CSC_KEY_PASSWORD` *(senha do certificado)*
3. Ou, se usar **Azure Artifact Signing**, cadastre:
   - `AZURE_CLIENT_ID`
   - `AZURE_TENANT_ID`
   - `AZURE_CLIENT_SECRET`
4. Na próxima publicação, o robô do GitHub passará a assinar o `.exe` automaticamente; se nenhum desses segredos existir, ele continua gerando o instalador sem assinatura normalmente.
