<p align="center">
  <img src="Assets/img/Logo-trackQuest.png" alt="TrackQuest Logo" width="280">
</p>

<h1 align="center">🎮 TrackQuest</h1>

<p align="center">
  <b>Overlay de conquistas do RetroAchievements para OBS Studio.</b>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/versão-1.7-blue" alt="Version">
  <img src="https://img.shields.io/badge/ano-2026-green" alt="Year">
</p>

Acompanhe suas conquistas, progresso, grade de badges, objetivos e efeitos de masterização em tempo real durante suas lives e gravações — tudo dentro de uma fonte de navegador no OBS, sem backend nem dependências externas.

---

## ✨ Funcionalidades

- **🏆 Alerta de conquista** — pop-up animado com badge, título, descrição, jogo, pontos, modo (Hardcore/Softcore) e barra de tempo
- **⭐ Banner e efeitos de masterização** — ao completar 100% hardcore, exibe banner especial com tempo de execução/masterização e dispara chuva de bolinhas/badges com física real, GIF central ou caindo, flash na tela e texto grande customizável
- **📊 Painel de progresso** — card fixo com ícone do jogo (com luz e animações), barra de progresso (softcore/hardcore), 8 estilos de contador, Rich Presence e tempo jogado gravado pelo RA
- **🧩 Grade de badges** — painel visual com todas as conquistas do jogo, efeitos contínuos (rolagem, onda, flutuar, brilho), animação de cabeçada com personagem ao desbloquear e suporte a conquistas não oficiais
- **🎯 Painel de objetivo** — fila de conquistas para focar em live, com avanço automático, faixa de texto rolante personalizável e tradução automática em 6 idiomas
- **🎨 Menu com 6 abas** — Geral, Alerta, Painel de dados, Objetivo, Conquistas e Efeitos (com escala ajustável do menu e seletor visual de cores)
- **✨ Efeitos de borda** — Neon, Pulsar e Luz circulando com 6 cores à escolha
- **🔊 Sons customizáveis** — envie arquivos pelo menu (salvos no IndexedDB), coloque na pasta `Assets/sound/` ou use o beep retrô embutido
- **🧲 Ímã inteligente** — painéis (alerta, progresso, objetivo, grade, GIF e texto de masterização) grudam nas bordas da tela e entre si ao arrastar (segure `Alt` para soltar)

---

## 🚀 Instalação

### 1. Obtenha sua API Key do RetroAchievements

1. Acesse [retroachievements.org](https://retroachievements.org) e faça login
2. Vá em **Settings → Keys** e copie sua **Web API Key** (não é a sua senha)

### 2. Adicione ao OBS

1. No OBS, adicione uma fonte do tipo **Navegador** (Browser Source)
2. Marque **"Arquivo local"** e selecione o arquivo `tracker-obs.html`
3. Defina a resolução para o tamanho da sua cena (ex.: `1920×1080`)
4. Marque **"Interagir com a página quando não estiver ativa"** (opcional, para facilitar o modo edição)

### 3. Configure o usuário

Há duas formas de informar suas credenciais:

**Opção A — Pelo modo edição (recomendado):**
1. Clique com o botão direito na fonte → **Interagir**
2. Pressione `E` para entrar no modo edição
3. Na aba **Geral** → seção **Conta RetroAchievements**
4. Preencha seu usuário e API Key e clique em **Salvar e conectar**

**Opção B — Pela URL:**
```
tracker-obs.html?user=SeuUsuario&key=SuaApiKey
```

> Os dados salvos pelo modo edição ficam armazenados apenas no `localStorage` do navegador/OBS e não são gravados nos arquivos do projeto.

---

## ⌨️ Atalhos (janela Interagir do OBS)

| Tecla | Ação |
|:-----:|------|
| `E` | Entrar / sair do modo edição |
| `T` | Testar alerta de conquista (também testa objetivo e cabeçada se houver jogo ativo) |
| `M` | Testar banner de masterização e seus efeitos |
| `G` | Testar desbloqueio na grade (cabeçada) |
| `B` | Testar efeitos de masterização (bolinhas, GIF, flash e texto) |
| `R` | Restaurar layout e estilos padrão (pede confirmação com `S`/`Enter` ou `N`/`Esc`) — só no modo edição |

---

## 🎨 Modo Edição

Ao pressionar `E` na janela **Interagir** do OBS, o menu com 6 abas aparece no topo. Você pode:

- **Arrastar** os painéis (alerta, progresso, objetivo, grade, GIF e texto grande de masterização) para qualquer posição — eles **grudam** nas bordas e entre si (segure `Alt` para soltar)
- **Redimensionar** usando o canto branco ou a roda do mouse
- **Ajustar a largura** arrastando a alça lateral direita
- **Mover o menu** arrastando pela área de ajuda no topo
- **Ajustar o tamanho do menu** em **Geral → Tamanho do menu (%)** (de 60% a 220%)

### Abas do menu

| Aba | O que configura |
|-----|-----------------|
| **Geral** | Conta RetroAchievements, upload de sons, tamanho do menu (%), botão Restaurar tudo e 4 presets prontos |
| **Alerta** | Ligar/desligar alerta na tela, banner de masterização e sons; 5 entradas (deslizar/zoom/cair/girar/surgir), brilho (reflexo/pulsar/nenhum) e borda |
| **Painel de dados** | Exibir/ocultar painel, barra e descrição; quebra do nome do jogo; tempo jogado (`H:MM` / `H:MM:SS`); 8 estilos de contador; luz, efeito e tamanho do ícone; fontes em px; temas de cor; piscada e efeitos de borda |
| **Objetivo** | Exibir/ocultar painel ou mostrar só a faixa de texto; fila de conquistas; tradução; estilo e borda; efeitos de borda; faixa de texto (rolagem, velocidade, fundo e cores com seletor HSL); textos personalizados e fontes em px |
| **Conquistas** | Exibir/ocultar grade (oculta por padrão) e título; animação da cabeçada; filtro (todas/bloqueadas/ganhas); ordem; estilo das bloqueadas; tamanho/espaço/altura máxima; efeitos contínuos das badges; bordas dos badges e conquistas não oficiais |
| **Efeitos** | Modo de masterização (bolinhas, GIF, ambos ou nenhum); GIF no meio da tela; estilo e física das bolinhas/badges; formatos e bordas; imagens/PNG próprio; GIF caindo junto; ícone do jogo caindo; flash na tela e texto grande |

### Estilos prontos (Presets)

| Preset | Descrição |
|--------|-----------|
| **Arcade** | Entrada deslizando + brilho reflexo + painel Neon + luz circulando no ícone (padrão) |
| **Clean** | Entrada surgindo suave + cantos arredondados + tema escuro |
| **Minimalista** | Sem bordas, sem brilho e fundo limpo |
| **Neon** | Zoom + brilho pulsar + piscada forte + bordas neon e luz circulando |

### Efeitos de borda (Painel de dados, Objetivo e Conquistas)

| Efeito | Descrição |
|--------|-----------|
| **Nenhum** | Borda normal |
| **Neon** | Brilho fixo colorido |
| **Pulsar** | Brilho pulsante |
| **Luz circulando** | Faixa de luz que gira ao redor do painel |

> Cores disponíveis: Ciano · Rosa · Verde · Dourado · Vermelho · Branco

### Temas do painel de progresso

| Tema | Cores |
|------|-------|
| **Neon** | Azul ciano (padrão) |
| **Fogo** | Laranja e vermelho |
| **Verde** | Verde esmeralda |
| **Rosa** | Rosa e magenta |
| **Escuro** | Cinza escuro com dourado |

Estilos de contador no painel de dados: **Padrão** · **Selos** · **Anel** · **Na barra** · **Placar** · **Só números** · **Caixas grandes** · **Neon grande**.

---

## 🎯 Sistema de Objetivos

O painel de objetivo mostra a conquista que você está tentando conseguir:

1. No modo edição, aba **Objetivo** → **Escolher objetivo**
2. Use a busca ou alterne a ordenação (*Ordem do jogo*, *Mais pontos*, *Mais raras*)
3. Clique nas conquistas pendentes para adicionar à fila (a ordem dos cliques define a prioridade)
4. Clique novamente para remover da fila
5. A primeira conquista não obtida da fila aparece no painel
6. Ao conquistar, o painel mostra **"✓ Concluída!"** (texto personalizável) e avança para a próxima

### Recursos do painel de objetivo

- **Modo só faixa** — oculta os dados da conquista e exibe apenas a faixa de texto superior
- **Faixa de texto rolante** — rótulo editável que rola na horizontal (automática, sempre ou desligada) com velocidade ajustável (10–400 px/s)
- **Fundo personalizado** — Translúcido, Escuro, Fogo, Azul, Verde, Roxo ou cores personalizadas via seletor visual (paleta + Matiz/Saturação/Brilho + `#hex`)
- **Tradução automática** — traduz título e descrição para 6 idiomas (`Original`, `Português`, `Español`, `Français`, `Deutsch`, `Italiano`) via MyMemory (resultado cacheado no `localStorage`)
- **Fontes ajustáveis em px** — rótulo, título, descrição e pontos/raridade configurados individualmente
- **Estilos do painel** — Translúcido · Escuro sólido · Claro · Neon · Minimalista

A fila é salva por jogo no `localStorage` (`ra-overlay-obj`) e persiste entre sessões.

---

## 🧩 Grade de Badges

Painel visual com todas as conquistas do jogo atual (ativado na aba **Conquistas** → **Exibir painel: Visível**):

- **Badges bloqueadas** — efeito blur, cinza, escurecidas ou sem efeito
- **Desbloqueio animado** — o personagem em `Assets/img/runner.png` corre, dá uma cabeçada na badge desbloqueada e sobe a pontuação (pode desligar)
- **Efeitos nas badges** — rolagem contínua para cima ou para baixo (quando excede a altura máxima), onda, flutuar ou brilho, com velocidade configurável
- **Filtros e ordenação** — mostrar todas, só bloqueadas ou só ganhas; ordenar por ordem do jogo, mais pontos ou mais raras
- **Borda dos badges** — espessura (normal/sem borda/fina/grossa/neon), cor das ganhas (6 opções) e cantos (suaves/retos/arredondados)
- **Tamanho, espaço e altura máxima** ajustáveis em px
- **Conquistas não oficiais** — opção para carregar conquistas não oficiais via API (`f=5`), marcar manualmente como ganhas na fila de objetivos e enviar imagens próprias (96×96 px no IndexedDB ou `Assets/img/unofficial/<ID>.png`)

---

## ⭐ Efeitos de Masterização

Na aba **Efeitos**, você escolhe o que acontece ao masterizar um jogo (ou ao pressionar `B`):

- **Modos principais** — `Bolinhas e badges`, `GIF no meio da tela`, `Bolinhas + GIF` ou `Nenhum`
- **Estilos de partículas (8 opções)** — `Quicar`, `Chuva`, `Fogos`, `Fonte`, `Bolhas subindo`, `Confete`, `Anel` e `Espiral`
- **Física e comportamento** — colisão elástica entre partículas, gravidade (`Nenhuma`, `Leve`, `Forte`), quantidade (4–150), tamanho (24–160 px), duração (3–60 s), velocidade (100–1200 px/s) e finalização (`Desvanecer`, `Estourar`, `Encolher`)
- **Formatos, bordas e imagens** — 8 formatos (`Círculo`, `Quadrado`, `Estrela`, `Hexágono`, `Coração`, `Losango`, `Triângulo`, `Misturados`), giro, filtros de cor, bordas (fina/grossa/neon/sem borda) e uso de badges do jogo, ícone do jogo ou PNG enviado pelo menu (até 2 MB, ou `Assets/img/ball.png`)
- **GIFs na masterização** — GIF central arrastável/redimensionável com 3 entradas e 9 posições prontas (até 3 MB, ou `Assets/img/masterizado.gif`) e opção de GIF pequeno caindo junto com as partículas (até 1,5 MB, ou `Assets/img/gif-caindo.gif`)
- **Extras independentes** — ícone quadrado do jogo caindo junto, flash colorido na tela (Branco, Dourado, Ciano ou Rosa) e texto grande editável (padrão `MASTERIZADO!`) arrastável no modo edição

---

## 🔊 Sons

O overlay toca um som a cada conquista desbloqueada e outro na masterização.

### Sons enviados pelo menu (prioridade)

No modo edição → aba **Geral** → seção **Sons**, você pode enviar seus próprios arquivos (`.ogg`, `.mp3`, `.wav`, `.m4a`, até 10 MB). Eles ficam salvos no `IndexedDB` do navegador e têm prioridade sobre os arquivos locais.

### Sons da pasta (fallback)

Se nenhum som tiver sido enviado pelo menu, o overlay procura na pasta `Assets/sound/` (ou nos caminhos passados por `sfx` / `sfxmaster`):

| Arquivo | Evento |
|---------|--------|
| `conquista.ogg` (ou `.mp3` / `.wav`) | Conquista desbloqueada |
| `masterizado.ogg` (ou `.mp3` / `.wav`) | Jogo masterizado |

Se nenhum arquivo for encontrado, um **beep retrô** via Web Audio API é gerado automaticamente.

---

## ⚙️ Parâmetros de URL

Todos os parâmetros são opcionais. Valores informados na URL têm prioridade sobre os salvos no navegador.

| Parâmetro | Padrão | Descrição |
|-----------|--------|-----------|
| `user` | — | Usuário do RetroAchievements |
| `key` | — | Web API Key |
| `poll` | `8` | Intervalo de checagem de conquistas (segundos) |
| `time` | `7` | Duração do alerta na tela (segundos) |
| `pos` | `bl` | Posição do alerta e do banner de masterização: `tl` · `tr` · `bl` · `br` |
| `ppos` | `tl` | Posição do painel de progresso (`tl` · `tr` · `bl` · `br`) |
| `gpos` | `br` | Posição do painel de conquistas / grade (`tl` · `tr` · `bl` · `br`) |
| `opos` | `tr` | Posição do painel de objetivo (`tl` · `tr` · `bl` · `br`) |
| `progress` | `1` | `0` para desativar o painel de progresso |
| `sound` | `1` | `0` para silenciar todos os sons |
| `hc` | `0` | `1` para alertar apenas conquistas hardcore |
| `scale` | `1` | Escala global dos painéis (ex.: `1.25`) |
| `vol` | `0.8` | Volume dos sons (`0` a `1`) |
| `demo` | `0` | `1` para modo demonstração (sem API) |
| `debug` | `0` | `1` para exibir avisos de som na tela durante testes |
| `sfx` | — | Caminho personalizado do som de conquista |
| `sfxmaster` | — | Caminho personalizado do som de masterização |
| `ax`, `ay`, `as` | — | Posição X/Y (px) e escala do alerta |
| `px`, `py`, `ps` | — | Posição X/Y (px) e escala do painel de progresso |

> Além dos parâmetros acima, as opções visuais das abas também aceitam override via URL (ex.: `ain`, `ptheme`, `ostyle`, `gon`, `fxmode`, `bstyle` etc.). Ao editar os painéis com o DevTools aberto, o TrackQuest registra no console a query string equivalente.

**Exemplo completo:**
```
tracker-obs.html?user=MeuUsuario&key=MinhaApiKey&pos=bl&ppos=tl&gpos=br&opos=tr&scale=1.1&hc=1
```

---

## 📁 Estrutura do Projeto

```
TrackQuest/
├── index.html                   → Landing page (GitHub Pages)
├── tracker-obs.html             → Página do overlay (fonte de navegador do OBS)
├── css/
│   └── style.css                → Estilos, temas, bordas e animações
├── js/
│   └── app.js                   → Lógica: API, alertas, edição, objetivos, grade, efeitos e sons
├── Assets/
│   ├── img/
│   │   ├── Logo-trackQuest.png  → Logo usada na landing page e na tela do modo Interagir
│   │   ├── runner.png           → Personagem da animação de cabeçada (pixel art)
│   │   ├── ball.png             → (Opcional) PNG padrão para partículas se não enviar pelo menu
│   │   ├── masterizado.gif      → (Opcional) GIF central padrão se não enviar pelo menu
│   │   ├── gif-caindo.gif       → (Opcional) GIF caindo padrão se não enviar pelo menu
│   │   └── unofficial/<ID>.png  → (Opcional) Badges locais para conquistas não oficiais
│   └── sound/                   → (Opcional) Sons locais conquista/masterizado (.ogg/.mp3/.wav)
└── README.md
```

---

## 🔗 APIs utilizadas

O overlay consome a [API pública do RetroAchievements](https://api-docs.retroachievements.org/):

| Endpoint | Uso |
|----------|-----|
| `API_GetUserRecentAchievements` | Conquistas recentes (polling configurável, padrão 8 s) |
| `API_GetUserProfile` | Perfil, jogo atual e Rich Presence |
| `API_GetGameInfoAndUserProgress` | Progresso detalhado, lista de conquistas e tempo jogado |
| `API_GetGameExtended` | Lista de conquistas não oficiais (`f=5`), quando ativado na aba Conquistas |

Para tradução dos objetivos, usa a [API gratuita MyMemory](https://mymemory.translated.net/doc/spec.php) (resultados cacheados no `localStorage`).

---

## 📝 Notas

- O overlay foi feito para rodar como **fonte de navegador** no OBS e também funciona diretamente em qualquer navegador moderno (inclusive em modo demo com `tracker-obs.html?demo=1`).
- Posições, escalas, efeitos, fontes, textos, credenciais, fila de objetivos, marcações manuais e cache de tradução são salvos no `localStorage`.
- Sons, PNG/GIFs customizados de masterização e imagens customizadas de conquistas não oficiais enviados pelo menu são armazenados no `IndexedDB` (`ra-overlay`).
- Na primeira execução, conquistas já obtidas não disparam alertas (evita flood).
- A masterização é detectada automaticamente quando o progresso hardcore do jogo atual atinge 100%.
- O personagem da cabeçada (`Assets/img/runner.png`) pode ser substituído por qualquer pixel art — de preferência virada para a direita, com ~44 px de largura.

---

## 📄 Licença

Projeto pessoal de [Blumzeira](https://retroachievements.org/user/blumzeira).

---

<p align="center">
  <b>TrackQuest</b> · v1.7 · 2026
</p>
