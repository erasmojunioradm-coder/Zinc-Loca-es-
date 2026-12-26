# LocaDecora Er. Jr — prompts para remover a ZiNC por completo

Base: o último ZIP enviado (versão 1.30.8, com as correções das rodadas anteriores). O seu sistema original não foi alterado.

> **Versão revisada.** A outra IA leu este arquivo e apontou 6 pontos. Conferi todos no código e acrescentei os ajustes: a publicação no GitHub agora é a **última** etapa (Tarefa 13B), o ícone-fonte sai de uma pasta que será apagada, há duas configurações de empacotamento a alinhar e o seu nome aparece em 14 arquivos do código.

## Pare e confirme antes de usar este arquivo

Este arquivo **apaga a marca ZiNC de tudo**: telas, documentos, logo, instalador e também os nomes internos do código. Por isso, os dados de qualquer instalação antiga deixam de abrir (os nomes onde ficam guardados mudam).

**Use este arquivo somente se não existir nenhum dado real da ZiNC (clientes, locações, caixa) que você precise continuar usando.** Se existir, use o arquivo anterior, `prompts-locadecora-er-jr.md`, que troca só o que o usuário vê e preserva os dados da ZiNC.

## O que muda em relação ao arquivo anterior

- Os nomes internos também mudam, então o código publicado não terá a palavra “zinc” em lugar nenhum.
- O produto passa a ter **repositório novo e limpo** no GitHub, o que também resolve o risco de publicar o histórico antigo.
- Não há compatibilidade com a ZiNC antiga: nem backups, nem a pasta de dados, nem o atualizador.

## O que eu medi no código

- Cerca de 3.200 linhas em 145 arquivos de `src`, 133 linhas em `electron` e 379 linhas em testes.
- 42 chaves de armazenamento `zinc_*`, o banco `zinc.sqlite` e o nome do banco no navegador.
- Componentes visuais com nome ZiNC (ZincButton, ZincCard, ZincInput, ZincModal e outros, mais de 1.800 usos) e os arquivos `ZincPrimitives.tsx` e `ZincLogo.tsx`.
- `window.zincDesktop` (a ponte entre o programa e o Electron, com 27 usos), classes de impressão (`zinc-no-print`, `zinc-tabular`), atributos `data-zinc-*` e variáveis de cor `--color-zinc-*`.
- Imagens e ícone com a marca da ZiNC: o ícone do instalador (`incozinc_*.png`), `zinc_logo_*.jpg` e `zinc_crown_emblem.png`.
- O workflow de publicação (“ZiNC v...”) e o script de ícones.
- Ao contrário do que eu temia, as cores não usam as classes padrão “zinc” do Tailwind, então uma troca de nomes não quebra o visual por esse motivo.

## O que você precisa providenciar

1. **Ícone e logo do LocaDecora Er. Jr** (imagens). Enquanto não tiver, a IA pode criar um ícone provisório simples; você troca depois.
2. **Repositório novo no GitHub.** Só crie e envie o código na Tarefa 13B, **depois** da limpeza e do teste final. Tudo o que for enviado fica gravado no histórico do repositório, mesmo que você apague depois. Até lá, escolha apenas o nome do repositório.
3. **Licença** (Tarefa 10): MIT, Apache-2.0 ou GPL-3.0. Evite licenças “não comercial”, porque impedem as empresas de usar. Fale com um advogado se tiver dúvida.
4. **Nome:** consulte um advogado ou o INPI para ver se “LocaDecora Er. Jr” já está registrado.
5. **Segurança da conta do GitHub:** ative a verificação em duas etapas. Quem controla a conta controla as atualizações que chegam aos usuários.

## Como usar

- Faça uma **cópia do ZIP** antes de começar e outra depois de cada tarefa. As Tarefas 5, 6 e 7 mudam muitos arquivos de uma vez e são as mais arriscadas.
- Cole o **Prompt de regras** (abaixo) no começo de cada conversa e envie **uma tarefa por vez**, na ordem.
- Faça o “Como testar”. Se algo quebrar, volte à cópia anterior.
- Não aumente a versão nem envie nada ao GitHub até a Tarefa 13 estar aprovada. O envio acontece só na Tarefa 13B.
- Depois das Tarefas 5, 6, 7 e 13, pode me enviar o ZIP que eu confiro.

---

## Prompt de regras (limpeza total)

```
Atue como engenheiro de software sênior. Este sistema (React, TypeScript, Electron) foi criado para uma empresa chamada ZiNC Decor & Festas e vai virar o produto público e gratuito "LocaDecora Er. Jr", para qualquer empresa. A marca ZiNC deve desaparecer COMPLETAMENTE do produto. A prioridade é NÃO QUEBRAR o funcionamento.

REGRAS PARA TODAS AS TAREFAS:
1. Faça somente a tarefa enviada. Não refatore além do pedido, não troque bibliotecas e não mude o visual além do pedido.
2. As renomeações são MECÂNICAS: não podem mudar o comportamento. A cada etapa, typecheck, testes e build precisam passar antes de continuar. Se algo falhar, pare e me avise em vez de improvisar remendos.
3. Não há dados da ZiNC a preservar. Não crie compatibilidade com os nomes antigos, a menos que a tarefa peça.
4. Valores padrão nunca podem sobrescrever dados já salvos de uma empresa.
5. Antes de alterar, confirme no código o que será mexido, explique o plano em linguagem simples (arquivos e riscos) e espere eu responder "pode fazer".
6. Quando fizer sentido, crie um teste que falhe antes e passe depois. Não enfraqueça testes: ajuste um teste somente quando ele verifica um nome que mudou de propósito.
7. Ao terminar, rode: node scripts/ensure-icons.mjs && npm run typecheck && npm test && npm run build
8. Se não puder rodar comandos, diga claramente. Nunca afirme que testou sem ter testado.
9. Não aumente a versão nem envie nada para o GitHub até eu pedir.
10. No final, liste o que mudou e o que devo testar na tela.
```

---

## Fase 1 — Preparação

### Tarefa 1 — Inventário de tudo que é “ZiNC” (a IA só lê)

```
Não altere nenhum arquivo. Faça o inventário de todas as ocorrências de "zinc" (sem diferenciar maiúsculas) em TODO o projeto, exceto node_modules, dist e .aistudio: src, electron, server.ts, scripts, tests, docs, public, index.html, package.json, package-lock.json, bun.lock (se existir), electron-builder.yml, .github e o README. Inclua também NOMES de arquivos e pastas com "zinc" e imagens com a marca ZiNC.
Classifique em: (A) texto visível ao usuário; (B) dados padrão e de demonstração; (C) nomes internos de armazenamento (chaves zinc_*, zinc.sqlite, nome do banco do navegador, nomes de tabelas); (D) nomes internos de código (componentes, constantes, window.zincDesktop, classes CSS, atributos data-zinc-*, variáveis --color-zinc-*, nomes de arquivos); (E) identidade do pacote, instalador, atualizador e repositório; (F) imagens e ícones; (G) documentação e testes.
Entregue uma tabela por categoria (arquivo, linha, texto) e uma lista de nomes novos que NÃO colidem com nomes que já existem (por exemplo, APP_VERSION já existe em src/design/tokens.ts).
```

Como testar: nada. Leia a tabela; ela guia as tarefas seguintes.

---

## Fase 2 — Marca e textos visíveis

### Tarefa 2 — Central de marca

```
Crie src/config/brand.config.ts como ÚNICA fonte do nome do produto:
- productName: "LocaDecora Er. Jr"; shortName: "LocaDecora"; tagline curta (me proponha uma);
- copyright: "© {ano} LocaDecora Er. Jr"; rodapé dos documentos: "Gerado pelo LocaDecora Er. Jr";
- supportContact e projectUrl: deixe como placeholders; eu preencho depois.
O arquivo precisa ser TypeScript puro: não pode importar React, CSS, imagens nem hooks, porque o programa principal do Electron (electron/main.ts) também o lê e é montado separadamente do restante.
Nesta tarefa só crie o arquivo e use-o em dois lugares simples (título da janela e tela de login), para provar que funciona.
```

Como testar: a janela e a tela de login mostram “LocaDecora Er. Jr”.

### Tarefa 3 — Trocar todos os textos e a logo visíveis

```
Com base na categoria A e F do inventário, troque "ZiNC" por textos vindos de src/config/brand.config.ts em: barra lateral, login, tela "Sobre", ajuda, assistente, cabeçalho e rodapé de orçamentos, contratos, recibos, checklists e vitrine, mensagens de erro e avisos, e-mails e mensagens de WhatsApp de exemplo.
Troque também o index.html (título da página, og:title e favicon) e confira que nenhum caminho de imagem fica quebrado: ZincLogo.tsx e LoginOverlay.tsx carregam zinc_logo_3d_*.jpg e zinc_crown_emblem.png.
Substitua a logo ZiNC (src/components/brand/ZincLogo.tsx e as imagens zinc_logo_*.jpg e zinc_crown_emblem.png) por um componente de logo do produto. Enquanto eu não enviar a logo definitiva, use um emblema provisório simples com as letras "LD" e o nome. Troque também os textos que descrevem cores como "tipografia ZiNC" (src/design/tokens.ts).
Não mude os nomes internos nesta tarefa. Não confunda: o nome do PRODUTO é LocaDecora Er. Jr; o nome da EMPRESA que usa o sistema vem dos dados cadastrados por ela.
Ajuste somente os testes que verificam texto visível alterado de propósito.
```

Como testar: percorra as telas, imprima um contrato e um orçamento. Não deve aparecer “ZiNC” em lugar nenhum.

### Tarefa 4 — Empresa genérica e demonstração neutra

```
1. src/modules/acesso/defaults.ts (DEFAULT_COMPANY_INFO) traz nome, razão social, CNPJ de exemplo, telefone, e-mail, endereço, cidade e Instagram da ZiNC. Deixe tudo neutro e vazio (ou "Sua empresa"). O assistente de primeiro uso já coleta os dados reais: confirme que pede nome, razão social, CNPJ/CPF, telefone, e-mail, endereço, cidade, Instagram e Pix, e que contratos, orçamentos, recibos, WhatsApp, vitrine e checklists usam esses dados.
2. Troque os valores reserva "ZiNC Decor & Festas" (por exemplo em src/modules/contratos/contractGenerator.ts) por um texto neutro. Cláusulas com cidade ou foro fixos devem usar a cidade cadastrada.
3. Dados de demonstração: o nome do autor aparece como responsável em 14 arquivos (por exemplo DEMO_USER_NAME em src/design/tokens.ts, e os padrões de agenda, locação, aditivos, operação e WhatsApp). Troque por nomes fictícios neutros ("Responsável Exemplo"). Troque também nomes, e-mails (principalmente de domínios que podem existir, como zinc.com.br) e textos por dados fictícios neutros ("Cliente Exemplo", example.com). Mantenha a lógica de IDs e marcadores que a limpeza de demonstração usa; se algum ID tiver "zinc", renomeie de forma consistente em dados, limpeza e testes.
4. Garanta que dados salvos nunca são sobrescritos pelos padrões novos.
Rode os testes da limpeza de demonstração e do assistente de primeiro uso.
```

Como testar: instale numa pasta nova, passe pelo assistente com uma empresa fictícia (“Festas da Ana”) e confira se o nome dela aparece em contrato, orçamento e WhatsApp.

---

## Fase 3 — Renomear os nomes internos (3 etapas, uma cópia de ZIP entre cada)

### Tarefa 5 — Dados e arquivos de armazenamento

```
Renomeie TODOS os nomes internos de armazenamento que contêm "zinc", definindo o prefixo em UMA constante central:
- as 42 chaves "zinc_*" do armazenamento (inclusive as de controle, como o recibo de migração, o modo treinamento, as chaves de backup e as de tema);
- o banco local "zinc.sqlite" (electron/main.ts e electron/sqliteBridge.ts) e o nome do banco do navegador (Dexie/IndexedDB);
- nomes de tabelas e de esquema que contenham zinc (ZINC_TABLES, ZINC_SCHEMA_VERSION e afins);
- nomes de arquivos dentro dos backups (por exemplo "zinc-database-snapshot.json") e prefixos de nomes de arquivos de backup;
- o campo "produto" e "versaoZiNC" do manifesto do backup.
Procure também chaves montadas por texto ou concatenação. Atualize o código, os testes e as fixtures juntos. Não mude comportamento.
Teste: nenhuma ocorrência de "zinc_" ou "zinc.sqlite" restante; abrir, cadastrar, fechar e reabrir mantém os dados; backup e restauração; migração para o banco; limpeza de demonstração; modo treinamento.
```

Como testar: instalação nova: cadastre um cliente, feche e reabra, faça backup e restaure. Instalações antigas (inclusive de teste) abrirão vazias, o que é esperado.

### Tarefa 6 — Nomes no código (componentes, ponte com o Electron, CSS)

```
Renomeie os nomes internos de código que contêm "zinc", sem mudar comportamento nem visual:
- componentes ZincButton, ZincCard, ZincInput, ZincStatusTag, ZincSelect, ZincModal, ZincTabs, ZincPagination e os demais Zinc*, e os arquivos ZincPrimitives.tsx e ZincLogo.tsx (use um prefixo curto e neutro, como "Ui"; confira que cada nome novo não colide com um existente);
- constantes ZINC_VERSION e afins (cuidado: APP_VERSION já existe; escolha PRODUCT_VERSION ou outro nome livre);
- window.zincDesktop, em electron/preload.ts, na declaração de tipos e em todos os usos;
- classes CSS (zinc-tabular, zinc-no-print, zinc-print-keep e outras), atributos data-zinc-* (impressão) e variáveis --color-zinc-* em src/index.css, src/shared/utils/printDocument.ts e nos componentes;
- nomes de arquivos de imagens, se ainda restar algum;
- em server.ts, o cookie de sessão "zinc_session" e o cabeçalho "x-zinc-csrf-token", renomeados junto com todo o código que os usa;
- o repositório padrão de catálogo da vitrine (src/modules/vitrine/vitrineStore.ts, githubVitrineRepo), que hoje aponta para uma conta pessoal e usa "zinc" no nome.
Faça em lotes pequenos (por exemplo um grupo de nomes por vez), rodando typecheck e testes a cada lote.
O compilador não acusa nomes de classes CSS nem atributos escritos em texto: crie um teste (por exemplo tests/cssClassConsistency.test.ts) que varre os arquivos .tsx, junta as classes e atributos personalizados usados e confirma que cada um existe em src/index.css (e o inverso para as regras de impressão).
```

Como testar: use o programa normalmente e **imprima** um contrato, um orçamento e um relatório. O layout de impressão deve estar igual ao de antes.

### Tarefa 7 — Pacote, instalador, atualizador e pasta de dados

```
O empacotamento está configurado em DOIS lugares: o bloco "build" do package.json (que também tem os campos "name", "productName" e "desktopName": "zinc-decor-festas.desktop") e o electron-builder.yml. Os dois precisam ficar alinhados. Primeiro me diga qual dos dois o electron-builder realmente usa neste projeto e se o outro é redundante; só remova um deles se eu autorizar.
1. package.json: name "locadecora", productName "LocaDecora Er. Jr", desktopName "locadecora.desktop", description neutra, author conforme eu indicar depois (Tarefa 12B). Regenere o package-lock.json e o bun.lock (se existir) para o novo nome, sem atualizar versões de bibliotecas.
2. electron-builder (nos dois lugares): productName, shortcutName, copyright, executableName "locadecora", appId novo (me proponha um, no formato br.com.locadecora.app), artifactName do Windows "LocaDecora-Setup-${version}.${ext}", nome do pacote .deb "locadecora" e o campo maintainer (hoje com nome completo e e-mail pessoais: use o que eu indicar na Tarefa 12B). Confira que a pasta de dados passa a se chamar "LocaDecora" (ela vem do nome do produto; comprove com teste ou leitura do código).
3. O atualizador (electron/main.ts, perto da linha 1091, e src/modules/backup/githubUpdateService.ts, perto da linha 40) deve procurar "LocaDecora-Setup-*.exe". Remova o padrão antigo "ZiNC-Setup". Mantenha a verificação obrigatória do hash e o limite de 500 MB. A "release simulada" de githubUpdateService.ts também cita ZiNC-Setup, zinc-decor-festas e o repositório antigo: troque pelos nomes novos.
4. ÍCONE: hoje scripts/ensure-icons.mjs lê o ícone de public/assets/aistudio/incozinc_4cb5157a.png, uma pasta que será apagada na limpeza (Tarefa 12B), e o empacotador a exclui do instalador. Coloque o novo ícone-fonte (o meu, se eu enviar; se não, um provisório simples com as letras "LD") em uma pasta neutra e permanente, como branding/icon.png, e atualize ensure-icons.mjs, public/favicon.png e o index.html. Confirme que npm run build e npm run dist continuam gerando build/icon.png sem depender de public/assets/aistudio.
5. .github/workflows/build.yml: o título "ZiNC v$VERSAO" passa a "LocaDecora v$VERSAO"; qualquer outro texto ZiNC também.
Não publique nada. Rode os testes e crie um teste para o padrão de nome do instalador.
```

Como testar: gere o instalador (`npm run dist`) num computador de teste. O arquivo deve se chamar “LocaDecora-Setup-...”, o programa deve se chamar LocaDecora Er. Jr no menu Iniciar e no desinstalador, o ícone deve ser o novo e os dados devem ficar na pasta “LocaDecora”.

---

## Fase 4 — Repositório, licença, documentação e limpeza (ainda sem publicar)

### Tarefa 8 — Endereço do repositório novo (só configuração, sem enviar nada)

Você só precisa decidir o dono e o nome do repositório (por exemplo `seu-usuario/LocaDecora`). **Não crie nem envie nada ao GitHub agora**: isso fica para a Tarefa 13B.

```
Em src/config/app.config.ts, troque o dono e o nome do repositório de atualizações do GitHub para: [dono/repositório novo: ESCREVA AQUI]. Troque também todos os links do README, dos documentos e do código que apontem para o repositório antigo. Não publique nada, não crie versão e não envie nada ao GitHub.
Crie um teste que garanta que não existe mais nenhuma referência ao repositório antigo no projeto.
```

Como testar: o teste novo passa e a build funciona.

### Tarefa 9 — Logo e cores da empresa (opcional, recurso novo)

Hoje a empresa que usa o sistema não tem campo de logo. Esta tarefa é maior que as anteriores; faça só depois de tudo estável.

```
Crie o recurso de logo da empresa: campo "Logo" nos dados da empresa (Administração), com envio de imagem PNG/JPG, redimensionada para no máximo 600 px de largura e cerca de 300 KB, guardada pelo mesmo mecanismo de dados do sistema (src/shared/storage/safeLocalStorage.ts e o banco), e incluída no backup e na restauração.
Use a logo da empresa no cabeçalho de orçamentos, contratos, recibos, checklists e vitrine. Sem logo, mostre o nome da empresa em texto. A logo da empresa nunca substitui a marca do produto nas telas do programa.
Crie testes: salvar a logo, restaurar um backup com logo e gerar um documento sem logo.
```

Como testar: envie uma logo, imprima um orçamento e faça backup e restauração.

### Tarefa 10 — Licença aberta, avisos legais e privacidade (rascunhos)

```
Prepare os documentos de um software GRATUITO e PÚBLICO, para qualquer empresa usar. Escreva em cada documento "rascunho: não é aconselhamento jurídico".
1. LICENSE: use a licença que eu escolher: [MIT / Apache-2.0 / GPL-3.0: ESCREVA AQUI], com o texto oficial padrão, o ano atual e o titular: [ESCREVA AQUI].
2. package.json: troque "license": "UNLICENSED" pelo identificador da licença escolhida.
3. THIRD_PARTY_LICENSES.md: liste as bibliotecas de produção (inclusive as que vêm dentro delas) com nome, versão, licença e endereço, e as fontes @fontsource (OFL). Me avise se alguma tiver licença incompatível com a escolhida.
4. docs/TERMOS_DE_USO.md: software gratuito, fornecido "no estado em que está", sem garantia e sem promessa de suporte; cada empresa é responsável pelos próprios dados, backups e obrigações legais (contratos, fiscais, LGPD).
5. docs/POLITICA_DE_PRIVACIDADE.md: os dados ficam no computador de cada empresa; o autor não coleta nem recebe dados dos clientes finais; cada empresa é a controladora dos dados (LGPD); liste o que vai à internet (consulta de CEP, verificação de atualizações no GitHub, WhatsApp se ativado).
6. SECURITY.md: como avisar sobre uma falha de segurança de forma privada.
7. Uma tela "Sobre" no sistema (nome, versão, licença, link do projeto, aviso "sem garantia"), lendo src/config/brand.config.ts. Os modelos de contrato devem avisar que são exemplos e que a empresa deve revisá-los com um advogado.
Não altere o resto do código.
```

Como testar: leia os rascunhos e abra a tela “Sobre”. **Mostre os textos a um advogado antes de divulgar.**

### Tarefa 11 — Documentação para o público

```
Reescreva README.md para quem chega pelo GitHub: o que é o LocaDecora Er. Jr, para quem serve, capturas de tela (sem dados reais), como baixar e instalar, como pedir ajuda ou relatar um erro, aviso de "sem garantia" e link da licença. Deixe a parte técnica em docs/PARA_DESENVOLVEDORES.md.
Crie docs/GUIA_DO_NOVO_CLIENTE.md em linguagem simples: instalar (inclusive o aviso "editor desconhecido" do Windows, que aparece porque o instalador não é assinado, e como conferir o SHA-256 do instalador), primeiro uso (criar administrador e dados da empresa), cadastrar produtos, fazer a primeira locação, fazer backup e restaurar.
Atualize docs/COMO_PUBLICAR_UMA_VERSAO.md para publicar um arquivo SHA256SUMS.txt junto de cada release.
Os documentos internos que citam a ZiNC (o Guia Mestre, o dossiê, a memória do projeto, o relatório de segurança, os arquivos prompts-correcao-*.md) ou serão reescritos sem a ZiNC ou ficarão FORA do repositório público: liste cada um e me pergunte qual das duas opções prefiro.
CHANGELOG e RELEASE_NOTES: o histórico antigo não deve aparecer com o nome ZiNC; proponha um recomeço limpo (versão inicial do produto) para eu aprovar.
Não aumente a versão.
```

### Tarefa 12 — Limpeza antes de publicar (a IA só lê e relata)

Na minha verificação rápida, não encontrei senhas nem chaves de acesso no código. Encontrei e-mails de exemplo com domínios que podem ser reais, o seu e-mail pessoal em 3 lugares e a pasta `.aistudio/` (cerca de 4 MB de registros e capturas de tela da ferramenta de IA).

```
Não altere nenhum arquivo. O código será publicado em um repositório PÚBLICO e NOVO. Liste cada achado com arquivo, linha e gravidade:
1. Segredos: tokens, senhas, chaves de API, certificados, arquivos .env.
2. Dados pessoais ou reais: e-mails (principalmente de exemplo com domínios que podem existir), telefones, CNPJ/CPF, endereços, chaves Pix e nomes de pessoas reais, em código, testes, demonstração, documentos e imagens (inclusive capturas de tela).
3. Pasta .aistudio/ e imagens em public/assets/aistudio/: o que há dentro, se mostra dados reais e se deve ficar fora do repositório.
4. O nome e o e-mail do autor em package.json, README, app.config.ts e outros lugares.
5. O que o .gitignore protege e o que falta (por exemplo .aistudio/).
6. O workflow em .github/workflows: confirme que só usa segredos guardados no GitHub, nunca valores escritos no arquivo.
7. Qualquer ocorrência de "zinc" (sem diferenciar maiúsculas) que ainda reste, em arquivos ou nomes de arquivos.
Não apague nada e não publique nada sem a minha autorização.
```

### Tarefa 12B — Aplicar a limpeza (só depois de ler o relatório)

Escreva abaixo as suas decisões, apagando o que não valer.

```
Com base no relatório da Tarefa 12, faça somente o que eu autorizar:
1. Remover do projeto estes arquivos e pastas que eu aprovei: [LISTE AQUI, por exemplo .aistudio/ e public/assets/aistudio/]. O ícone-fonte já foi movido na Tarefa 7; confirme que a build continua gerando o ícone depois da remoção.
2. Adicionar ao .gitignore: .aistudio/ e o que o relatório indicar.
3. Autor em package.json e README: [nome e e-mail ou endereço do projeto: ESCREVA AQUI].
4. Trocar os dados pessoais ou reais restantes por dados fictícios neutros, sem mudar IDs nem marcadores dos dados de demonstração.
Depois, rode os testes e a build e liste o que mudou.
```

Como testar: abra o repositório como um estranho e procure o seu telefone, CPF, Pix e e-mails pessoais. Não deve achar nada que você não queira público.

---

## Fase 5 — Verificação final

### Tarefa 13 — Teste final

```
Não altere código de produção. Crie e rode testes automatizados que comprovem:
1. NENHUM "ZiNC": varredura sem diferenciar maiúsculas em TODOS os arquivos do projeto (exceto node_modules, dist e a pasta de relatórios que eu indicar) e em nomes de arquivos e pastas. O resultado deve ser vazio.
2. Instalação nova: abrir sem dados, criar administrador e empresa fictícia, fazer uma locação, fechar, reabrir e conferir que os dados continuam.
3. Duas empresas: duas instalações com pastas de dados diferentes, com empresas diferentes, não misturam nada (nome, clientes, documentos).
4. Backup e restauração entre instalações novas, e limpeza de dados de demonstração preservando dados reais.
5. O instalador gerado se chama LocaDecora-Setup, contém LICENSE e THIRD_PARTY_LICENSES e não contém .aistudio, docs internos nem arquivos de teste.
6. Typecheck, testes e build passam.
Depois, escreva um roteiro manual de 15 minutos, com resultado esperado em cada passo, para eu testar duas empresas fictícias no programa instalado.
```

Como testar: faça o roteiro manual num computador de teste, com cópias. Só depois, peça à IA para definir a versão inicial do produto (sugiro 1.0.0, por ser um produto novo em repositório novo) e preparar a primeira publicação.

### Tarefa 13B — Publicação (só depois das Tarefas 12B e 13 aprovadas)

Esta é a única etapa que torna o código público.

Parte sua, no site do GitHub:
1. Ative a verificação em duas etapas na sua conta.
2. Crie o repositório novo e **vazio**: New repository, o nome escolhido na Tarefa 8, **Public**, sem marcar “Add a README” nem licença.
3. Envie o código limpo (o ZIP aprovado) como a **primeira versão** do repositório, usando a função de GitHub da sua ferramenta de desenvolvimento ou o GitHub Desktop. Não traga o histórico do repositório antigo.

```
Antes de eu enviar ao GitHub, confirme em linguagem simples: (1) nenhuma ocorrência de "zinc" no projeto; (2) o relatório da Tarefa 12 está resolvido, sem dados pessoais, segredos nem a pasta .aistudio; (3) typecheck, testes e build passam. Depois, defina a versão inicial do produto (sugestão: 1.0.0), atualize o CHANGELOG e as notas de versão para o recomeço limpo, e me diga os passos para publicar a primeira release com o instalador e o arquivo SHA256SUMS.txt. Não envie nada ao GitHub por conta própria.
```

Como testar: instale a primeira release num computador limpo e confira que o programa pergunta os dados da empresa, e que a verificação de atualização não dá erro.

---

## Fase 6 — Futuro (não fazer agora)

### Tarefa 14 — Plano para um sistema na internet com várias empresas (a IA só planeja)

```
Não altere nenhum arquivo. Hoje cada empresa tem seu banco local. Gere um relatório em linguagem simples sobre o que seria necessário para uma versão online em que várias empresas usem o mesmo sistema: servidor, banco de dados, separação rigorosa dos dados de cada empresa, login e recuperação de senha, backup, custos mensais, LGPD, atualização, suporte e o que do código atual teria que ser reescrito. Estime esforço e riscos e diga se compensa em relação a manter instalações separadas.
```
