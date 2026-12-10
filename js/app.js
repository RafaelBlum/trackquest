/* ============ CONFIGURAÇÃO ============
   Pode editar aqui OU passar pela URL (a URL tem prioridade). */
const q = new URLSearchParams(location.search);
const saved = (() => { try { return JSON.parse(localStorage.getItem('ra-overlay-cred') || '{}'); } catch (e) { return {}; } })();
const CFG = {
  user:     q.get('user')  || saved.user || '',
  key:      q.get('key')   || saved.key  || '',
  poll:    (+q.get('poll') || 8)  * 1000,   // checa conquistas a cada N s
  time:    (+q.get('time') || 7)  * 1000,   // tempo do alerta na tela
  pos:      q.get('pos')   || 'bl',          // alerta: tl | tr | bl | br
  ppos:     q.get('ppos')  || 'tl',
  gpos:     q.get('gpos')  || 'br',          // painel de conquistas: tl | tr | bl | br
  opos:     q.get('opos')  || 'tr',          // painel de objetivo: tl | tr | bl | br          // progresso: tl | tr | bl | br
  progress: q.get('progress') !== '0',       // &progress=0 esconde o card
  sound:    q.get('sound') !== '0',          // &sound=0 silencia
  hcOnly:   q.get('hc') === '1',             // &hc=1 só alerta hardcore
  scale:   +q.get('scale') || 1,             // &scale=1.25 aumenta tudo
  demo:     q.get('demo') === '1',
  debug:    q.get('debug') === '1',   // &debug=1 mostra o aviso do som nos testes (T / M / demo)
  vol:     (q.has('vol') ? +q.get('vol') : 0.8),         // &vol=0.5 (0 a 1)
  sfx:      q.get('sfx')       || null,   // caminho do arquivo (senão procura Assets/sound/conquista.ogg/.mp3/.wav)
  sfxMaster:q.get('sfxmaster') || null    // idem para Assets/sound/masterizado.ogg/.mp3/.wav
};
/* ====================================== */

const APP = { name: 'TrackQuest', version: '1.7', year: 2026 };   // aparece no rodapé do menu
const $ = id => document.getElementById(id);
const alertEl = $('alert'), progEl = $('progress'), mastEl = $('mastery'), objEl = $('objective'), gridEl = $('grid'), bubEl = $('bubbles'), mgifEl = $('mgif'), mtextEl = $('mtext'), mflashEl = $('mflash');
alertEl.classList.add(CFG.pos); progEl.classList.add(CFG.ppos); mastEl.classList.add(CFG.pos); objEl.classList.add(CFG.opos); gridEl.classList.add(CFG.gpos);
alertEl.style.setProperty('--s', CFG.scale); progEl.style.setProperty('--s', CFG.scale); mastEl.style.setProperty('--s', CFG.scale); objEl.style.setProperty('--s', CFG.scale); gridEl.style.setProperty('--s', CFG.scale);

const seen = new Set();
const queue = [];
let showing = false, firstPoll = true, ctx = null;
let lastGame = { id: null, hc: 0 };
let pendingMastery = null;                 // masterização detectada, esperando as conquistas entrarem na fila
let displayName = CFG.user || 'Jogador';                // nome do usuário como está no RA (ex.: Jogador123)

/* ---------- API ---------- */
async function ra(endpoint, params) {
  const u = new URL(`https://retroachievements.org/API/${endpoint}.php`);
  u.search = new URLSearchParams({ z: CFG.user, y: CFG.key, ...params });
  const r = await fetch(u, { cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
const setStatus = t => { $('status').textContent = t; };
const media = p => 'https://media.retroachievements.org' + p;

/* ---------- conquistas ---------- */
async function pollAchievements() {
  if (!CFG.user || !CFG.key) return setStatus('Configure o usuário e a API Key na aba Geral (tecla E no Interagir)');
  try {
    // "m" = janela em MINUTOS. Todas as conquistas da janela vêm de uma vez.
    const list = await ra('API_GetUserRecentAchievements', { u: CFG.user, m: 30 });
    setStatus('');
    const fresh = [];
    for (const a of list) {
      const k = a.AchievementID + '-' + a.HardcoreMode; // soft e hard são eventos distintos
      if (!seen.has(k)) { seen.add(k); fresh.push(a); }
    }
    if (firstPoll) { firstPoll = false; return; } // não dispara as antigas
    fresh.sort((a, b) => a.Date.localeCompare(b.Date)).forEach(enqueue);
    fresh.forEach(a => objDone(String(a.GameID), String(a.AchievementID), a.Title));   // objetivo conquistado
    fresh.forEach(a => { if (curGame && String(a.GameID) === String(curGame.ID)) gridUnlock(a.AchievementID); });
    if (pendingMastery) { enqueue(pendingMastery); pendingMastery = null; }   // sempre DEPOIS dos alertas de conquista
    if (fresh.length) setTimeout(pollProgress, 3000);
  } catch (e) {
    setStatus('Erro na API do RA: ' + e.message);
  }
}

function enqueue(a) {
  if (CFG.hcOnly && !a.special && !+a.HardcoreMode) return;
  queue.push(a); next();
}

let editing = false;
function next() {
  if (editing || showing || !queue.length) return;
  showing = true;
  const a = queue.shift();
  if (!a.special && alertEl.dataset.on === 'off') { showing = false; return next(); }   // alerta desligado no menu
  if (a.special) return showMastery(a);
  fill(a);

  const t = $('timer');
  t.style.transition = 'none'; t.style.width = '100%'; void t.offsetWidth;
  t.style.transition = `width ${CFG.time}ms linear`; t.style.width = '0%';

  chime(a.special, a.test);
  alertEl.classList.add('show');
  setTimeout(() => {
    alertEl.classList.remove('show');
    setTimeout(() => { showing = false; next(); }, 800);
  }, CFG.time);
}

/* ---------- tempo jogado gravado pelo RA ---------- */
let lastPlay = null;
function fmtPlay(sec, withSec) {
  sec = Math.max(0, Math.floor(+sec || 0));
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60, p = n => String(n).padStart(2, '0');
  return (withSec || progEl.dataset.tfmt === 'hms') ? `${h}:${p(m)}:${p(s)}` : `${h}:${p(m)}`;
}
function updateTime() { $('gtime').textContent = lastPlay == null ? '' : fmtPlay(lastPlay); }

/* ---------- banner de masterização ---------- */
function fmtSpan(ms) {
  const m = Math.floor(ms / 60000), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), mi = m % 60;
  return (d ? d + 'd ' : '') + h + 'h ' + String(mi).padStart(2, '0') + 'min';
}

function masteryLine(a) {
  if (a.manualTime) return `${displayName} | Tempo de execução: ${a.manualTime}`;   // só no exemplo da tecla M
  if (a.playSec > 0) return `${displayName} | Tempo de execução: ${fmtPlay(a.playSec, true)}`;   // tempo gravado pelo RA
  if (a.spanMs > 60000) return `${displayName} | Tempo até masterizar: ${fmtSpan(a.spanMs)}`;
  return displayName;
}

function syncPos(el) {
  el.dataset.bd = alertEl.dataset.bd;                     // o banner usa a mesma posição e tamanho do alerta
  ['tl', 'tr', 'bl', 'br'].forEach(c => el.classList.toggle(c, alertEl.classList.contains(c)));
  ['left', 'top', 'right', 'bottom', 'transformOrigin'].forEach(p => { el.style[p] = alertEl.style[p]; });
  el.style.setProperty('--s', alertEl.style.getPropertyValue('--s'));
  el.style.setProperty('--from', alertEl.style.getPropertyValue('--from'));
}

function showMastery(a) {
  if (mastEl.dataset.on === 'off') {            // banner desligado: mantém só som e bolinhas
    chime(true, a.test); masteryEffects();
    setTimeout(() => { showing = false; next(); }, 400);
    return;
  }
  syncPos(mastEl);
  $('m-img').src = media(a.IconPath);
  $('m-title').textContent = a.Title + ' dominado';
  $('m-sub').textContent = masteryLine(a);
  chime(true, a.test);
  masteryEffects();
  mastEl.classList.add('show');
  setTimeout(() => {
    mastEl.classList.remove('show');
    setTimeout(() => { showing = false; next(); }, 800);
  }, CFG.time + 3000);
}

function fill(a) {
  const color = a.special ? 'var(--master)' : (+a.HardcoreMode ? 'var(--hc)' : 'var(--sc)');
  alertEl.style.setProperty('--c', color);
  $('hdr').textContent = a.special ? 'Jogo masterizado!' : 'Conquista desbloqueada';
  $('mode').textContent = a.special ? 'Mastery' : (+a.HardcoreMode ? 'Hardcore' : 'Softcore');
  $('badge').src = a.special ? media(a.IconPath) : media(`/Badge/${a.BadgeName}.png`);
  $('title').textContent = a.Title;
  $('desc').textContent = a.Description;
  $('game').textContent = a.GameTitle || '';
  $('pts').textContent = a.special ? '★' : '+' + a.Points;
}

/* ---------- progresso do jogo atual ---------- */
async function pollProgress() {
  if (!CFG.progress || !CFG.user || !CFG.key) return;
  try {
    const p = await ra('API_GetUserProfile', { u: CFG.user });
    displayName = p.User || CFG.user;
    if (!p.LastGameID) return;
    const g = await ra('API_GetGameInfoAndUserProgress', { g: p.LastGameID, u: CFG.user });
    renderProgress(g, p.RichPresenceMsg);
  } catch (e) { /* o card simplesmente não atualiza */ }
}

let lastSig = null;
function pulse() {
  progEl.classList.remove('pulse'); void progEl.offsetWidth; progEl.classList.add('pulse');
}
progEl.addEventListener('animationend', e => { if (e.target === progEl) progEl.classList.remove('pulse'); });

function renderProgress(g, presence) {
  curGame = g; applyUnoff();
  const total = +g.NumAchievements || 0;
  const any = +g.NumAwardedToUser || 0, hc = +g.NumAwardedToUserHardcore || 0;
  $('gicon').src = media(g.ImageIcon);
  $('gtitle').textContent = g.Title;
  $('gstate').textContent = presence || g.ConsoleName || '';
  $('bsoft').style.width = total ? (any / total * 100) + '%' : '0';
  $('bhard').style.width = total ? (hc / total * 100) + '%' : '0';
  $('pnum').textContent = any; $('ptot').textContent = ` / ${total} conquistas`;
  $('ppct').textContent = total ? Math.round(any / total * 100) + '%' : '';
  $('ppct').style.setProperty('--pv', total ? Math.round(any / total * 100) : 0);
  $('bartxt').textContent = total ? `${any}/${total} · ${Math.round(any / total * 100)}%` : '';
  lastPlay = g.UserTotalPlaytime == null ? null : g.UserTotalPlaytime; updateTime();
  progEl.classList.add('ready');
  const sig = `${g.ID}|${any}|${hc}|${presence}`;
  if (lastSig !== null && sig !== lastSig) pulse();   // algo mudou: o card pisca suave
  lastSig = sig;

  // masterização: mesmo jogo, hardcore acabou de chegar em 100%
  if (total && hc === total && lastGame.id === g.ID && lastGame.hc < total) {
    // intervalo entre a 1ª e a última conquista hardcore (usado se você não digitar o tempo de execução)
    const ds = Object.values(g.Achievements || {})
      .map(x => Date.parse((x.DateEarnedHardcore || '').replace(' ', 'T') + 'Z')).filter(n => !isNaN(n));
    pendingMastery = { special: true, Title: g.Title, IconPath: g.ImageIcon, HardcoreMode: 1, playSec: +g.UserTotalPlaytime || 0,
                       spanMs: ds.length ? Math.max(...ds) - Math.min(...ds) : 0 };
    pollAchievements();   // garante que a última conquista entre na fila antes do banner
  }
  lastGame = { id: g.ID, hc };
  checkObjectives(); renderObjective(); renderGrid();
}

/* ---------- som retrô (sem arquivo externo) ---------- */
function say(t) {                       // aviso na tela: só com &debug=1
  if (!CFG.debug || editing) return;
  $('hint').textContent = t;
  clearTimeout(say.t); say.t = setTimeout(() => { if (!editing) $('hint').textContent = ''; }, 5000);
}

const SND_DIR = 'Assets/sound/';                  // pasta dos sons, a partir do HTML
const upl = { ach: null, master: null };           // sons enviados pelo menu (guardados no IndexedDB)
const nameOf = src => src.startsWith('blob:') ? 'arquivo enviado' : src;

function sfxList(special) {
  const custom = special ? CFG.sfxMaster : CFG.sfx;
  const base = special ? 'masterizado' : 'conquista';
  const files = custom ? [custom] : [SND_DIR + base + '.ogg', SND_DIR + base + '.mp3', SND_DIR + base + '.wav'];
  const up = upl[special ? 'master' : 'ach'];
  return up ? [up.url, ...files] : files;
}

function chime(special, report) {
  if (!CFG.sound || alertEl.dataset.snd === 'off') return;
  const list = sfxList(special);
  const tryNext = i => {
    if (i >= list.length) {
      if (report) say(`Arquivo ${special ? 'masterizado' : 'conquista'} (.ogg/.mp3/.wav) não encontrado → som retrô`);
      return beep(special);
    }
    const a = new Audio(list[i]);
    a.volume = Math.min(1, Math.max(0, CFG.vol));
    let moved = false;
    const fail = () => { if (!moved) { moved = true; tryNext(i + 1); } };
    a.addEventListener('error', fail, { once: true });
    a.play().then(() => { if (report) say(`Tocando: ${nameOf(list[i])} ✓`); })
            .catch(err => {
              if (err && err.name === 'NotAllowedError') { if (report) say('O navegador bloqueou o som: clique na página e tente de novo'); return; }
              fail();
            });
  };
  tryNext(0);
}

function beep(special) {
  try {
    ctx = ctx || new AudioContext();
    const notes = special ? [523, 659, 784, 1047, 1319] : [659, 831, 988, 1319];
    const t0 = ctx.currentTime;
    notes.forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = t0 + i * 0.09;
      o.type = 'square'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.07, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.3);
    });
  } catch (e) {}
}

/* ---------- modo demo ---------- */
const demoSamples = [
  { AchievementID: 101, Title: 'Mestre das Plataformas', Description: 'Termine a fase 3 sem perder nenhuma vida.', Points: 25, BadgeName: '00001', GameTitle: 'Super Mario World', HardcoreMode: 1 },
  { AchievementID: 102, Title: 'Colecionador', Description: 'Pegue todas as moedas da fase da floresta.', Points: 10, BadgeName: '00002', GameTitle: 'Donkey Kong Country 2', HardcoreMode: 0 }
];
let demoI = 0;
function demo() {
  const ach0 = {}, names = [['Mestre das Plataformas', 'Termine a fase 3 sem perder nenhuma vida.', 25], ['Colecionador', 'Pegue todas as moedas da fase da floresta.', 10],
    ['Velocista', 'Complete o mundo 1 em menos de 5 minutos.', 15], ['Sem Pressa', 'Encontre todas as saídas secretas do jogo.', 50]];
  for (let i = 0; i < 30; i++) {
    const id = 101 + i, n = names[i] || ['Conquista ' + (i + 1), 'Descrição da conquista ' + (i + 1) + '.', 5 + i];
    ach0[id] = { ID: id, Title: n[0], Description: n[1], Points: n[2], BadgeName: String(i + 1).padStart(5, '0'), NumAwarded: 100 + i * 40, DisplayOrder: i + 1 };
    if (i >= 4 && i % 3 === 0) ach0[id].DateEarned = '2026-01-01 10:00:00';
  }
  unoffCache.set('0', [
    { ID: 9001, Title: 'Teste: Chefe secreto', Description: 'Derrote o chefe escondido (conquista ainda não oficial).', Points: 25, BadgeName: '00000', NumAwarded: 0, DisplayOrder: 101 },
    { ID: 9002, Title: 'Teste: Sem tomar dano', Description: 'Termine a fase 2 sem perder energia.', Points: 10, BadgeName: '00000', NumAwarded: 0, DisplayOrder: 102 },
    { ID: 9003, Title: 'Teste: Rota alternativa', Description: 'Encontre o caminho alternativo do mundo 3.', Points: 15, BadgeName: '00000', NumAwarded: 0, DisplayOrder: 103 }]);
  renderProgress({ ID: 0, Title: 'Super Mario World', ConsoleName: 'SNES', ImageIcon: '/Images/000001.png',
    NumAchievements: 57, NumAwardedToUser: 21, NumAwardedToUserHardcore: 14, NumDistinctPlayers: 2000,
    Achievements: ach0, UserTotalPlaytime: 504867 }, 'Mundo 2 · Vidas: 5');
  const fire = () => enqueue({ ...demoSamples[demoI++ % demoSamples.length], test: true });
  fire(); setInterval(fire, CFG.time + 3000); setInterval(pulse, 7000);
}
window.testAlert = () => {
  const s = { ...demoSamples[demoI++ % demoSamples.length], test: true };
  enqueue(s);
  if (curGame && s.AchievementID) { objDone(String(curGame.ID), String(s.AchievementID), s.Title); gridUnlock(s.AchievementID); }   // testa objetivo e cabeçada
};
window.testGrid = () => {                   // libera a próxima conquista bloqueada do painel (teste)
  const a = curGame && Object.values(curGame.Achievements || {}).find(x => { const c = gridCells.get(String(x.ID)); return c && !c.classList.contains('on') && !gridPending.has(String(x.ID)); });
  if (a) gridUnlock(a.ID);
};
window.testMastery = () => enqueue({ special: true, test: true, Title: 'Classic NES Series: Super Mario Bros.',
  IconPath: '/Images/000001.png', HardcoreMode: 1, manualTime: '12:16:51' });
addEventListener('keydown', e => {
  if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
  const k = e.key.toLowerCase();
  if ($('confirm').classList.contains('on')) return;
  if (k === 't') window.testAlert();
  if (k === 'm') window.testMastery();
  if (k === 'g') window.testGrid();
  if (k === 'b') masteryEffects();
});

/* ---------- modo edição: arrastar e redimensionar (botão "Interagir" do OBS) ---------- */
const loadLayout = () => { try { return JSON.parse(localStorage.getItem('ra-overlay-layout') || '{}'); } catch (e) { return {}; } };
const saveLayout = () => { try { localStorage.setItem('ra-overlay-layout', JSON.stringify(layout)); } catch (e) {} };
const layout = loadLayout();
if (q.has('ax')) layout.alert = { x: +q.get('ax'), y: +q.get('ay'), s: +q.get('as') || CFG.scale };
if (q.has('px')) layout.prog  = { x: +q.get('px'), y: +q.get('py'), s: +q.get('ps') || CFG.scale };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const getS = el => parseFloat(el.style.getPropertyValue('--s')) || CFG.scale;

function place(el, p) {
  el.classList.remove('tl', 'tr', 'bl', 'br'); el.classList.add('placed');
  el.style.right = el.style.bottom = 'auto';
  el.style.transformOrigin = 'top left';
  el.style.left = p.x + 'px';
  el.style.top  = p.y + 'px';
  el.style.setProperty('--s', p.s || CFG.scale);
  if (p.w) el.style.width = p.w + 'px';
  const w = el.getBoundingClientRect().width;
  el.style.setProperty('--from', p.x + w / 2 < innerWidth / 2 ? '-130%' : '130%');
}
if (layout.alert) place(alertEl, layout.alert);
if (layout.prog)  place(progEl, layout.prog);
if (layout.obj)   place(objEl, layout.obj);
if (layout.grid)  place(gridEl, layout.grid);
if (layout.mgif)  place(mgifEl, layout.mgif);
if (layout.mtext) place(mtextEl, layout.mtext);

// passa o painel para posição por esquerda/topo antes de mexer nele
function anchor(el, name) {
  const r = el.getBoundingClientRect();
  layout[name] = { x: r.left, y: r.top, s: getS(el), w: (layout[name] || {}).w };
  place(el, layout[name]);
}

/* ---------- opções: uma tabela só; cada item diz em qual menu e seção aparece ---------- */
const BORDERS = [['default','Padrão'],['none','Sem borda'],['square','Cantos retos'],['round','Arredondada']];
const SHOW = [['on','Visível'],['off','Escondido']];
const ONOFF = [['on','Ligada'],['off','Desligada']];
const FXE = [['none','Nenhum'],['neon','Neon'],['pulse','Pulsar'],['spin','Luz circulando']];
const FXC = [['ciano','Ciano'],['rosa','Rosa'],['verde','Verde'],['dourado','Dourado'],['vermelho','Vermelho'],['branco','Branco']];
const LANGS = [['orig','Original (inglês)'],['pt-BR','Português'],['es','Español'],['fr','Français'],['de','Deutsch'],['it','Italiano']];
const THEMES = [['neon','Neon'],['fogo','Fogo'],['verde','Verde'],['rosa','Rosa'],['escuro','Escuro']];

const FX = [
  // ----- Alerta (ligar/desligar)
  { key: 'aon',   el: alertEl, attr: 'on',  win: 'alert', sec: 'Alerta de conquista', label: 'Alerta na tela', param: 'aon', opts: [['on','Ligado'],['off','Desligado']] },
  { key: 'mon',   el: mastEl,  attr: 'on',  win: 'alert', sec: 'Alerta de conquista', label: 'Banner de masterização', param: 'mon', opts: [['on','Ligado'],['off','Desligado']] },
  { key: 'asnd',  el: alertEl, attr: 'snd', win: 'alert', sec: 'Alerta de conquista', label: 'Sons dos alertas', param: 'asnd', opts: [['on','Ligados'],['off','Desligados']] },
  // ----- Alerta
  { key: 'in',    el: alertEl, attr: 'in',    win: 'alert', sec: 'Entrada e brilho', label: 'Entrada', param: 'ain',
    opts: [['slide','Deslizar'],['zoom','Zoom'],['drop','Cair'],['flip','Girar'],['fade','Surgir']] },
  { key: 'shine', el: alertEl, attr: 'shine', win: 'alert', sec: 'Entrada e brilho', label: 'Brilho', param: 'ashine',
    opts: [['sweep','Reflexo'],['pulse','Pulsar'],['none','Nenhum']] },
  { key: 'abd',   el: alertEl, attr: 'bd',    win: 'alert', sec: 'Estilo', label: 'Borda', param: 'abd', opts: BORDERS },
  // ----- Painel de dados
  { key: 'pshow', el: progEl, attr: 'on',   win: 'prog', sec: 'Elementos', label: 'Exibir painel', param: 'pon', opts: SHOW },
  { key: 'ptime', el: progEl, attr: 'time', win: 'prog', sec: 'Elementos', label: 'Tempo jogado', param: 'ptime', opts: [['on','Mostrar'],['off','Esconder']] },
  { key: 'ptfmt', el: progEl, attr: 'tfmt', win: 'prog', sec: 'Elementos', label: 'Formato do tempo', param: 'ptfmt', opts: [['hm','H:MM'],['hms','H:MM:SS']], after: () => updateTime() },
  { key: 'pbar',   el: progEl, attr: 'pbar',   win: 'prog', sec: 'Elementos', label: 'Barra de progresso e descrição', param: 'pbar', opts: [['on','Mostrar'],['off','Esconder']] },
  { key: 'ptwrap', el: progEl, attr: 'ptwrap', win: 'prog', sec: 'Elementos', label: 'Nome do jogo', param: 'ptwrap', opts: [['one','Uma linha'],['wrap','Quebrar linha']] },
  { key: 'theme', el: progEl, attr: 'theme', win: 'prog', sec: 'Estilo', label: 'Cores', param: 'ptheme', opts: THEMES },
  { key: 'light', el: progEl, attr: 'light', win: 'prog', sec: 'Ícone do jogo (badge)', label: 'Luz do ícone', param: 'plight', opts: [['orbit','Circulando'],['pulse','Pulsando'],['none','Parada']] },
  { key: 'blink', el: progEl, attr: 'blink', win: 'prog', sec: 'Estilo', label: 'Piscada ao atualizar', param: 'pblink', opts: [['soft','Suave'],['strong','Forte'],['none','Nenhuma']] },
  { key: 'pbd',   el: progEl, attr: 'bd',    win: 'prog', sec: 'Estilo', label: 'Borda', param: 'pbd', opts: BORDERS },
  { key: 'pfx',   el: progEl, attr: 'fx',    win: 'prog', sec: 'Efeito de borda', label: 'Efeito', param: 'pfx', opts: FXE },
  { key: 'pfxc',  el: progEl, attr: 'fxc',   win: 'prog', sec: 'Efeito de borda', label: 'Cor do efeito', param: 'pfxc', opts: FXC },
  // ----- Objetivo
  { key: 'obj',    el: objEl, attr: 'on',     win: 'obj', sec: 'Elementos', label: 'Exibir painel', param: 'oobj', opts: SHOW },
  { key: 'odata',  el: objEl, attr: 'odata', win: 'obj', sec: 'Elementos', label: 'Dados da conquista (imagem, título, descrição)', param: 'odata',
    opts: [['on','Mostrar'],['off','Só a faixa de texto']], after: () => renderObjective() },
  { key: 'olang',  el: objEl, attr: 'lang',   win: 'obj', sec: 'Tradução', label: 'Idioma da conquista', param: 'olang', opts: LANGS, after: () => renderObjective() },
  { key: 'ostyle', el: objEl, attr: 'style',  win: 'obj', sec: 'Painel', label: 'Estilo', param: 'ostyle',
    opts: [['glass','Translúcido'],['solid','Escuro sólido'],['light','Claro'],['neon','Neon'],['minimal','Minimalista']] },
  { key: 'obd',    el: objEl, attr: 'bd',     win: 'obj', sec: 'Painel', label: 'Borda', param: 'obd', opts: BORDERS },
  { key: 'ofx',    el: objEl, attr: 'fx',     win: 'obj', sec: 'Efeito de borda', label: 'Efeito', param: 'ofx', opts: FXE },
  { key: 'ofxc',   el: objEl, attr: 'fxc',    win: 'obj', sec: 'Efeito de borda', label: 'Cor do efeito', param: 'ofxc', opts: FXC },
  { key: 'oscroll',el: objEl, attr: 'scroll', win: 'obj', sec: 'Faixa de texto', label: 'Rolagem do texto', param: 'oscroll',
    opts: [['auto','Automática'],['always','Sempre'],['off','Desligada']], after: () => layoutStrip() },
  { key: 'osb',    el: objEl, attr: 'sb',     win: 'obj', sec: 'Faixa de texto', label: 'Fundo da faixa', param: 'osb',
    opts: [['glass','Translúcido'],['dark','Escuro'],['fire','Fogo'],['blue','Azul'],['green','Verde'],['purple','Roxo'],['custom','Personalizado']] },
  // ----- Painel de conquistas
  { key: 'gshow',  el: gridEl, attr: 'on',     win: 'grid', sec: 'Elementos', label: 'Exibir painel', param: 'gon', opts: SHOW, def: 'off', after: () => renderGrid() },
  { key: 'ghead',  el: gridEl, attr: 'ghead',  win: 'grid', sec: 'Elementos', label: 'Título do painel', param: 'ghead', opts: [['off','Esconder'],['on','Mostrar']] },
  { key: 'gan',    el: gridEl, attr: 'gan',    win: 'grid', sec: 'Elementos', label: 'Animação da cabeçada', param: 'gan', opts: ONOFF },
  { key: 'glock',  el: gridEl, attr: 'glock',  win: 'grid', sec: 'Badges', label: 'Bloqueadas', param: 'glock', opts: [['blur','Blur'],['gray','Cinza'],['dark','Escurecidas'],['none','Sem efeito']] },
  { key: 'gfilter',el: gridEl, attr: 'gfilter',win: 'grid', sec: 'Badges', label: 'Mostrar', param: 'gfilter', opts: [['all','Todas'],['locked','Só bloqueadas'],['unlocked','Só ganhas']], after: () => renderGrid() },
  { key: 'gsort',  el: gridEl, attr: 'gsort',  win: 'grid', sec: 'Badges', label: 'Ordem', param: 'gsort', opts: [['game','Do jogo'],['points','Mais pontos'],['rare','Mais raras']], after: () => renderGrid() },
  { key: 'gbg',    el: gridEl, attr: 'gbg',    win: 'grid', sec: 'Painel', label: 'Fundo', param: 'gbg', opts: [['glass','Translúcido'],['solid','Escuro'],['none','Sem fundo']] },
  { key: 'gbd',    el: gridEl, attr: 'bd',     win: 'grid', sec: 'Painel', label: 'Borda', param: 'gbd', opts: BORDERS },
  { key: 'gfx',    el: gridEl, attr: 'fx',     win: 'grid', sec: 'Efeito de borda', label: 'Efeito', param: 'gfx', opts: FXE },
  { key: 'gfxc',   el: gridEl, attr: 'fxc',    win: 'grid', sec: 'Efeito de borda', label: 'Cor do efeito', param: 'gfxc', opts: FXC },
  { key: 'gbs',    el: gridEl, attr: 'gbs',    win: 'grid', sec: 'Borda dos badges', label: 'Borda', param: 'gbs',
    opts: [['normal','Normal'],['none','Sem borda'],['thin','Fina'],['thick','Grossa'],['neon','Neon']] },
  { key: 'gbc',    el: gridEl, attr: 'gbc',    win: 'grid', sec: 'Borda dos badges', label: 'Cor (ganhas)', param: 'gbc', opts: [['dourado','Dourado'],...FXC.filter(x => x[0] !== 'dourado')] },
  { key: 'gbr',    el: gridEl, attr: 'gbr',    win: 'grid', sec: 'Borda dos badges', label: 'Cantos', param: 'gbr', opts: [['soft','Suaves'],['sq','Retos'],['round','Arredondados']] },
  // ----- Bolinhas (masterização)
  { key: 'bgrav',  el: bubEl, attr: 'grav', win: 'fx', sec: 'Efeitos · básico', label: 'Gravidade', param: 'bgrav', opts: [['off','Nenhuma'],['soft','Leve'],['hard','Forte']] },
  { key: 'bbd',    el: bubEl, attr: 'bd',   win: 'fx', sec: 'Efeitos · formato e borda', label: 'Borda', param: 'bbd', opts: [['thin','Fina'],['none','Sem borda'],['thick','Grossa'],['neon','Neon']] },
  { key: 'bbc',    el: bubEl, attr: 'bc',   win: 'fx', sec: 'Efeitos · formato e borda', label: 'Cor da borda', param: 'bbc', opts: FXC },
  { key: 'fxmode', el: document.documentElement, attr: 'fxmode', win: 'fx', sec: 'Estilo do efeito', label: 'O que aparece ao masterizar', param: 'fxmode', after: () => renderMgif(),
    opts: [['bubbles','Bolinhas e badges'],['gif','GIF no meio da tela'],['both','Bolinhas + GIF'],['none','Nenhum']] },
  { key: 'gifin',  el: mgifEl, attr: 'in', win: 'fx', sec: 'Efeitos · GIF no meio da tela', label: 'Entrada do GIF', param: 'gifin',
    opts: [['fade','Surgir'],['zoom','Zoom'],['pop','Quicar']] },
  { key: 'gifpos', el: mgifEl, attr: 'gpos', win: 'fx', sec: 'Efeitos · GIF no meio da tela', label: 'Posição', param: 'gifpos', after: () => gifPreset(),
    opts: [['center','Centro'],['top','Topo'],['bottom','Base'],['left','Esquerda'],['right','Direita'],['tl','Canto sup. esq.'],['tr','Canto sup. dir.'],['bl','Canto inf. esq.'],['br','Canto inf. dir.']] },
  { key: 'bfgif',  el: bubEl, attr: 'fgif', win: 'fx', sec: 'Efeitos · GIF caindo', label: 'GIF caindo junto', param: 'bfgif', opts: [['off','Desligado'],['on','Ligado']] },
  { key: 'bf',     el: bubEl, attr: 'bf',   win: 'fx', sec: 'Efeitos · imagens', label: 'Cor das imagens', param: 'bf',
    opts: [['none','Original'],['gray','Preto e branco'],['sepia','Sépia'],['hue','Cores variadas'],['sat','Saturado']] },
  { key: 'fxflash', el: document.documentElement, attr: 'fxflash', win: 'fx', sec: 'Efeitos · extras', label: 'Flash na tela', param: 'fxflash',
    opts: [['off','Nenhum'],['white','Branco'],['gold','Dourado'],['cyan','Ciano'],['pink','Rosa']] },
  { key: 'fxtext', el: document.documentElement, attr: 'fxtext', win: 'fx', sec: 'Efeitos · extras', label: 'Texto grande na tela', param: 'fxtext', after: () => renderMtext(),
    opts: [['off','Desligado'],['on','Ligado']] },
  { key: 'txin',   el: mtextEl, attr: 'in', win: 'fx', sec: 'Efeitos · extras', label: 'Entrada do texto', param: 'txin',
    opts: [['zoom','Zoom'],['pop','Quicar'],['fade','Surgir'],['glow','Brilho pulsando']] },
  { key: 'bstyle', el: bubEl, attr: 'style', win: 'fx', sec: 'Efeitos · básico', label: 'Estilo', param: 'bstyle',
    opts: [['bounce','Quicar'],['rain','Chuva'],['fireworks','Fogos'],['fountain','Fonte'],['float','Bolhas subindo'],['confetti','Confete'],['ring','Anel'],['spiral','Espiral']] },
  { key: 'bimg',   el: bubEl, attr: 'img',   win: 'fx', sec: 'Efeitos · imagens', label: 'Imagens', param: 'bimg',
    opts: [['badges','Badges do jogo'],['icon','Ícone do jogo'],['mix','Badges + ícone'],['png','Meu PNG'],['pngmix','Meu PNG + badges']] },
  { key: 'bpngbg', el: bubEl, attr: 'pngbg', win: 'fx', sec: 'Efeitos · imagens', label: 'Fundo do meu PNG', param: 'bpngbg',
    opts: [['none','Sem fundo'],['shape','Com fundo e formato']] },
  { key: 'bvar',   el: bubEl, attr: 'var',   win: 'fx', sec: 'Efeitos · formato e borda', label: 'Tamanhos', param: 'bvar',
    opts: [['fixed','Iguais'],['mix','Variados']] },
  { key: 'bshape', el: bubEl, attr: 'shape', win: 'fx', sec: 'Efeitos · formato e borda', label: 'Formato', param: 'bshape',
    opts: [['circle','Círculo'],['square','Quadrado'],['star','Estrela'],['hex','Hexágono'],['heart','Coração'],['diamond','Losango'],['triangle','Triângulo'],['mix','Misturados']] },
  { key: 'bspin',  el: bubEl, attr: 'spin',  win: 'fx', sec: 'Efeitos · formato e borda', label: 'Giro', param: 'bspin', opts: [['off','Sem giro'],['on','Girando']] },
  { key: 'bend',   el: bubEl, attr: 'end',   win: 'fx', sec: 'Efeitos · final e ícone do jogo', label: 'No final', param: 'bend',
    opts: [['fade','Desvanecer'],['pop','Estourar'],['shrink','Encolher']] },
  { key: 'bico',   el: bubEl, attr: 'ico',   win: 'fx', sec: 'Efeitos · final e ícone do jogo', label: 'Ícone do jogo (quadrado) caindo junto', param: 'bico', opts: [['off','Desligado'],['on','Ligado']] },
  { key: 'bicosz', el: bubEl, attr: 'icosz', win: 'fx', sec: 'Efeitos · final e ícone do jogo', label: 'Tamanho dos ícones', param: 'bicosz',
    opts: [['mix','Variados'],['small','Pequenos'],['large','Grandes']] },
  // ----- Painel de dados: contador e ícone
  { key: 'pst',   el: progEl, attr: 'pst',  win: 'prog', sec: 'Contador (conquistas e %)', label: 'Estilo', param: 'pst',
    opts: [['padrao','Padrão'],['selos','Selos'],['anel','Anel'],['barra','Na barra'],['placar','Placar'],['numeros','Só números'],['caixas','Caixas grandes'],['neongrande','Neon grande']] },
  { key: 'ieff',  el: progEl, attr: 'ieff', win: 'prog', sec: 'Ícone do jogo (badge)', label: 'Efeito', param: 'ieff',
    opts: [['none','Nenhum'],['float','Flutuar'],['shake','Balançar'],['pulse','Pulsar'],['shine','Brilho passando']] },
  // ----- Conquistas: efeito nas badges
  { key: 'unoff', el: document.documentElement, attr: 'unoff', win: 'grid', sec: 'Conquistas não oficiais', label: 'Incluir não oficiais', param: 'unoff',
    opts: [['off','Desligado'],['on','Ligado']], after: () => loadUnofficial() },
  { key: 'gfxb',  el: gridEl, attr: 'gfxb', win: 'grid', sec: 'Efeito das badges', label: 'Efeito', param: 'gfxb', after: () => syncRoll(),
    opts: [['none','Nenhum'],['up','Rolar para cima'],['down','Rolar para baixo'],['wave','Onda'],['float','Flutuar'],['shine','Brilho']] }
];
const BTNS = [   // botões de ação dentro dos menus (e notas)
  { win: 'grid', sec: 'Conquistas não oficiais', label: 'Apaga as marcações de "ganha" feitas à mão neste jogo', btn: 'Limpar marcações', fn: () => clearManual() },
  { win: 'obj', sec: 'Fila de objetivos', label: () => curGame ? `${curGame.Title} · fila: ${objQueue().length}` : 'Abra um jogo no emulador para listar as conquistas',
    btn: 'Escolher objetivo', fn: () => { $('picker').classList.add('on'); renderPicker(); } },
  { win: 'fx', sec: 'Estilo do efeito', label: 'Mostra o efeito agora, como se tivesse masterizado (tecla B)', btn: 'Testar', fn: () => masteryEffects() },
  { win: 'fx', sec: 'Efeitos · imagens', label: () => ballMeta ? `Seu PNG: ${ballMeta.name} (${ballMeta.w}×${ballMeta.h} px, ${ballMeta.kb} KB)` : (ballMsg || 'Nenhum PNG enviado (se existir, usa Assets/img/ball.png)'),
    btn: 'Escolher PNG', fn: () => pickPng(), btn2: 'Remover', fn2: () => removePng(), has: () => !!ballMeta },
  { win: 'fx', sec: 'Efeitos · GIF no meio da tela', label: () => mgifMeta ? `Seu GIF: ${mgifMeta.name} (${mgifMeta.kb} KB)` : (mgifMsg || 'Nenhum GIF enviado (se existir, usa Assets/img/masterizado.gif)'),
    btn: 'Escolher GIF', fn: () => pickGif(), btn2: 'Remover', fn2: () => removeGif(), has: () => !!mgifMeta },
  { win: 'fx', sec: 'Efeitos · GIF caindo', label: () => fgifMeta ? `Seu GIF: ${fgifMeta.name} (${fgifMeta.kb} KB)` : (fgifMsg || 'Nenhum GIF enviado (use um GIF pequeno, de 64 a 128 px, até 1,5 MB)'),
    btn: 'Escolher GIF', fn: () => pickFgif(), btn2: 'Remover', fn2: () => removeFgif(), has: () => !!fgifMeta },
  { win: 'fx', sec: 'Efeitos · GIF no meio da tela', note: 'Use um GIF com fundo transparente, de preferência pequeno (até 3 MB). Para posicionar, ligue o efeito GIF, aperte E e arraste o GIF na tela: use o canto branco ou a roda do mouse para o tamanho e a alça da lateral para a largura. Ele aparece no centro enquanto você não mexer.' },
  { win: 'geral', sec: 'Restaurar', label: 'Volta posições, tamanhos, cores e efeitos ao padrão (tecla R)', btn: 'Restaurar tudo', fn: () => askRestore() }
];

const objAfter = () => { layoutStrip(); fitBadge(); };
const NUMS = [   // tamanhos em px (css = variável CSS que recebe o valor)
  { key: 'olpx', el: objEl, css: '--olpx', win: 'obj', sec: 'Fontes (px)', label: 'Texto da faixa (rótulo)', def: 16, min: 8, max: 72, step: 1, after: objAfter },
  { key: 'otpx', el: objEl, css: '--otpx', win: 'obj', sec: 'Fontes (px)', label: 'Título', def: 18, min: 10, max: 96, step: 1, after: objAfter },
  { key: 'ospx', el: objEl, css: '--ospx', win: 'obj', sec: 'Fontes (px)', label: 'Descrição', def: 14, min: 10, max: 120, step: 1, after: objAfter },
  { key: 'ompx', el: objEl, css: '--ompx', win: 'obj', sec: 'Fontes (px)', label: 'Pontos e raridade', def: 12, min: 8, max: 48, step: 1, after: objAfter },
  { key: 'ospd', el: objEl, css: '--ospd', unit: '', win: 'obj', sec: 'Faixa de texto', label: 'Velocidade da rolagem (px/s)', def: 60, min: 10, max: 400, step: 10, after: objAfter },
  { key: 'gsz',  el: gridEl, css: '--gsz',  win: 'grid', sec: 'Badges', label: 'Tamanho do badge (px)', def: 56, min: 24, max: 160, step: 4 },
  { key: 'ggap', el: gridEl, css: '--ggap', win: 'grid', sec: 'Badges', label: 'Espaço entre badges (px)', def: 6, min: 0, max: 30, step: 1 },
  { key: 'gmax', el: gridEl, css: '--gmax', win: 'grid', sec: 'Painel', label: 'Altura máxima (px)', def: 560, min: 120, max: 1000, step: 20 },
  { key: 'bcount', el: bubEl, win: 'fx', sec: 'Efeitos · básico', label: 'Quantidade de bolinhas', def: 40, min: 4, max: 150, step: 5 },
  { key: 'bsize',  el: bubEl, win: 'fx', sec: 'Efeitos · básico', label: 'Tamanho (px)', def: 64, min: 24, max: 160, step: 4 },
  { key: 'bdur',   el: bubEl, win: 'fx', sec: 'Efeitos · básico', label: 'Duração (segundos)', def: 10, min: 3, max: 60, step: 1 },
  { key: 'bspd',   el: bubEl, win: 'fx', sec: 'Efeitos · básico', label: 'Velocidade (px/s)', def: 380, min: 100, max: 1200, step: 20 },
  { key: 'ptpx',   el: progEl, css: '--ptpx',   flag: 'ptt', auto: true, win: 'prog', sec: 'Fontes (px) · 0 = automático', label: 'Nome do jogo', def: 0, min: 0, max: 120, step: 2 },
  { key: 'pnpx',   el: progEl, css: '--pnpx',   flag: 'pcn', auto: true, win: 'prog', sec: 'Fontes (px) · 0 = automático', label: 'Número de conquistas (o "6")', def: 0, min: 0, max: 160, step: 2 },
  { key: 'ptotpx', el: progEl, css: '--ptotpx', flag: 'pct', auto: true, win: 'prog', sec: 'Fontes (px) · 0 = automático', label: 'Texto "/ 18 conquistas"', def: 0, min: 0, max: 120, step: 2 },
  { key: 'ppctpx', el: progEl, css: '--ppctpx', flag: 'pcp', auto: true, win: 'prog', sec: 'Fontes (px) · 0 = automático', label: 'Porcentagem', def: 0, min: 0, max: 120, step: 2 },
  { key: 'gifw',   el: mgifEl, css: '--gifw', win: 'fx', sec: 'Efeitos · GIF no meio da tela', label: 'Largura do GIF (px)', def: 360, min: 40, max: 1600, step: 20,
    after: () => { if (layout.mgif) delete layout.mgif.w; mgifEl.style.width = ''; saveLayout(); } },
  { key: 'fgifq',  el: bubEl, win: 'fx', sec: 'Efeitos · GIF caindo', label: 'Quantidade de GIFs', def: 6, min: 1, max: 40, step: 1 },
  { key: 'fgifs',  el: bubEl, win: 'fx', sec: 'Efeitos · GIF caindo', label: 'Tamanho do GIF (px)', def: 96, min: 32, max: 320, step: 8 },
  { key: 'txsz',   el: mtextEl, css: '--txsz', win: 'fx', sec: 'Efeitos · extras', label: 'Tamanho do texto (px)', def: 90, min: 24, max: 300, step: 4 },
  { key: 'txdur',  el: mtextEl, win: 'fx', sec: 'Efeitos · extras', label: 'Duração do texto (segundos)', def: 5, min: 2, max: 30, step: 1 },
  { key: 'gifdur', el: mgifEl, win: 'fx', sec: 'Efeitos · GIF no meio da tela', label: 'Duração do GIF (segundos)', def: 6, min: 2, max: 30, step: 1 },
  { key: 'bicoqty', el: bubEl, win: 'fx', sec: 'Efeitos · final e ícone do jogo', label: 'Quantidade de ícones', def: 4, min: 1, max: 20, step: 1 },
  { key: 'bpngpx',  el: bubEl, win: 'fx', sec: 'Efeitos · imagens', label: 'Tamanho do PNG enviado (px)', def: 64, min: 32, max: 128, step: 8 },
  { key: 'ui', el: document.documentElement, css: '--ui', map: v => v / 100, win: 'geral', sec: 'Tamanho do menu', label: 'Tamanho do menu (%)', def: 100, min: 60, max: 220, step: 10 },
  { key: 'picon', el: progEl, css: '--icon', win: 'prog', sec: 'Ícone do jogo (badge)', label: 'Tamanho do ícone (px)', def: 92, min: 48, max: 160, step: 4 },
  { key: 'gspd',  el: gridEl, win: 'grid', sec: 'Efeito das badges', label: 'Velocidade do efeito', def: 40, min: 5, max: 300, step: 5, after: () => gridSpeedApply() }
];

const TXTS = [   // textos e cores digitados (target = elemento que recebe o texto; css = variável de cor)
  { key: 'olabel', win: 'obj', sec: 'Textos', label: 'Texto do rótulo (faixa)', def: 'Objetivo atual', max: 120, wide: true, target: 'o-lab' },
  { key: 'odone',  win: 'obj', sec: 'Textos', label: 'Texto ao concluir', def: '✓ Concluída!', max: 40, wide: true, target: 'o-done' },
  { key: 'ocA', win: 'obj', sec: 'Faixa personalizada', label: 'Cor inicial', color: true, def: '#1e3a8a', max: 7, css: '--ca', el: objEl },
  { key: 'ocB', win: 'obj', sec: 'Faixa personalizada', label: 'Cor final', color: true, def: '#38bdf8', max: 7, css: '--cb', el: objEl },
  { key: 'ocT', win: 'obj', sec: 'Faixa personalizada', label: 'Cor do texto', color: true, def: '#ffffff', max: 7, css: '--ct', el: objEl },
  { key: 'txtmsg', win: 'fx', sec: 'Efeitos · extras', label: 'Texto', def: 'MASTERIZADO!', max: 40, wide: true, target: 'mtext-t' },
  { key: 'txtcol', win: 'fx', sec: 'Efeitos · extras', label: 'Cor do texto', color: true, def: '#ffd54a', max: 7, css: '--txc', el: mtextEl }
];

layout.fx = layout.fx || {}; layout.open = layout.open || {}; layout.num = layout.num || {}; layout.txt = layout.txt || {}; layout.win = layout.win || {};
FX.forEach(o => {
  const v = q.get(o.param) || layout.fx[o.key];
  o.cur = o.opts.some(x => x[0] === v) ? v : (o.def || o.opts[0][0]);
  o.el.dataset[o.attr] = o.cur;
});
const applyNum = n => {
  if (n.css) { if (n.auto && !n.cur) n.el.style.removeProperty(n.css); else n.el.style.setProperty(n.css, n.map ? n.map(n.cur) : n.cur + (n.unit == null ? 'px' : n.unit)); }
  if (n.flag) { if (n.cur > 0) n.el.dataset[n.flag] = '1'; else delete n.el.dataset[n.flag]; }   // liga a regra de fonte própria
};
const numVal = k => NUMS.find(n => n.key === k).cur;
NUMS.forEach(n => { const v = layout.num[n.key]; n.cur = v != null && !isNaN(+v) ? +v : n.def; applyNum(n); });
const txtOf = t => layout.txt[t.key] == null ? t.def : layout.txt[t.key];
function applyTxt() {
  TXTS.forEach(t => {
    const v = txtOf(t);
    if (t.target) $(t.target).textContent = v;
    else if (/^#[0-9a-f]{6}$/i.test(v)) t.el.style.setProperty(t.css, v);
  });
  layoutStrip();
}
applyTxt();
function applyFx(o, v) { o.cur = v; o.el.dataset[o.attr] = v; layout.fx[o.key] = v; }

function replayAlert() {                  // mostra de novo o alerta para ver o efeito
  alertEl.classList.remove('show');
  setTimeout(() => { if (editing) alertEl.classList.add('show'); }, 800);
}

function updateHint() {
  const f = (k, p) => p ? `&${k}x=${Math.round(p.x)}&${k}y=${Math.round(p.y)}&${k}s=${(p.s || 1).toFixed(2)}` : '';
  const fx = FX.map(o => o.cur !== (o.def || o.opts[0][0]) ? `&${o.param}=${o.cur}` : '').join('');
  console.log('[TrackQuest] parâmetros de URL equivalentes:', f('a', layout.alert) + f('p', layout.prog) + fx);
}
$('bar-foot').textContent = `${APP.name} · v${APP.version} · ${APP.year}`;

/* ---------- menu em abas dentro da barra: abre para baixo ---------- */
const TABS = [['geral','Geral'],['alert','Alerta'],['prog','Painel de dados'],['obj','Objetivo'],['grid','Conquistas'],['fx','Efeitos']];
const PRESETS = [
  { name: 'Arcade',      set: { in: 'slide', shine: 'sweep', abd: 'default', theme: 'neon',   light: 'orbit', blink: 'soft', pbd: 'default', pfx: 'none', ostyle: 'glass',   obd: 'default', ofx: 'none', osb: 'glass' } },
  { name: 'Clean',       set: { in: 'fade',  shine: 'none',  abd: 'round',   theme: 'escuro', light: 'none',  blink: 'soft', pbd: 'round',   pfx: 'none', ostyle: 'glass',   obd: 'round',   ofx: 'none', osb: 'glass' } },
  { name: 'Minimalista', set: { in: 'fade',  shine: 'none',  abd: 'none',    theme: 'escuro', light: 'none',  blink: 'none', pbd: 'none',    pfx: 'none', ostyle: 'minimal', obd: 'none',    ofx: 'none', osb: 'glass' } },
  { name: 'Neon',        set: { in: 'zoom',  shine: 'pulse', abd: 'round',   theme: 'neon',   light: 'orbit', blink: 'strong', pbd: 'round', pfx: 'neon', ostyle: 'neon',    obd: 'round',   ofx: 'spin', osb: 'dark' } }
];
const barEl = $('bar'), bPanel = $('b-panel');
const sndBox = $('bar-snd'), credRow = $('cred-row');            // guardados agora: ao limpar o painel eles saem do documento
let curTab = null;
const mkEl = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (tag === 'button') e.type = 'button'; return e; };

function afterChange(o) {
  if (o.win === 'alert') replayAlert(); else if (o.key === 'blink') pulse();
  if (o.after) o.after();
}

/* seletor de cores: paleta pronta + controles de matiz, saturação e brilho */
const PALETTE = ['#ffffff','#d9dbe3','#8f98b8','#1b1e2b','#000000','#ff4d4d','#ff8a1f','#ffd54a','#a3e635',
                 '#5dff9a','#2dd4bf','#7df9ff','#4a7bff','#1e3a8a','#b36bff','#ff5ad9','#7c2d12','#065f46'];
const hex2hsl = hex => {
  const r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0;
  if (mx !== mn) {
    const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = (mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60;
  }
  return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
};
const hsl2hex = (h, s, l) => {
  s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return '#' + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
};

function openPalette(row, o, swatch, hexInp) {
  const old = row.querySelector('.w-pal');
  document.querySelectorAll('.w-pal').forEach(p => p.remove());
  if (old) return;                                              // clicar de novo fecha
  const cur = txtOf(o); let [h, s, l] = hex2hsl(/^#[0-9a-f]{6}$/i.test(cur) ? cur : o.def);
  const pal = mkEl('div', 'w-pal'), grid = mkEl('div', 'w-sw');
  const set = hex => { layout.txt[o.key] = hex; applyTxt(); saveLayout(); swatch.style.background = hex; hexInp.value = hex; };
  const mkSl = (lab, max, val, onIn) => {
    const w = mkEl('label', 'w-sl'), r = document.createElement('input');
    r.type = 'range'; r.min = 0; r.max = max; r.value = val;
    r.addEventListener('input', () => { onIn(+r.value); tracks(); set(hsl2hex(h, s, l)); });
    w.append(mkEl('span', '', lab), r); return [w, r];
  };
  const [wh, rh] = mkSl('Matiz', 360, h, v => { h = v; }), [ws, rs] = mkSl('Saturação', 100, s, v => { s = v; }), [wl, rl] = mkSl('Brilho', 100, l, v => { l = v; });
  const tracks = () => {
    rh.style.background = 'linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)';
    rs.style.background = `linear-gradient(90deg,hsl(${h} 0% ${l}%),hsl(${h} 100% ${l}%))`;
    rl.style.background = `linear-gradient(90deg,#000,hsl(${h} ${s}% 50%),#fff)`;
  };
  PALETTE.forEach(c => {
    const b = mkEl('button', 'w-sw1'); b.style.background = c; b.title = c;
    b.addEventListener('click', () => { [h, s, l] = hex2hsl(c); rh.value = h; rs.value = s; rl.value = l; tracks(); set(c); });
    grid.appendChild(b);
  });
  tracks(); pal.append(grid, wh, ws, wl); row.appendChild(pal);
}

/* restaurar tudo, com confirmação */
function askRestore() { $('confirm').classList.add('on'); }
function doRestore() { try { localStorage.removeItem('ra-overlay-layout'); } catch (e) {} location.reload(); }
$('cf-yes').addEventListener('click', doRestore);
$('cf-no').addEventListener('click', () => $('confirm').classList.remove('on'));

const NOTES = {
  geral: ['Como entrar com a sua conta', 'Passo a passo: 1) no site retroachievements.org, abra Configurações e a seção Chaves. 2) Copie a "Web API Key" (ela não é a sua senha). 3) Digite abaixo o seu usuário e essa chave e clique em "Salvar e conectar". Os dados ficam guardados só neste navegador (OBS) e não vão para os arquivos do TrackQuest. Se a chave vazar, gere outra no mesmo lugar.'],
  alert: ['Sobre o alerta de conquista', 'O alerta aparece quando uma conquista nova é detectada (a checagem é de 8 em 8 segundos), e conquistas seguidas entram numa fila. Arraste o alerta para posicioná-lo, use o canto branco ou a roda do mouse para o tamanho e a alça da lateral para a largura. Desligue o alerta acima se não quiser vê-lo; o painel de dados, o de objetivo e o de conquistas continuam funcionando.'],
  prog:  ['Sobre o painel de dados', 'Mostra o jogo atual, o rich presence, a barra (azul = ganhas, dourado = hardcore), o contador, a porcentagem e o tempo jogado gravado pelo RA. Ele se atualiza sozinho a cada minuto e logo depois de cada conquista. O ícone do jogo aceita luz, efeito e tamanho próprios.'],
  obj:   ['Sobre o objetivo', 'Use "Escolher objetivo" para montar uma fila de conquistas do jogo atual. A primeira aparece no painel e, ao ser ganha, mostra "Concluída!" e passa para a próxima. A faixa de cima é um texto livre que pode rolar na horizontal. A tradução é automática (serviço gratuito) e fica guardada; se falhar, aparece o texto original.'],
  fx:    ['Sobre os efeitos de masterização', 'Quando você masteriza um jogo, o TrackQuest pode soltar bolinhas com as badges, mostrar um GIF no meio da tela, soltar GIFs caindo junto, dar um flash e escrever um texto grande. Em "O que aparece ao masterizar" você escolhe bolinhas, GIF ou os dois, e o flash e o texto são extras independentes. O GIF e o texto podem ser arrastados na tela (E no Interagir). Use Testar ou a tecla B para ver o resultado.'],
  grid:  ['Sobre o painel de conquistas', 'Mostra todas as badges do jogo: as bloqueadas ficam com efeito e as ganhas, coloridas. Ao liberar uma, o personagem do arquivo Assets/img/runner.png dá a cabeçada nela (troque o arquivo para mudar o personagem). A rolagem para cima ou para baixo só acontece quando as badges não cabem na altura máxima: diminua a altura ou aumente o tamanho das badges.']
};

function rowFor(o, win) {
  if (o.note) return mkEl('div', 'w-note', o.note);
  const row = mkEl('div', 'w-row'); row.appendChild(mkEl('span', 'w-lab', typeof o.label === 'function' ? o.label() : o.label));
  if (o.btn) {                                                    // botão de ação
    const b = mkEl('button', 'wchip', o.btn); b.addEventListener('click', o.fn); row.appendChild(b);
    if (o.btn2 && o.has && o.has()) { const b2 = mkEl('button', 'wchip', o.btn2); b2.addEventListener('click', o.fn2); row.appendChild(b2); }
  } else if (o.opts) {                                            // escolha: botões com ✓ no selecionado
    const box = mkEl('div', 'w-opts');
    o.opts.forEach(([v, name]) => {
      const b = mkEl('button', 'wchip' + (o.cur === v ? ' on' : ''), name);
      b.addEventListener('click', () => { applyFx(o, v); saveLayout(); afterChange(o); renderWin(win); });
      box.appendChild(b);
    });
    row.appendChild(box);
  } else if (o.min != null) {                                     // número: − valor +
    const box = mkEl('div', 'w-num'), inp = document.createElement('input');
    inp.type = 'text'; inp.value = o.cur; inp.autocomplete = 'off';
    const set = v => {
      v = Math.round(clamp(+v || o.def, o.min, o.max)); o.cur = v; layout.num[o.key] = v;
      applyNum(o); saveLayout(); if (o.after) o.after(); renderWin(win);
    };
    const minus = mkEl('button', 'wchip', '−'), plus = mkEl('button', 'wchip', '+');
    minus.addEventListener('click', () => set(o.cur - o.step));
    plus.addEventListener('click', () => set(o.cur + o.step));
    inp.addEventListener('change', () => set(inp.value));
    box.append(minus, inp, plus); row.appendChild(box);
  } else if (o.color) {                                           // cor: amostra que abre a paleta + código
    const box = mkEl('div', 'w-num'), sw = mkEl('button', 'w-swatch'), inp = document.createElement('input');
    inp.type = 'text'; inp.maxLength = 7; inp.autocomplete = 'off'; inp.spellcheck = false; inp.value = txtOf(o); sw.style.background = txtOf(o);
    sw.addEventListener('click', () => openPalette(row, o, sw, inp));
    inp.addEventListener('input', () => {
      layout.txt[o.key] = inp.value; applyTxt(); saveLayout();
      if (/^#[0-9a-f]{6}$/i.test(inp.value)) sw.style.background = inp.value;
    });
    box.append(sw, inp); row.appendChild(box);
  } else {                                                        // texto
    const inp = document.createElement('input');
    inp.type = 'text'; inp.maxLength = o.max || 40; inp.autocomplete = 'off'; inp.spellcheck = false; inp.value = txtOf(o);
    if (o.wide) inp.className = 'w-wide';
    inp.addEventListener('input', () => { layout.txt[o.key] = inp.value; applyTxt(); saveLayout(); if (o.key === 'olabel') renderObjective(); });
    row.appendChild(inp);
  }
  return row;
}

function renderWin(key) {
  bPanel.textContent = '';
  const sec = name => {                                          // seção que abre e fecha (clique no título)
    const s = mkEl('div', 'w-sec'), tag = mkEl('button', 'w-tag', name), inn = mkEl('div', 'w-in'), k = key + ':' + name;
    s.classList.toggle('closed', layout.open[k] != null ? !layout.open[k] : /^Efeitos · (básico|formato e borda|imagens|final e ícone|GIF caindo|extras)/.test(name));
    tag.addEventListener('click', () => { layout.open[k] = s.classList.toggle('closed') ? false : true; saveLayout(); });
    s.append(tag, inn); bPanel.appendChild(s); return inn;
  };
  if (key === 'geral') {                                         // conta primeiro, depois sons
    const c = sec('Conta RetroAchievements');
    c.append(credRow, mkEl('div', 'w-notehead', NOTES.geral[0]), mkEl('div', 'w-note', NOTES.geral[1]));
    sec('Sons').appendChild(sndBox);
  }
  const items = [...FX, ...NUMS, ...TXTS, ...BTNS].filter(o => [].concat(o.win).includes(key)), names = [];
  items.forEach(o => { if (!names.includes(o.sec)) names.push(o.sec); });
  if (key === 'fx') {
    const ORDER = ['Estilo do efeito', 'Efeitos · GIF no meio da tela', 'Efeitos · básico', 'Efeitos · formato e borda', 'Efeitos · imagens', 'Efeitos · GIF caindo', 'Efeitos · final e ícone do jogo', 'Efeitos · extras'];
    names.sort((x, y) => ORDER.indexOf(x) - ORDER.indexOf(y));
  }
  names.forEach(n => { const s = sec(n); items.filter(o => o.sec === n).forEach(o => s.appendChild(rowFor(o, key))); });
  if (key === 'geral') {                                         // estilos prontos de painel, por último
    const r = mkEl('div', 'w-opts');
    PRESETS.forEach(p => {
      const b = mkEl('button', 'wchip', p.name);
      b.addEventListener('click', () => {
        FX.forEach(o => { if (p.set[o.key]) applyFx(o, p.set[o.key]); });
        saveLayout(); replayAlert(); pulse(); FX.forEach(o => { if (o.after) o.after(); }); renderWin(key);
      });
      r.appendChild(b);
    });
    sec('Estilo de painel').appendChild(r);
  } else if (NOTES[key]) sec(NOTES[key][0]).appendChild(mkEl('div', 'w-note', NOTES[key][1]));
}

function setTab(key) {
  curTab = key; barEl.dataset.tab = key || '';
  document.querySelectorAll('#b-tabs .chip').forEach(b => b.classList.toggle('on', b.dataset.tab === key));
  if (key) renderWin(key); else bPanel.textContent = '';
}
function closeWins() { setTab(null); }
TABS.forEach(([k, name]) => {
  const b = mkEl('button', 'chip', name); b.dataset.tab = k;
  b.addEventListener('click', () => setTab(curTab === k ? null : k));
  $('b-tabs').appendChild(b);
});
barEl.dataset.tab = '';

/* o menu também pode ser arrastado (pela área de ajuda) */
function placeBar(p) {
  barEl.style.left = p.x + 'px'; barEl.style.top = p.y + 'px';
  barEl.style.transformOrigin = 'top left'; barEl.style.transform = 'scale(calc(1.54 * var(--ui, 1)))';
}
if (layout.bar) placeBar(layout.bar);
$('b-drag').addEventListener('pointerdown', e => {
  if (!editing) return;
  e.preventDefault();
  const r = barEl.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
  const move = ev => { layout.bar = { x: clamp(ev.clientX - dx, 0, innerWidth - 120), y: clamp(ev.clientY - dy, 0, innerHeight - 60) }; placeBar(layout.bar); };
  const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); saveLayout(); };
  addEventListener('pointermove', move); addEventListener('pointerup', up);
});

/* ---------- ímã: o painel gruda nas bordas da tela e nos outros painéis ---------- */
const PANELS = [[alertEl, 'alert'], [progEl, 'prog'], [objEl, 'obj'], [gridEl, 'grid'], [mgifEl, 'mgif'], [mtextEl, 'mtext']];
function snapPos(name, x, y, w, h, off) {
  if (off) return { x, y };
  const T = 14, G = 8, xs = [0, innerWidth - w], ys = [0, innerHeight - h];
  PANELS.forEach(([el, n]) => {
    if (n === name || getComputedStyle(el).display === 'none') return;
    const o = el.getBoundingClientRect(); if (!o.width) return;
    xs.push(o.right + G, o.left - w - G, o.left, o.right - w);
    ys.push(o.bottom + G, o.top - h - G, o.top, o.bottom - h);
  });
  const best = (v, arr) => arr.reduce((b, c) => Math.abs(c - v) < Math.abs(b - v) ? c : b, arr[0]);
  const nx = best(x, xs), ny = best(y, ys);
  return { x: Math.abs(nx - x) <= T ? nx : x, y: Math.abs(ny - y) <= T ? ny : y };
}

function toggleEdit() {
  editing = !editing;
  document.body.classList.toggle('editing', editing);
  if (editing) {
    $('intro').classList.remove('on');
    fill(demoSamples[0]);
    renderObjective(); updateObjInfo(); renderGrid(); renderMgif(); renderMtext();
    const t = $('timer'); t.style.transition = 'none'; t.style.width = '100%';
    alertEl.classList.add('show');
    if (!$('gtitle').textContent) {
      $('gtitle').textContent = 'Nome do jogo'; $('gstate').textContent = 'Rich presence';
      $('bsoft').style.width = '40%'; $('bhard').style.width = '25%';
      $('pnum').textContent = '0'; $('ptot').textContent = ' / 0 conquistas';
    }
    progEl.classList.add('ready'); progEl.classList.remove('dim');
    updateHint();
  } else {
    alertEl.classList.remove('show');
    if ($('gtitle').textContent === 'Nome do jogo') { progEl.classList.remove('ready'); $('gtitle').textContent = ''; }
    $('hint').textContent = '';
    $('picker').classList.remove('on'); closeWins();
    showing = false; next(); renderObjective(); renderGrid(); renderMgif(); renderMtext();
  }
}

PANELS.forEach(([el, name]) => {
  const handle = document.createElement('div'); handle.className = 'rh'; el.appendChild(handle);    // tamanho (escala)
  const wHandle = document.createElement('div'); wHandle.className = 'rw'; el.appendChild(wHandle); // só a largura

  el.addEventListener('pointerdown', e => {
    if (!editing) return;
    e.preventDefault();
    const mode = e.target === handle ? 'resize' : e.target === wHandle ? 'width' : 'drag';
    anchor(el, name);
    const r = el.getBoundingClientRect(), s0 = getS(el);
    const dx = e.clientX - r.left, dy = e.clientY - r.top;
    const move = ev => {
      if (mode === 'drag') {
        const s = snapPos(name, ev.clientX - dx, ev.clientY - dy, r.width, r.height, ev.altKey);   // Alt solta o ímã
        layout[name].x = clamp(s.x, 0, innerWidth - r.width);
        layout[name].y = clamp(s.y, 0, innerHeight - r.height);
      } else if (mode === 'width') {
        layout[name].w = Math.round(clamp((ev.clientX - r.left) / s0, 240, 1400));   // largura sem esticar o conteúdo
      } else {
        layout[name].s = clamp(s0 * (ev.clientX - r.left) / r.width, 0.4, 3);
      }
      place(el, layout[name]); updateHint(); if (name === 'obj') { layoutStrip(); fitBadge(); }
    };
    const up = () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up);
      saveLayout();
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  });

  el.addEventListener('wheel', e => {
    if (!editing) return;
    e.preventDefault();
    anchor(el, name);
    layout[name].s = clamp(getS(el) * (e.deltaY < 0 ? 1.05 : 0.95), 0.4, 3);
    place(el, layout[name]); updateHint(); saveLayout();
  }, { passive: false });
});

addEventListener('keydown', e => {
  if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
  const k = e.key.toLowerCase();
  if ($('confirm').classList.contains('on')) {                    // confirmação aberta: S/Enter confirma, N/Esc cancela
    if (['s', 'y', 'enter'].includes(k)) doRestore(); else if (['n', 'escape'].includes(k)) $('confirm').classList.remove('on');
    return;
  }
  if (k === 'e') toggleEdit();
  if (k === 'r' && editing) askRestore();
});

/* ---------- upload dos sons pelo menu (modo edição) ---------- */
const idb = (() => {
  let dbp;
  const open = () => dbp = dbp || new Promise((res, rej) => {
    const r = indexedDB.open('ra-overlay', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('sfx');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const tx = (mode, fn) => open().then(db => new Promise((res, rej) => {
    const t = db.transaction('sfx', mode), rq = fn(t.objectStore('sfx'));
    t.oncomplete = () => res(rq && rq.result); t.onerror = () => rej(t.error);
  }));
  return { get: k => tx('readonly', st => st.get(k)), set: (k, v) => tx('readwrite', st => st.put(v, k)),
           del: k => tx('readwrite', st => st.delete(k)) };
})();

function setUpl(key, v) {
  if (upl[key]) URL.revokeObjectURL(upl[key].url);
  upl[key] = { name: v.name, url: URL.createObjectURL(v.blob) };
}
function clearUpl(key) { if (upl[key]) URL.revokeObjectURL(upl[key].url); upl[key] = null; }

(() => {
  const box = $('bar-snd');
  const chip = t => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = t; return b; };
  [['ach', 'Som da conquista', false], ['master', 'Som da masterização', true]].forEach(([key, title, special]) => {
    const row = document.createElement('div'); row.className = 'snd-row';
    const t = document.createElement('span'); t.textContent = title + ':';
    const pick = chip('Escolher arquivo'), test = chip('▶ Testar'), del = chip('Remover');
    const nm = document.createElement('span'); nm.className = 'snd-name';
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'audio/*,.ogg,.mp3,.wav,.m4a'; inp.style.display = 'none';
    const refresh = () => {
      nm.textContent = upl[key] ? 'enviado: ' + upl[key].name : 'usando o arquivo da pasta';
      del.style.display = upl[key] ? '' : 'none';
    };
    pick.addEventListener('click', () => inp.click());
    test.addEventListener('click', () => chime(special, false));
    del.addEventListener('click', () => { idb.del(key).catch(() => {}); clearUpl(key); refresh(); });
    inp.addEventListener('change', async () => {
      const f = inp.files && inp.files[0]; inp.value = '';
      if (!f) return;
      if (f.size > 10 * 1024 * 1024) { nm.textContent = 'Arquivo grande demais (máximo 10 MB)'; return; }
      if (!/^audio\//.test(f.type) && !/\.(ogg|mp3|wav|m4a)$/i.test(f.name)) { nm.textContent = 'Use um arquivo de som (.ogg, .mp3, .wav)'; return; }
      try {
        await idb.set(key, { name: f.name, blob: f });
        setUpl(key, { name: f.name, blob: f }); refresh(); chime(special, false);
      } catch (e) { nm.textContent = 'Não foi possível salvar o som neste navegador'; }
    });
    row.append(t, pick, test, del, nm, inp); box.appendChild(row);
    idb.get(key).then(v => { if (v && v.blob) setUpl(key, v); refresh(); }).catch(refresh);
  });
})();

/* ---------- painel de objetivo: a conquista que estamos tentando fazer ---------- */
const OBJ_KEY = 'ra-overlay-obj';                      // { idDoJogo: [idsDasConquistas na ordem da fila] }
let curGame = null, objFlash = false, objFlashT = null, pkSort = 0;
const objSeen = new Set();                             // objetivos vistos "ainda não ganhos" (para o efeito Concluída!)
const SORTS = ['Ordem do jogo', 'Mais pontos', 'Mais raras'];
const SAMPLE_OBJ = { Title: 'Nome da conquista', Description: 'Aqui aparece a descrição do objetivo atual.', Points: 10, BadgeName: '00000' };

const objStore = () => { try { return JSON.parse(localStorage.getItem(OBJ_KEY) || '{}'); } catch (e) { return {}; } };
const objSave = s => { try { localStorage.setItem(OBJ_KEY, JSON.stringify(s)); } catch (e) {} };
const objQueue = () => (curGame && objStore()[String(curGame.ID)]) || [];
const setObjQueue = ids => {
  const s = objStore(), k = String(curGame.ID);
  if (ids.length) s[k] = ids; else delete s[k];
  objSave(s);
};
const ach = id => curGame && curGame.Achievements && curGame.Achievements[id];
const isEarned = a => !!(a.DateEarned || a.DateEarnedHardcore || manDone(a));
const rarity = a => {
  const players = curGame && (curGame.NumDistinctPlayers || curGame.NumDistinctPlayersCasual);
  return !a.Unofficial && players && a.NumAwarded != null ? (a.NumAwarded / players * 100).toFixed(1) + '% dos jogadores' : '';
};

/* tradução automática (serviço gratuito MyMemory; o resultado fica guardado para não repetir) */
const TR_KEY = 'ra-overlay-tr', trBusy = new Set();
let trCache = {};
try { trCache = JSON.parse(localStorage.getItem(TR_KEY) || '{}'); } catch (e) {}
function tr(text) {
  const lang = objEl.dataset.lang;
  if (!text || !lang || lang === 'orig') return text;
  const k = lang + '|' + text;
  if (trCache[k]) return trCache[k];
  if (!trBusy.has(k) && text.length <= 480 && typeof fetch === 'function') {
    trBusy.add(k);
    fetch('https://api.mymemory.translated.net/get?q=' + encodeURIComponent(text) + '&langpair=en|' + lang)
      .then(r => r.json())
      .then(j => {
        const t = j && j.responseData && j.responseData.translatedText;
        if (t && +j.responseStatus === 200 && !/MYMEMORY WARNING/i.test(t)) {
          const ta = document.createElement('textarea'); ta.innerHTML = t; trCache[k] = ta.value;
          try { localStorage.setItem(TR_KEY, JSON.stringify(trCache)); } catch (e) {}
          renderObjective();
        }
      })
      .catch(() => {})
      .then(() => trBusy.delete(k));
  }
  return text;                                   // enquanto não chega a tradução, mostra o original
}

function layoutStrip() {                         // faixa de cima: o texto editável rola quando não cabe
  const strip = objEl.querySelector('.o-strip'), track = $('o-track'), d = $('o-lab');
  track.classList.remove('scroll'); track.style.removeProperty('--shift');
  const dup = track.querySelector('.dup'); if (dup) dup.remove();
  strip.style.display = d.textContent.trim() ? '' : 'none';
  const mode = objEl.dataset.scroll || 'auto';
  if (mode === 'off' || !d.textContent.trim()) return;
  if (mode === 'always' || d.offsetWidth > strip.clientWidth - 32) {
    const c = d.cloneNode(true); c.removeAttribute('id'); c.className = 'dup'; track.appendChild(c);
    const shift = d.offsetWidth + 80, speed = (NUMS.find(n => n.key === 'ospd') || { cur: 60 }).cur || 60;
    track.style.setProperty('--shift', shift + 'px'); track.style.setProperty('--dur', (shift / speed) + 's');
    track.classList.add('scroll');
  }
}

function fitBadge() {                            // a imagem ocupa a altura do bloco título + descrição + pontos
  const h = Math.max(60, Math.round(objEl.querySelector('.o-body').offsetHeight));
  $('o-badge').style.width = $('o-badge').style.height = h + 'px';
}

function fillObjective(a, n) {
  setBadge($('o-badge'), a, true);                          // badge bloqueada (cinza); não oficiais aceitam imagem própria
  const T = a === SAMPLE_OBJ ? (x => x) : tr;                   // o exemplo do modo edição não é traduzido
  $('o-title').textContent = T(a.Title);
  $('o-desc').textContent = T(a.Description);
  $('o-pts').textContent = a.Points + ' pts';
  $('o-rar').textContent = rarity(a);
  $('o-queue').textContent = n > 1 ? `+${n - 1} na fila` : '';
  $('o-unoff').textContent = a.Unofficial ? 'não oficial' : '';
  layoutStrip(); fitBadge();
}

function renderObjective() {
  if (objFlash) { objEl.classList.add('show', 'done'); return; }      // mostra "Concluída!" sobre o conteúdo anterior
  objEl.classList.remove('done');
  const ids = objQueue();
  const a = ids.map(ach).find(x => x && !isEarned(x));
  if (a) { fillObjective(a, ids.length); objEl.classList.add('show'); }
  else if (editing) { fillObjective(SAMPLE_OBJ, 1); objEl.classList.add('show'); }   // exemplo para posicionar o painel
  else if (objEl.dataset.odata === 'off' && txtOf(TXTS[0]).trim()) objEl.classList.add('show');   // sem dados: só a faixa de texto
  else objEl.classList.remove('show');
  updateObjInfo();
}

// tira o objetivo da fila; se era o primeiro, mostra "Concluída!" e depois avança para o próximo
function objDone(gameId, id, title, silent) {
  const s = objStore(), q = s[gameId] || [];
  if (!q.includes(id)) return;
  const rest = q.filter(x => x !== id);
  if (rest.length) s[gameId] = rest; else delete s[gameId];
  objSave(s);
  if (!curGame || String(curGame.ID) !== String(gameId)) return;
  if (!silent && q[0] === id) {
    objFlash = true;
    clearTimeout(objFlashT);
    objFlashT = setTimeout(() => { objFlash = false; renderObjective(); }, 4500);
  }
  renderObjective();
  if ($('picker').classList.contains('on')) renderPicker();
}

function checkObjectives() {
  if (!curGame) return;
  const gid = String(curGame.ID);
  (objStore()[gid] || []).forEach(id => {
    const a = ach(id); if (!a) return;
    const key = gid + ':' + id;
    if (!isEarned(a)) objSeen.add(key);
    else objDone(gid, id, a.Title, !objSeen.has(key));    // já ganha antes de abrir o overlay: sai da fila sem efeito
  });
}

function updateObjInfo() {}                    // (a informação da fila agora aparece na aba Objetivo)

/* lista para escolher os objetivos */
function renderPicker() {
  const list = $('pk-list'); list.textContent = '';
  $('pk-sort').textContent = 'Ordenar: ' + SORTS[pkSort];
  const msg = t => { const d = document.createElement('div'); d.className = 'pk-empty'; d.textContent = t; list.appendChild(d); };
  if (!curGame) { $('pk-title').textContent = 'Escolher objetivo'; return msg('Nenhum jogo lido ainda. Abra um jogo no emulador e espere alguns segundos.'); }
  const gid = String(curGame.ID), ids = objQueue();
  let items = Object.values(curGame.Achievements || {}).filter(a => !isEarned(a));
  $('pk-title').textContent = `${curGame.Title} · ${items.length} pendentes`;
  const f = $('pk-search').value.trim().toLowerCase();
  if (f) items = items.filter(a => (a.Title + ' ' + a.Description).toLowerCase().includes(f));
  items.sort(pkSort === 1 ? (a, b) => b.Points - a.Points
           : pkSort === 2 ? (a, b) => (a.NumAwarded == null ? 1e9 : a.NumAwarded) - (b.NumAwarded == null ? 1e9 : b.NumAwarded)
           : (a, b) => (a.DisplayOrder || 0) - (b.DisplayOrder || 0));
  if (!items.length) return msg(f ? 'Nenhuma conquista encontrada.' : 'Nenhuma conquista pendente neste jogo.');
  items.forEach(a => {
    const id = String(a.ID), pos = ids.indexOf(id);
    const row = document.createElement('div'); row.className = 'pk-item' + (pos >= 0 ? ' sel' : '');
    const n = document.createElement('div'); n.className = 'pk-n'; n.textContent = pos >= 0 ? '#' + (pos + 1) : '';
    const img = document.createElement('img'); setBadge(img, a, true); img.alt = '';
    const tx = document.createElement('div'); tx.className = 'pk-tx';
    const t = document.createElement('div'); t.className = 'pk-t'; t.textContent = a.Title + (a.Unofficial ? '  · não oficial' : '');
    const d = document.createElement('div'); d.className = 'pk-d'; d.textContent = a.Description;
    tx.append(t, d);
    const m = document.createElement('div'); m.className = 'pk-m'; m.textContent = a.Points + ' pts';
    const r = rarity(a); if (r) { const sm = document.createElement('small'); sm.textContent = r; m.appendChild(sm); }
    row.append(n, img, tx, m);
    if (a.Unofficial) {                                  // não oficiais: marcar como ganha e escolher a imagem
      const ex = mkEl('div', 'pk-ex'), done = mkEl('button', 'chip', 'Concluir'), im = mkEl('button', 'chip', customImg.has(id) ? 'Trocar imagem' : 'Imagem 96×96');
      done.addEventListener('click', e => { e.stopPropagation(); manualMark(a); });
      im.addEventListener('click', e => { e.stopPropagation(); pickBadge(a); });
      ex.append(done, im);
      if (customImg.has(id)) { const rm = mkEl('button', 'chip', 'Remover imagem'); rm.addEventListener('click', e => { e.stopPropagation(); removeBadge(a); }); ex.appendChild(rm); }
      row.appendChild(ex);
    }
    row.addEventListener('click', () => {
      const cur = objQueue();
      if (cur.includes(id)) setObjQueue(cur.filter(x => x !== id));
      else { setObjQueue([...cur, id]); objSeen.add(gid + ':' + id); }
      renderObjective(); renderPicker();
    });
    list.appendChild(row);
  });
}

$('pk-close').addEventListener('click', () => $('picker').classList.remove('on'));
$('pk-search').addEventListener('input', renderPicker);
$('pk-sort').addEventListener('click', () => { pkSort = (pkSort + 1) % SORTS.length; renderPicker(); });
$('pk-clear').addEventListener('click', () => { if (curGame) { setObjQueue([]); renderObjective(); renderPicker(); } });

/* ---------- painel de conquistas: grade de badges; a que sai do bloqueio leva uma cabeçada ---------- */
const gridCells = new Map(), gridSeen = new Set(), gridPending = new Set(), gridQ = [];
let gridSig = null, gridBusy = false, rollRaf = 0, rollPos = 0, rollMode = '';
const gIn = $('g-in'), runnerEl = $('runner');
runnerEl.src = 'Assets/img/runner.png';
runnerEl.addEventListener('error', () => { runnerEl.style.visibility = 'hidden'; });

function gridSpeedApply() {                         // velocidade do onda/brilho/flutuar e da rolagem
  gridEl.style.setProperty('--gdur', Math.max(.8, Math.min(12, 160 / numVal('gspd'))) + 's');
  syncRoll();
}

function syncRoll() {                               // rolagem contínua: duplica as badges para o laço ficar sem emenda
  gIn.querySelectorAll('.g-dup').forEach(c => c.remove());
  cancelAnimationFrame(rollRaf); gIn.style.transform = '';
  const mode = gridEl.dataset.gfxb;
  if (mode !== 'up' && mode !== 'down') { rollMode = ''; return; }
  if (!gridCells.size || getComputedStyle(gridEl).display === 'none') return;
  const real = [...gridCells.values()], first = real.find(c => !c.classList.contains('hide'));
  if (!first) return;
  real.forEach(c => { const d = c.cloneNode(true); d.classList.add('g-dup'); gIn.appendChild(d); });
  const dup = gIn.querySelector('.g-dup:not(.hide)'), shift = dup.offsetTop - first.offsetTop, view = $('g-cells').clientHeight;
  if (shift <= view + 1) { gIn.querySelectorAll('.g-dup').forEach(c => c.remove()); return; }   // cabe tudo: não precisa rolar
  if (rollMode !== mode) { rollPos = mode === 'down' ? shift : 0; rollMode = mode; }
  rollPos = Math.min(Math.max(rollPos, 0), shift);
  let last = performance.now();
  const tick = now => {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!gridBusy) {                                // pausa enquanto o personagem dá a cabeçada
      rollPos += (mode === 'down' ? -1 : 1) * numVal('gspd') * dt;
      if (rollPos >= shift) rollPos -= shift; else if (rollPos < 0) rollPos += shift;
    }
    gIn.style.transform = `translate3d(0,${-rollPos}px,0)`;
    rollRaf = requestAnimationFrame(tick);
  };
  rollRaf = requestAnimationFrame(tick);
}

function applyGridFilter() {
  const f = gridEl.dataset.gfilter || 'all';
  gridCells.forEach(c => c.classList.toggle('hide', (f === 'locked' && c.classList.contains('on')) || (f === 'unlocked' && !c.classList.contains('on'))));
  const cs = [...gridCells.values()], off = cs.filter(c => !c.classList.contains('unoff')), un = cs.filter(c => c.classList.contains('unoff'));
  $('g-count').textContent = `${off.filter(c => c.classList.contains('on')).length} / ${off.length}` + (un.length ? ` · não oficiais ${un.filter(c => c.classList.contains('on')).length}/${un.length}` : '');
  syncRoll();
}

function renderGrid() {
  if (gridEl.dataset.on === 'off') return;
  const list = curGame ? Object.values(curGame.Achievements || {}) : [];
  if (!list.length) {                                   // sem jogo: no modo edição mostra quadrados de exemplo
    gridSig = null; gridCells.clear(); gIn.textContent = '';
    if (editing) {
      for (let i = 0; i < 18; i++) { const c = mkEl('div', 'g-cell' + (i % 4 === 0 ? ' on' : '')); c.style.setProperty('--i', i); gIn.appendChild(c); }
      $('g-title').textContent = 'Nome do jogo'; $('g-count').textContent = '0 / 0'; gridEl.classList.add('show');
    } else gridEl.classList.remove('show');
    return;
  }
  const sort = gridEl.dataset.gsort || 'game';
  list.sort(sort === 'points' ? (a, b) => b.Points - a.Points
          : sort === 'rare' ? (a, b) => (a.NumAwarded == null ? 1e9 : a.NumAwarded) - (b.NumAwarded == null ? 1e9 : b.NumAwarded)
          : (a, b) => (a.DisplayOrder || 0) - (b.DisplayOrder || 0));
  const sig = curGame.ID + '|' + sort + '|' + list.length;
  if (gridSig !== sig) {                                // jogo ou ordem mudou: monta de novo
    if (!gridSig || gridSig.split('|')[0] !== String(curGame.ID)) gridSeen.clear();
    gIn.textContent = ''; gridCells.clear(); gridPending.clear(); gridQ.length = 0;
    list.forEach((a, i) => {
      const c = mkEl('div', 'g-cell'), im = document.createElement('img');
      setBadge(im, a, false); im.alt = ''; c.appendChild(im); c.style.setProperty('--i', i); if (a.Unofficial) c.classList.add('unoff');
      gridCells.set(String(a.ID), c); gIn.appendChild(c);
    });
    gridSig = sig;
  }
  list.forEach(a => {                                   // estados: ganhas ficam coloridas; recém-ganhas levam a cabeçada
    const id = String(a.ID), c = gridCells.get(id); if (!c) return;
    if (isEarned(a)) {
      if (!c.classList.contains('on') && !gridPending.has(id)) { if (gridSeen.has(id)) gridUnlock(id); else c.classList.add('on'); }
    } else gridSeen.add(id);
  });
  $('g-title').textContent = curGame.Title;
  gridEl.classList.add('show');
  applyGridFilter();
}

function gridUnlock(id) {
  id = String(id);
  const c = gridCells.get(id);
  if (!c || c.classList.contains('on') || gridPending.has(id)) return;
  gridPending.add(id); gridQ.push(id); gridRun();
}

function gridRun() {
  if (gridBusy || !gridQ.length) return;
  const id = gridQ.shift(), cell = gridCells.get(id);
  const reveal = () => {
    if (!cell) return;
    cell.classList.add('on', 'bump'); setTimeout(() => cell.classList.remove('bump'), 650);
    const a = ach(id);
    if (a) { const p = mkEl('span', 'g-pop', '+' + a.Points); cell.appendChild(p); setTimeout(() => p.remove(), 950); }
    gridPending.delete(id); applyGridFilter();
  };
  const visible = gridEl.classList.contains('show') && getComputedStyle(gridEl).display !== 'none';
  if (!cell || !visible || gridEl.dataset.gan === 'off' || !runnerEl.animate) { reveal(); return gridRun(); }
  gridBusy = true;
  const sc = getS(gridEl) || 1, gr = gridEl.getBoundingClientRect(), cr = cell.getBoundingClientRect();
  const rs = runnerEl.offsetWidth || 44, cx = (cr.left - gr.left) / sc + cr.width / sc / 2 - rs / 2, gw = gridEl.offsetWidth, D = 2200;
  runnerEl.style.display = 'block'; runnerEl.style.top = ((cr.bottom - gr.top) / sc + 2) + 'px';
  const anim = runnerEl.animate([
    { transform: `translate(${-rs - 12}px,0)`, offset: 0 },
    { transform: `translate(${cx}px,0)`,       offset: .5 },
    { transform: `translate(${cx}px,-20px)`,   offset: .58 },    // a cabeçada
    { transform: `translate(${cx}px,0)`,       offset: .68 },
    { transform: `translate(${gw + 12}px,0)`,  offset: 1 }
  ], { duration: D, easing: 'linear' });
  setTimeout(reveal, D * .58);
  const end = () => { runnerEl.style.display = 'none'; gridBusy = false; gridRun(); };
  anim.onfinish = end; anim.oncancel = end;
}

gridSpeedApply();

/* ---------- bolinhas: formatos, PNG próprio, ícone quadrado e final estourando ---------- */
const SHAPES = {
  circle: 'circle(50% at 50% 50%)',
  square: 'inset(0 round 12%)',
  star: 'polygon(50% 0%,61% 35%,98% 35%,68% 57%,79% 91%,50% 70%,21% 91%,32% 57%,2% 35%,39% 35%)',
  hex: 'polygon(25% 5%,75% 5%,100% 50%,75% 95%,25% 95%,0% 50%)',
  heart: 'polygon(50% 20%,60% 9%,72% 5%,85% 9%,94% 20%,96% 34%,88% 50%,50% 94%,12% 50%,4% 34%,6% 20%,15% 9%,28% 5%,40% 9%)',
  diamond: 'polygon(50% 0%,100% 50%,50% 100%,0% 50%)',
  triangle: 'polygon(50% 4%,96% 92%,4% 92%)'
};
let bubRaf = 0, bubTimer = 0, ballUrl = null, ballMeta = null, ballMsg = '';
function stopBubbles() { cancelAnimationFrame(bubRaf); clearTimeout(bubTimer); bubEl.textContent = ''; bubEl.style.opacity = ''; }

/* PNG próprio: reduzido na hora para o tamanho escolhido, para ficar leve */
function setBall(v) {
  if (ballUrl) URL.revokeObjectURL(ballUrl);
  ballUrl = v ? URL.createObjectURL(v.blob) : null;
  ballMeta = v ? { name: v.name, w: v.w, h: v.h, kb: Math.max(1, Math.round(v.blob.size / 1024)) } : null;
}
const pngInp = document.createElement('input');
pngInp.type = 'file'; pngInp.accept = 'image/png,image/webp,image/gif'; pngInp.style.display = 'none'; document.body.appendChild(pngInp);
function pickPng() { pngInp.click(); }
function removePng() { idb.del('ball').catch(() => {}); setBall(null); ballMsg = ''; if (curTab === 'geral') renderWin('geral'); }
pngInp.addEventListener('change', async () => {
  const f = pngInp.files && pngInp.files[0]; pngInp.value = '';
  if (!f) return;
  if (!/^image\//.test(f.type) || f.size > 2 * 1024 * 1024) ballMsg = 'Use uma imagem PNG de até 2 MB';
  else try {
    const bmp = await createImageBitmap(f), max = numVal('bpngpx'), k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(bmp, 0, 0, w, h);
    const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
    await idb.set('ball', { name: f.name, blob, w, h }); setBall({ name: f.name, blob, w, h }); ballMsg = '';
  } catch (e) { ballMsg = 'Não foi possível ler essa imagem'; }
  if (curTab === 'geral') renderWin('geral');
});
idb.get('ball').then(v => { if (v && v.blob) setBall(v); }).catch(() => {});

function makeBall(r, url, shape, i, spin, plain) {
  const el = mkEl('div', 'bb'), pop = mkEl('div', 'bp'), bi = mkEl('div', 'bi');
  el.style.width = el.style.height = (r * 2) + 'px';
  if (plain) bi.classList.add('plain'); else bi.style.clipPath = SHAPES[shape];   // PNG sem fundo: só a imagem, como ela é
  if (spin) { bi.style.setProperty('--sp', (2 + Math.random() * 4) + 's'); bi.style.animationDirection = Math.random() < .5 ? 'reverse' : 'normal'; }
  const fallback = () => { const f = mkEl('div', 'bf'); f.style.background = `hsl(${(i * 47) % 360} 70% 55%)`; bi.appendChild(f); };
  if (url) { const im = document.createElement('img'); im.alt = ''; im.addEventListener('error', () => { im.remove(); bi.classList.remove('plain'); bi.style.clipPath = SHAPES[shape]; fallback(); }); im.src = url; bi.appendChild(im); }
  else fallback();
  if ((bubEl.dataset.bf || 'none') === 'hue') bi.style.filter = `hue-rotate(${Math.floor(Math.random() * 360)}deg)`;
  pop.appendChild(bi); el.appendChild(pop); bubEl.appendChild(el);
  return el;
}

function burst() {
  stopBubbles();
  const N = Math.round(numVal('bcount')), D0 = numVal('bsize'), R0 = D0 / 2, spd = numVal('bspd'), dur = numVal('bdur') * 1000;
  const style = bubEl.dataset.style || 'bounce', mixSize = bubEl.dataset.var === 'mix', shapeOpt = bubEl.dataset.shape || 'circle';
  const spin = bubEl.dataset.spin === 'on', end = bubEl.dataset.end || 'fade';
  const W = innerWidth, H = innerHeight;
  let g = { off: 0, soft: 500, hard: 1400 }[bubEl.dataset.grav || 'off'];
  if (style === 'rain' || style === 'fountain') g = Math.max(g, 900); else if (style === 'fireworks') g = Math.max(g, 700);
  else if (style === 'confetti' || style === 'float') g = 0;
  const noCol = style === 'confetti';
  const badges = curGame ? Object.values(curGame.Achievements || {}).filter(a => !a.Unofficial).map(a => media(`/Badge/${a.BadgeName}.png`)) : [];
  const icon = curGame && curGame.ImageIcon ? media(curGame.ImageIcon) : null, imgMode = bubEl.dataset.img || 'badges';
  const png = ballUrl || 'Assets/img/ball.png';
  let urls = imgMode === 'icon' && icon ? [icon] : imgMode === 'mix' && icon ? [...badges, icon]
           : imgMode === 'png' ? [png] : imgMode === 'pngmix' ? (badges.length ? badges.flatMap(b => [png, b]) : [png]) : badges;
  if (!urls.length && icon) urls = [icon];
  urls = urls.slice().sort(() => Math.random() - .5);    // poucas conquistas? as imagens se repetem até completar a quantidade
  const m = mastEl.classList.contains('show') ? mastEl.getBoundingClientRect() : null;
  const cx = m && m.width ? m.left + m.width / 2 : W / 2, cy = m && m.height ? m.top + m.height / 2 : H / 2;
  const shapes = Object.keys(SHAPES), balls = [];

  const spawn = (r, url, shape, i, forcePlain) => {
    const plain = forcePlain || (url === png && (bubEl.dataset.pngbg || 'none') === 'none');
    const el = makeBall(r, url, shape, i, spin || style === 'confetti', plain), ang = Math.random() * Math.PI * 2;
    const b = { el, r, m: r * r, entered: true, enteredB: true, thru: false, w: 0, sway: 0, ph: Math.random() * 6.28, fq: 1 + Math.random() * 1.5 };
    const put = (x, y, vx, vy) => { b.x = x; b.y = y; b.vx = vx; b.vy = vy; };
    const rx = r + Math.random() * Math.max(1, W - 2 * r), jx = (Math.random() - .5) * 20, jy = (Math.random() - .5) * 20;
    if (style === 'rain') { put(rx, -r - Math.random() * H * .7, (Math.random() - .5) * 80, spd * (.3 + Math.random() * .3)); b.entered = false; }
    else if (style === 'confetti') { put(rx, -r - Math.random() * H, 0, spd * (.25 + Math.random() * .25)); b.entered = false; b.thru = true; b.sway = 40 + Math.random() * 60; }
    else if (style === 'float') { put(rx, H + r + Math.random() * H * .6, 0, -spd * (.2 + Math.random() * .3)); b.enteredB = false; b.sway = 30 + Math.random() * 50; }
    else if (style === 'fountain') put(W / 2 + (Math.random() - .5) * 60, H - r, (Math.random() - .5) * spd * .9, -spd * (1.3 + Math.random() * 1.2));
    else if (style === 'ring') { const a2 = i < N ? (i / N) * Math.PI * 2 : ang, v = spd * (.9 + Math.random() * .2); put(cx, cy, Math.cos(a2) * v, Math.sin(a2) * v); }
    else if (style === 'spiral') { const v = spd * (.5 + Math.random() * .5); put(cx, cy, Math.cos(ang) * v, Math.sin(ang) * v); b.w = (Math.random() < .5 ? -1 : 1) * (.8 + Math.random() * 1.2); }
    else if (style === 'fireworks') { const v = spd * (.9 + Math.random() * .9); put(cx + jx, cy + jy, Math.cos(ang) * v, Math.sin(ang) * v - spd * .5); }
    else { const v = spd * (.5 + Math.random() * .6); put(cx + jx, cy + jy, Math.cos(ang) * v, Math.sin(ang) * v); }
    balls.push(b);
  };
  for (let i = 0; i < N; i++) {
    const r = mixSize ? R0 * (.6 + Math.random() * .8) : R0;
    spawn(r, urls.length ? urls[i % urls.length] : null, shapeOpt === 'mix' ? shapes[Math.floor(Math.random() * shapes.length)] : shapeOpt, i);
  }
  if (bubEl.dataset.ico === 'on' && icon) {             // o ícone do jogo, quadrado, caindo junto em alguns tamanhos
    const sizes = { mix: [1.3, 1.9, 2.6], small: [1.2], large: [2.6] }[bubEl.dataset.icosz || 'mix'];
    for (let i = 0; i < Math.round(numVal('bicoqty')); i++) spawn(D0 * sizes[i % sizes.length] / 2, icon, 'square', N + i);
  }
  if (bubEl.dataset.fgif === 'on') {                    // GIF animado caindo junto, sem fundo
    const src = fgifUrl || 'Assets/img/gif-caindo.gif', gr = numVal('fgifs') / 2;
    for (let i = 0; i < Math.round(numVal('fgifq')); i++) spawn(gr, src, 'square', N + 100 + i, true);
  }

  let last = performance.now(), ending = false; const t0 = last;
  function step(now) {
    const dt = Math.min(0.04, (now - last) / 1000); last = now;
    for (const b of balls) {
      if (b.w) { const c = Math.cos(b.w * dt), s = Math.sin(b.w * dt), vx = b.vx * c - b.vy * s; b.vy = b.vx * s + b.vy * c; b.vx = vx; }   // espiral
      b.vy += g * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.sway) b.x += Math.sin(now / 1000 * b.fq + b.ph) * b.sway * dt;                                                              // balanço lateral
      if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); } else if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx); }
      if (b.y < b.r) { if (b.entered) { b.y = b.r; b.vy = Math.abs(b.vy); } } else b.entered = true;
      if (b.y > H - b.r) {
        if (b.thru) { if (b.y > H + b.r) { b.y = -b.r; b.x = b.r + Math.random() * Math.max(1, W - 2 * b.r); b.entered = false; } }   // confete: reaparece no alto
        else if (b.enteredB) { b.y = H - b.r; b.vy = -Math.abs(b.vy) * (g ? .9 : 1); }
      } else b.enteredB = true;
    }
    if (!noCol) for (let i = 0; i < balls.length; i++) for (let k = i + 1; k < balls.length; k++) {   // colisão elástica entre bolinhas
      const a = balls[i], b = balls[k], dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, rr = a.r + b.r;
      if (d2 >= rr * rr || !a.entered || !b.entered) continue;
      const d = Math.sqrt(d2) || .01, nx = dx / d, ny = dy / d, ov = rr - d, ma = a.m, mb = b.m;
      a.x -= nx * ov * mb / (ma + mb); a.y -= ny * ov * mb / (ma + mb); b.x += nx * ov * ma / (ma + mb); b.y += ny * ov * ma / (ma + mb);
      const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rv < 0) { const jj = -2 * rv / (1 / ma + 1 / mb); a.vx -= jj / ma * nx; a.vy -= jj / ma * ny; b.vx += jj / mb * nx; b.vy += jj / mb * ny; }
    }
    for (const b of balls) b.el.style.transform = `translate3d(${b.x - b.r}px,${b.y - b.r}px,0)`;
    const left = dur - (now - t0);
    if (!ending && left < 900 && end !== 'fade') {      // no final: cada uma estoura (ou encolhe) em um instante diferente
      ending = true;
      balls.forEach(b => { b.el.style.setProperty('--pd', (Math.random() * .45) + 's'); b.el.classList.add(end === 'pop' ? 'popping' : 'shrinking'); });
    }
    if (end === 'fade' && left < 1000) bubEl.style.opacity = Math.max(0, left / 1000);
    if (left <= 0) return stopBubbles();
    bubRaf = requestAnimationFrame(step);
  }
  bubRaf = requestAnimationFrame(step);
}

/* ---------- GIF no meio da tela ao masterizar (posição e tamanho como os painéis) ---------- */
let mgifUrl = null, mgifMeta = null, mgifMsg = '', mgifTimer = 0, mgifImg = $('mgif-img');
const DEFAULT_GIF = 'Assets/img/masterizado.gif';
function wireGif(img) {
  img.addEventListener('error', () => { mgifEl.classList.add('empty'); img.style.display = 'none'; });
  img.addEventListener('load', () => { mgifEl.classList.remove('empty'); img.style.display = ''; });
}
wireGif(mgifImg); mgifImg.src = DEFAULT_GIF;
function setGif(v) {
  if (mgifUrl) URL.revokeObjectURL(mgifUrl);
  mgifUrl = v ? URL.createObjectURL(v.blob) : null;
  mgifMeta = v ? { name: v.name, kb: Math.max(1, Math.round(v.blob.size / 1024)) } : null;
  mgifImg.src = mgifUrl || DEFAULT_GIF;
}
const gifInp = document.createElement('input');
gifInp.type = 'file'; gifInp.accept = 'image/gif,image/png,image/webp'; gifInp.style.display = 'none'; document.body.appendChild(gifInp);
function pickGif() { gifInp.click(); }
function removeGif() { idb.del('mgif').catch(() => {}); setGif(null); mgifMsg = ''; if (curTab === 'fx') renderWin('fx'); }
gifInp.addEventListener('change', async () => {
  const f = gifInp.files && gifInp.files[0]; gifInp.value = '';
  if (!f) return;
  if (!/^image\//.test(f.type) || f.size > 3 * 1024 * 1024) mgifMsg = 'Use um GIF ou PNG de até 3 MB';
  else try { await idb.set('mgif', { name: f.name, blob: f }); setGif({ name: f.name, blob: f }); mgifMsg = ''; }
  catch (e) { mgifMsg = 'Não foi possível guardar esse arquivo'; }
  if (curTab === 'fx') renderWin('fx');
});
idb.get('mgif').then(v => { if (v && v.blob) setGif(v); }).catch(() => {});

const fxMode = () => document.documentElement.dataset.fxmode || 'bubbles';
function renderMgif() {                                  // no modo edição o GIF aparece para você posicionar
  const want = fxMode() === 'gif' || fxMode() === 'both';
  if (editing && want) mgifEl.classList.add('show'); else if (!mgifTimer) mgifEl.classList.remove('show', 'out');
}
function showMgif() {
  clearTimeout(mgifTimer); mgifEl.classList.remove('out');
  const fresh = mgifImg.cloneNode(); wireGif(fresh); mgifImg.replaceWith(fresh); mgifImg = fresh;   // recomeça o GIF do primeiro quadro
  mgifEl.classList.add('show');
  mgifTimer = setTimeout(() => {
    mgifEl.classList.add('out');
    mgifTimer = setTimeout(() => { mgifTimer = 0; mgifEl.classList.remove('show', 'out'); renderMgif(); }, 520);
  }, numVal('gifdur') * 1000);
}
function gifPreset() {                                   // escolher uma posição pronta solta o GIF da posição arrastada
  mgifEl.classList.remove('placed');
  ['left', 'top', 'right', 'bottom', 'transformOrigin', 'width'].forEach(p => { mgifEl.style[p] = ''; });
  delete layout.mgif; saveLayout();
}

/* GIF que cai junto com as bolinhas (mantém a animação: não é redimensionado) */
let fgifUrl = null, fgifMeta = null, fgifMsg = '';
function setFgif(v) {
  if (fgifUrl) URL.revokeObjectURL(fgifUrl);
  fgifUrl = v ? URL.createObjectURL(v.blob) : null;
  fgifMeta = v ? { name: v.name, kb: Math.max(1, Math.round(v.blob.size / 1024)) } : null;
}
const fgifInp = document.createElement('input');
fgifInp.type = 'file'; fgifInp.accept = 'image/gif,image/png,image/webp'; fgifInp.style.display = 'none'; document.body.appendChild(fgifInp);
function pickFgif() { fgifInp.click(); }
function removeFgif() { idb.del('fgif').catch(() => {}); setFgif(null); fgifMsg = ''; if (curTab === 'fx') renderWin('fx'); }
fgifInp.addEventListener('change', async () => {
  const f = fgifInp.files && fgifInp.files[0]; fgifInp.value = '';
  if (!f) return;
  if (!/^image\//.test(f.type) || f.size > 1.5 * 1024 * 1024) fgifMsg = 'Use um GIF de até 1,5 MB (quanto menor, mais leve)';
  else try { await idb.set('fgif', { name: f.name, blob: f }); setFgif({ name: f.name, blob: f }); fgifMsg = ''; }
  catch (e) { fgifMsg = 'Não foi possível guardar esse arquivo'; }
  if (curTab === 'fx') renderWin('fx');
});
idb.get('fgif').then(v => { if (v && v.blob) setFgif(v); }).catch(() => {});

/* flash na tela e texto grande */
function flashScreen() {
  const c = document.documentElement.dataset.fxflash;
  if (!c || c === 'off') return;
  mflashEl.dataset.c = c; mflashEl.classList.remove('go'); void mflashEl.offsetWidth; mflashEl.classList.add('go');
}
let mtextTimer = 0;
const textOn = () => document.documentElement.dataset.fxtext === 'on';
function renderMtext() {                                 // no modo edição o texto aparece para você posicionar
  if (editing && textOn()) mtextEl.classList.add('show'); else if (!mtextTimer) mtextEl.classList.remove('show', 'out');
}
function showMtext() {
  if (!textOn()) return;
  clearTimeout(mtextTimer); mtextEl.classList.remove('show', 'out'); void mtextEl.offsetWidth; mtextEl.classList.add('show');
  mtextTimer = setTimeout(() => {
    mtextEl.classList.add('out');
    mtextTimer = setTimeout(() => { mtextTimer = 0; mtextEl.classList.remove('show', 'out'); renderMtext(); }, 520);
  }, numVal('txdur') * 1000);
}

function masteryEffects() {                              // chamado quando o jogo é masterizado (e no teste)
  const m = fxMode();
  flashScreen(); showMtext();
  if (m === 'bubbles' || m === 'both') burst();
  if (m === 'gif' || m === 'both') showMgif();
}

/* ---------- conquistas não oficiais: lista (f=5), badges próprias e marcação manual ---------- */
const unoffCache = new Map(), customImg = new Map(), MAN_KEY = 'ra-overlay-manual';
const unoffOn = () => document.documentElement.dataset.unoff === 'on';
const manStore = () => { try { return JSON.parse(localStorage.getItem(MAN_KEY) || '{}'); } catch (e) { return {}; } };
function manDone(a) { return !!(a.Unofficial && curGame && (manStore()[String(curGame.ID)] || []).includes(String(a.ID))); }

function refreshAll() { renderObjective(); renderGrid(); if ($('picker').classList.contains('on')) renderPicker(); }

function mergeUnoff(list) {                                 // junta ao jogo atual só o que ainda não existe como oficial
  Object.keys(curGame.Achievements || {}).forEach(k => { if (curGame.Achievements[k].Unofficial) delete curGame.Achievements[k]; });
  curGame.Achievements = curGame.Achievements || {};
  list.forEach(a => { if (!curGame.Achievements[a.ID]) curGame.Achievements[a.ID] = { ...a, Unofficial: true }; });
  Promise.all(list.map(a => customImg.has(String(a.ID)) ? null : idb.get('uimg:' + a.ID).then(v => {
    if (v && v.blob) { setCustom(String(a.ID), v.blob); return true; }
  }).catch(() => null))).then(r => { if (r.some(Boolean)) refreshAll(); });
}

function applyUnoff() {                                     // chamada a cada atualização do progresso
  if (!curGame || !unoffOn()) return;
  const cached = unoffCache.get(String(curGame.ID));
  if (cached) mergeUnoff(cached); else loadUnofficial();
}

async function loadUnofficial() {
  if (!curGame) return;
  if (!unoffOn()) {                                         // desligado: tira as não oficiais do jogo atual
    Object.keys(curGame.Achievements || {}).forEach(k => { if (curGame.Achievements[k].Unofficial) delete curGame.Achievements[k]; });
    return refreshAll();
  }
  const id = String(curGame.ID);
  if (!unoffCache.has(id)) {
    if (!CFG.user || !CFG.key) return;
    try {
      const g = await ra('API_GetGameExtended', { i: id, f: 5 });
      unoffCache.set(id, g && g.Achievements ? Object.values(g.Achievements) : []);
    } catch (e) { setStatus('Não foi possível carregar as não oficiais: ' + e.message); return; }
  }
  if (curGame && String(curGame.ID) === id) { mergeUnoff(unoffCache.get(id)); refreshAll(); }
}

function manualMark(a) {                                    // o site não registra: marcamos à mão e disparamos os efeitos
  const gid = String(curGame.ID), id = String(a.ID), s = manStore(), arr = s[gid] || [];
  if (!arr.includes(id)) arr.push(id);
  s[gid] = arr; try { localStorage.setItem(MAN_KEY, JSON.stringify(s)); } catch (e) {}
  objDone(gid, id, a.Title); gridUnlock(id); refreshAll();
}
function clearManual() {
  if (!curGame) return;
  const s = manStore(); delete s[String(curGame.ID)];
  try { localStorage.setItem(MAN_KEY, JSON.stringify(s)); } catch (e) {}
  gridSig = null; refreshAll();
}

/* badge: imagem enviada > arquivo Assets/img/unofficial/ID.png > badge do RA */
function setBadge(img, a, lock) {
  const id = String(a.ID), custom = customImg.get(id), plain = media(`/Badge/${a.BadgeName}.png`);
  img.onerror = null;
  if (custom) { img.src = custom; return; }
  if (a.Unofficial) { img.onerror = () => { img.onerror = null; img.src = plain; }; img.src = `Assets/img/unofficial/${id}.png`; return; }
  if (lock) { img.onerror = () => { img.onerror = null; img.src = plain; }; img.src = media(`/Badge/${a.BadgeName}_lock.png`); return; }
  img.src = plain;
}
function setCustom(id, blob) { const old = customImg.get(id); if (old) URL.revokeObjectURL(old); customImg.set(id, URL.createObjectURL(blob)); }

const uImgInp = document.createElement('input');
uImgInp.type = 'file'; uImgInp.accept = 'image/*'; uImgInp.style.display = 'none'; document.body.appendChild(uImgInp);
let uImgTarget = null;
function pickBadge(a) { uImgTarget = a; uImgInp.click(); }
function removeBadge(a) {
  idb.del('uimg:' + a.ID).catch(() => {});
  const old = customImg.get(String(a.ID)); if (old) URL.revokeObjectURL(old);
  customImg.delete(String(a.ID)); gridSig = null; refreshAll();
}
uImgInp.addEventListener('change', async () => {            // recorta no centro e reduz para 96×96 (leve)
  const f = uImgInp.files && uImgInp.files[0], a = uImgTarget; uImgInp.value = '';
  if (!f || !a) return;
  try {
    const bmp = await createImageBitmap(f), s = Math.min(bmp.width, bmp.height), cv = document.createElement('canvas');
    cv.width = cv.height = 96;
    cv.getContext('2d').drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, 96, 96);
    const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
    await idb.set('uimg:' + a.ID, { name: f.name, blob }); setCustom(String(a.ID), blob);
    gridSig = null; refreshAll();
  } catch (e) { setStatus('Não foi possível usar essa imagem'); }
});

/* ---------- campos de usuário e API Key (modo edição) ---------- */
(() => {
  const u = $('in-user'), k = $('in-key'), msg = $('cred-msg');
  u.value = CFG.user; k.value = CFG.key;
  const note = (t, ok) => { msg.textContent = t; msg.style.color = ok ? '#7dffb2' : '#ff8a8a'; };
  async function save() {
    const user = u.value.trim(), key = k.value.trim();
    if (!user || !key) return note('Preencha usuário e API Key', false);
    note('Conectando…', true);
    const prev = { user: CFG.user, key: CFG.key };
    CFG.user = user; CFG.key = key;
    try {
      const p = await ra('API_GetUserProfile', { u: user });
      if (!p || !(p.User || p.ID)) throw new Error('usuário não encontrado');
      try { localStorage.setItem('ra-overlay-cred', JSON.stringify({ user, key })); } catch (e) {}
      displayName = p.User || user;
      note('✓ Conectado como ' + displayName, true);
      seen.clear(); firstPoll = true; lastSig = null; lastGame = { id: null, hc: 0 }; pendingMastery = null;
      setStatus(''); pollAchievements(); pollProgress();
    } catch (e) {
      CFG.user = prev.user; CFG.key = prev.key;
      note('✗ ' + (/401|403/.test(e.message) ? 'Usuário ou API Key inválidos' : e.message), false);
    }
  }
  $('cred-save').addEventListener('click', save);
  [u, k].forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') save(); }));
})();

/* ---------- aviso do Interagir: só chega mouse na página quando a janela Interagir está aberta ---------- */
const intro = $('intro'); let introTimer;
function hideIntro() { clearTimeout(introTimer); intro.classList.remove('on'); }
function showIntro() {
  if (editing) return;
  const bar = $('bar');                          // mesmo tamanho do menu de edição
  intro.style.width = bar.offsetWidth + 'px';
  intro.style.minHeight = bar.offsetHeight + 'px';
  intro.classList.add('on');
  clearTimeout(introTimer); introTimer = setTimeout(hideIntro, 8000);
}
addEventListener('pointermove', showIntro);
addEventListener('pointerdown', showIntro);
document.documentElement.addEventListener('mouseleave', hideIntro);

/* ---------- início ---------- */
if (CFG.demo) demo();
else {
  pollAchievements(); setInterval(pollAchievements, CFG.poll);
  pollProgress();     setInterval(pollProgress, 60000);
}
