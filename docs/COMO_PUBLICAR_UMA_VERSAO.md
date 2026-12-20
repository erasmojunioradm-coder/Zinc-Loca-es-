# Como publicar uma nova versão do ZiNC (Passo a passo sem programação)

Este guia mostra, clique a clique, como transformar alterações feitas aqui no AI Studio nos instaladores prontos do **Windows (`.exe`)** e **Linux (`.deb`)** dentro do GitHub.

---

## Parte 1 — Ligar o AI Studio ao seu GitHub (só na primeira vez)

1. Crie uma conta gratuita no **GitHub** (`https://github.com`) se ainda não tiver.
2. Aqui no **AI Studio**, procure o botão de **GitHub** no canto superior direito (ou peça no chat: *"quero enviar para o GitHub"*).
3. Autorize o acesso à sua conta do GitHub e escolha criar o repositório com o nome **`zinc-decor-festas`** (recomendado **público** ou privado — se for privado, configure depois o token em *Configurações > Atualizações* dentro do ZiNC).
4. Clique para **enviar / sincronizar** o projeto.

> **Importante — se a pasta oculta `.github` não aparecer no GitHub:**  
> Algumas ferramentas não enviam pastas que começam com ponto (`.github`). Confira no site do GitHub se existe a pasta **`.github/workflows/build.yml`**.  
> Se **não existir**, crie em 1 minuto direto pelo navegador:
> 1. Entre no seu repositório no site `github.com`.
> 2. Clique em **Add file** → **Create new file**.
> 3. No campo de nome do arquivo, digite exatamente: `.github/workflows/build.yml` (quando você digita a `/`, o GitHub cria as pastas sozinho).
> 4. Copie todo o conteúdo do arquivo `.github/workflows/build.yml` deste projeto e cole lá.
> 5. Clique em **Commit changes** (botão verde).

---

## Parte 2 — Como lançar uma nova versão no dia a dia

O robô do GitHub só cria um novo instalador quando o número da versão sobe (por exemplo, de `1.20.0` para `1.20.1` ou `1.21.0`).

1. Peça aqui no chat ou confira que foram atualizados:
   - `package.json` → novo número em `"version"` (ex.: `"1.20.1"`);
   - `RELEASE_NOTES.md` → o que mudou em português simples;
   - `CHANGELOG.md` → registro histórico da mudança.
2. Clique para **sincronizar / enviar para o GitHub** no ramo `main`.
3. O GitHub iniciará o robô automático na mesma hora!

---

## Parte 3 — Conferir o robô trabalhando (aba "Actions")

1. Abra seu repositório no GitHub pelo navegador.
2. Clique na aba **Actions** no menu superior.
3. Clique no item mais recente no topo da lista (ex.: *"Construir e publicar instaladores"*).
4. Você verá 4 etapas em sequência:
   - **testar** → confere digitação, qualidade e todos os testes automáticos (cálculos, agenda, disponibilidade, backup e migrações).
   - **preparar** → verifica se essa versão já foi lançada e cria o rascunho.
   - **construir** → constrói em paralelo o instalador do **Windows** e do **Linux** (leva cerca de 4 a 8 minutos).
   - **publicar** → libera os arquivos na página oficial de **Releases**.
5. Quando todas ficarem com um **sinal verde (✓)**, os instaladores estão prontos!

---

## Parte 4 — O que fazer se aparecer um "X vermelho" na aba Actions

Se qualquer teste falhar, o GitHub trava por segurança **antes de publicar** e mostra um **X vermelho** (nenhum cliente recebe versão quebrada!).

1. Na aba **Actions**, clique na execução com o **X vermelho**.
2. Clique no bloco que ficou vermelho (ex.: `testar` ou `construir`).
3. Clique na linha marcada com erro para abrir os detalhes e copie o texto em vermelho.
4. Volte aqui no chat do ZiNC e cole o erro com a instrução:
   > *"Apareceu este erro na aba Actions do GitHub ao tentar gerar a versão. Corrija sem remover nenhuma função existente."*
5. Assim que for corrigido, envie novamente para o GitHub.

---

## Parte 5 — Baixar os instaladores (aba "Releases")

1. Na página inicial do seu repositório no GitHub, olhe a coluna da direita e clique em **Releases** (ou em **Latest**).
2. Ali você verá:
   - **`ZiNC-Setup-X.Y.Z.exe`** → instalador para **Windows**
   - **`latest.yml`** → arquivo usado pelo ZiNC no Windows para atualizar sozinho
   - **`zinc-decor-festas_X.Y.Z_amd64.deb`** → instalador para **Linux (Pop!_OS / Ubuntu)**
   - E todo o texto do arquivo `RELEASE_NOTES.md` logo acima dos downloads.

> Nas próximas versões, quem já tem o ZiNC instalado receberá o aviso automático no cartão roxo do **Painel** e no **Sino de Alertas**, sem precisar ir ao site do GitHub.

---

## Parte 6 — Como instalar no Windows e no Linux (Pop!_OS / Ubuntu)

### No Windows (`ZiNC-Setup-X.Y.Z.exe`)
1. Dê um duplo clique no arquivo `.exe` baixado.
2. **Se aparecer a tela azul *"O Windows protegeu o computador" / "Editor desconhecido"*:**
   - Isso é normal em programas novos sem certificado pago da Microsoft (não significa vírus).
   - Clique em **Mais informações** e depois no botão **Executar assim mesmo**.
3. Avance no assistente, escolha a pasta (se desejar) e mantenha marcados os atalhos na Área de Trabalho e no Menu Iniciar.

### No Linux Pop!_OS ou Ubuntu (`zinc-decor-festas_X.Y.Z_amd64.deb`)
- **Jeito visual (mais fácil):** dê um **duplo clique** no arquivo `.deb` baixado; ele abrirá na loja/instalador Eddy do Pop!_OS. Clique em **Instalar** e digite sua senha.
- **Pelo Terminal (alternativa garantida):** abra o Terminal na pasta `Downloads` e rode:
  ```bash
  sudo apt update
  sudo apt install ./zinc-decor-festas_*.deb
  ```
- Depois de instalado, o ícone dourado do **ZiNC Decor & Festas** aparecerá no menu de aplicativos na categoria **Escritório (Office)**.

---

## Parte 7 — Ícone personalizado

Os ícones atuais foram gerados automaticamente em `build/icon.png` (`1024×1024`) e `build/icons/` (`128`, `256`, `512` e `1024px`) a partir da coroa dourada do ZiNC.  
Se quiser trocar no futuro, basta substituir o arquivo **`build/icon.png`** por outro PNG quadrado (`1024×1024`) com o mesmo nome (e copiar para `build/icons/`).
