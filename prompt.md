# Projeto: Portfólio "Desktop XP" — Jéssica Lopes

## Contexto
Sou desenvolvedora e quero um site de portfólio interativo que imite a
experiência de um desktop estilo Windows XP (anos 2000: barra de tarefas azul,
botão Iniciar verde, janelas com barra de título azul arredondada, ícones na
área de trabalho). A peça central é meu jogo "Help Jessica Get a Job"
(Phaser 3 + Vite, pixel art), que já existe em outro repositório.

Público principal: recrutadores e tech leads em Dublin. Eles têm pouco tempo,
então o conteúdo profissional (CV, projetos, contato) tem que estar a no
máximo 1 clique, mesmo com o jogo aberto.

## Stack e restrições técnicas
- Portfólio em HTML, CSS e JavaScript puros (ES modules), com Vite só como
  dev server/build. Sem framework, sem backend.
- Pode usar a lib XP.css (MIT) como base visual, ou CSS próprio. [AJUSTE: escolher]
- Site 100% estático, hospedado de graça.
- Meta: shell do desktop (sem o jogo) < 300 KB e interativo em < 1,5 s.
- Todo o conteúdo (programas, projetos, artigos, playlist, dashboards) vem de
  arquivos JSON em /data, para eu adicionar itens sem mexer no código.

## Integração com o jogo (repositório separado)
- O jogo fica no repositório `job-seek-game` e é publicado sozinho em
  [AJUSTE: URL do jogo, ex. jessicalopesvs.github.io/job-seek-game/].
- O portfólio carrega o jogo por <iframe src="GAME_URL"> definido em
  /data/apps.json. Não copiar o código do jogo para este repositório.
- Resolução nativa do jogo: 480×270 (Phaser Scale.FIT). A área de conteúdo
  da janela deve manter 16:9. Tamanho padrão 960×540 (2×). Ao maximizar,
  usar o maior múltiplo inteiro que cabe na tela. Usar
  `image-rendering: pixelated` se necessário.
- Foco do teclado: o jogo só usa teclado e pausa quando perde o foco.
  Quando a janela do jogo for ativada (clique na barra de título, na
  taskbar ou ao abrir), chamar `iframe.contentWindow.focus()`. Mostrar um
  overlay "Click to play" sobre o iframe quando ele não tiver foco.
- Minimizar ou fechar a janela do jogo deve pausar/parar o áudio. Se for
  preciso, enviar `postMessage({ type: 'pause' })` para o iframe.
  [AJUSTE: depois adiciono o listener no jogo, liste o que precisa mudar lá]
- Atributos do iframe: `allow="autoplay; fullscreen"`, `loading="eager"`
  (só para o jogo), título acessível.
- Botão "Controls" no menu da janela mostrando os atalhos: A/D ou ←/→ andar,
  Space pular, J atirar, K especial, L dash, Esc/P pausar.

## Direitos autorais / marca (obrigatório)
- NÃO usar a foto "Bliss" original, o logo do Windows, nem nomes "Windows",
  "Microsoft", "Winamp", "Internet Explorer". Criar equivalentes genéricos:
  wallpaper próprio (gradiente céu azul + colina verde em SVG/CSS), botão
  "start" com ícone próprio, player chamado "JessAmp" ou similar.
- Ícones: pack de licença aberta ou SVG próprios. Listar a licença de cada
  asset em CREDITS.md.

## Comportamento ao abrir o site
1. Tela de boot curta (máx. 1,5 s, com botão "skip", e pulada direto se o
   usuário já visitou antes — localStorage dentro de try/catch).
2. O desktop aparece e a janela do jogo abre JÁ em foco, centralizada.
3. Enquanto o jogo carrega (é pesado), o desktop e os outros programas já
   funcionam. Mostrar barra de progresso estilo XP dentro da janela até o
   evento load do iframe.
4. Ao lado do jogo, um balão de notificação da bandeja (estilo XP) com
   "Recruiter? Open my CV →" que abre o CV com um clique e some sozinho
   depois de 8 s.

## Sistema de janelas (window manager)
- Janelas arrastáveis pela barra de título, redimensionáveis pelos cantos
  (exceto o jogo, que redimensiona mantendo 16:9).
- Botões minimizar / maximizar / fechar funcionando.
- Clique traz a janela para frente (z-index). Janela ativa com barra de título
  mais forte, inativa mais apagada.
- Cada janela aberta tem botão na barra de tarefas; clicar minimiza/restaura.
- Abrir o mesmo programa duas vezes foca a janela existente.
- Duplo clique no ícone do desktop abre o programa (no touch: toque único).
- Menu Iniciar com a lista de programas + "Shut down" (easter egg: tela
  "It is now safe to turn off your computer" com botão para voltar).
- Relógio real na bandeja do sistema.
- Deep links: o hash da URL abre o programa direto
  (site.com/#cv, site.com/#projects). Com hash, o jogo NÃO abre em foco
  automaticamente (fica minimizado na taskbar).

## Programas / pastas na área de trabalho
1. **Help Jessica Get a Job (jogo)** — iframe descrito acima. Menu
   "Help > About" contando como o jogo foi feito (Phaser 3, Vite, Vitest,
   pixel art, link do repositório).
2. **My CV** — visual de documento estilo "WordPad". Conteúdo em HTML real
   (não imagem) + botão "Download PDF". [AJUSTE: caminho do PDF]
3. **Articles** — janela estilo "Explorer" com a pasta de artigos. Cada
   item abre link externo ou um leitor interno de markdown.
   Dados em /data/articles.json (título, data, resumo, url, tags).
4. **Playlist** — player retrô estilo anos 2000 (nome genérico) com embed
   do Spotify ou YouTube. [AJUSTE: link da playlist]. Nada toca sozinho.
   Ao dar play na playlist, pausar o jogo (e vice-versa).
5. **Git / Projects** — janela "Explorer" com uma pasta por repositório:
   nome, descrição, linguagens, estrelas, link do repo e do deploy.
   Dados em /data/repos.json, gerado por um GitHub Action agendado que chama
   a API do GitHub. Projetos em destaque fixos no topo.
   [AJUSTE: usuário GitHub e lista de destaque]
6. **Dashboards** — galeria com thumbnails. Ao abrir, carrega o embed
   público (Power BI / Tableau Public / Looker Studio) em iframe lazy.
   [AJUSTE: URLs]
7. **About me / My Computer** — foto, bio curta, stack, idiomas, localização.
8. **Contact** — e-mail (mailto), LinkedIn, GitHub. Sem formulário.
9. **Recycle Bin** — easter egg (ex.: "rejection_email_final_v3.txt").

## Mobile (abaixo de 768 px ou sem teclado físico)
- Não tentar arrastar janelas. O desktop vira grade de ícones e cada
  programa abre em tela cheia com botão "voltar".
- O jogo NÃO abre automaticamente no mobile (não carregar os ~MB do jogo).
  O ícone do jogo abre uma janela com GIF/vídeo curto do gameplay e a
  mensagem "Best played on a computer with a keyboard" + botão "Send me the
  link" (mailto com a URL para o próprio usuário).

## Acessibilidade e SEO
- Navegação por teclado (Tab entre ícones, Enter abre, Esc fecha a janela
  ativa, exceto quando o foco estiver dentro do jogo).
- Roles ARIA nas janelas (role="dialog", aria-label).
- Respeitar prefers-reduced-motion.
- <noscript> e conteúdo HTML mínimo com nome, cargo, links e CV.
- Meta tags Open Graph com imagem de preview (screenshot do desktop).

## Estrutura de pastas esperada
/index.html
/css/ (xp-theme.css, desktop.css, windows.css)
/js/ (main.js, window-manager.js, taskbar.js, start-menu.js, apps/*.js)
/data/ (apps.json, articles.json, repos.json, dashboards.json, playlist.json)
/assets/ (icons, wallpaper, cv.pdf, og-image.png, game-preview.webm)
/.github/workflows/ (deploy.yml, update-repos.yml)
README.md, CREDITS.md

## Tarefas no repositório do jogo (listar separado, não implementar aqui)
- Listener de postMessage para pause/resume vindo do portfólio.
- Reencodar as músicas (hoje 4–6,5 MB cada) para reduzir o build de ~47 MB.
- Garantir que help-jessica-beta.zip não vá para o git.

## Entregáveis
1. Código completo e comentado.
2. README com: rodar local, adicionar projeto/artigo pelo JSON, deploy.
3. Checklist de testes manuais (Chrome/Firefox/Safari, mobile, foco do
   teclado no jogo, deep links).

Comece pelo window manager e pelo desktop com o jogo aberto. Depois
implemente um programa de cada vez. Mostre o resultado a cada etapa.