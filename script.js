const STORAGE_KEY = 'universe_notepad_v3';
const LEGACY_KEYS = ['universe_notepad_v2', 'universe_notepad_goals_v1'];

const state = {
  goals: [],
  mode: 'default',
  sgrA: 1.0,
};

const $ = (id) => document.getElementById(id);
const skyEl = $('sky');
const goalsEl = $('goals');
const formEl = $('entry-form');
const yearEl = $('target-year');
const textEl = $('goal-text');
const popupEl = $('star-popup');

const STAR_COLORS = [
  '#ffffff', '#ffffff', '#ffffff', '#ffffff', '#ffffff', '#ffffff',
  '#dde6ff', '#c5d4ff',
  '#ffe6cc', '#ffd5a3',
  '#ffd5d5',
  '#d0fff0',
];

/* ---------- persistence ---------- */
function load() {
  try {
    let raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      for (const k of LEGACY_KEYS) {
        const r = localStorage.getItem(k);
        if (r) { raw = r; break; }
      }
    }
    if (raw) {
      const data = JSON.parse(raw);
      state.goals = (data.goals || []).map(g => ({ ...g, status: g.status || 'active' }));
      if (typeof data.sgrA === 'number') state.sgrA = data.sgrA;
    }
  } catch {}
  state.goals.forEach(g => {
    if (g.status === 'active') { delete g.posX; delete g.posY; }
  });
  state.goals.forEach(g => { if (g.status === 'active') ensureFloat(g); });
}

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    goals: state.goals,
    sgrA: state.sgrA,
  }));
}

/* ---------- helpers ---------- */
function rnd(min, max) { return min + Math.random() * (max - min); }

function getPoint(e) {
  if (e.touches && e.touches[0])              return { x: e.touches[0].clientX, y: e.touches[0].clientY };
  if (e.changedTouches && e.changedTouches[0]) return { x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY };
  return { x: e.clientX, y: e.clientY };
}

function pickPosition(others) {
  const COLS = 4, ROWS = 3;
  const X_MIN = 8, X_MAX = 92;
  const Y_MIN = 8, Y_MAX = 70;
  const cellW = (X_MAX - X_MIN) / COLS;
  const cellH = (Y_MAX - Y_MIN) / ROWS;

  const occupied = new Map();
  others.forEach(o => {
    const c = Math.min(COLS - 1, Math.max(0, Math.floor((o.posX - X_MIN) / cellW)));
    const r = Math.min(ROWS - 1, Math.max(0, Math.floor((o.posY - Y_MIN) / cellH)));
    occupied.set(c + ',' + r, (occupied.get(c + ',' + r) || 0) + 1);
  });

  let minCount = Infinity;
  const candidates = [];
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      const count = occupied.get(c + ',' + r) || 0;
      if (count < minCount) { minCount = count; candidates.length = 0; candidates.push({ c, r }); }
      else if (count === minCount) { candidates.push({ c, r }); }
    }
  }
  const cell = candidates[Math.floor(Math.random() * candidates.length)];
  const margin = 0.18;
  const px = X_MIN + cell.c * cellW + (margin + Math.random() * (1 - 2 * margin)) * cellW;
  const py = Y_MIN + cell.r * cellH + (margin + Math.random() * (1 - 2 * margin)) * cellH;
  return { px, py };
}

function ensureFloat(goal) {
  if (goal.posX === undefined || goal.posY === undefined) {
    const others = state.goals.filter(g => g !== goal && g.status === 'active' && g.posX !== undefined);
    const pos = pickPosition(others);
    goal.posX = pos.px;
    goal.posY = pos.py;
  }
  if (goal.dx0 === undefined) {
    goal.dx0 = rnd(-15, 15); goal.dy0 = rnd(-15, 15);
    goal.dx1 = rnd(-22, 22); goal.dy1 = rnd(-22, 22);
    goal.dx2 = rnd(-22, 22); goal.dy2 = rnd(-22, 22);
    goal.rot0 = rnd(-2, 2);
    goal.rot1 = rnd(-3, 3);
    goal.rot2 = rnd(-3, 3);
    goal.dur = rnd(40, 70);
  }
}

function pickStarSize() {
  const r = Math.random();
  return r < 0.55 ? 's1' : r < 0.85 ? 's2' : r < 0.96 ? 's3' : 's4';
}

/* ---------- atmosphere stars ---------- */
function addAtmosphereStar() {
  const star = document.createElement('div');
  star.className = 'star atmosphere ' + pickStarSize();
  const color = STAR_COLORS[Math.floor(Math.random() * STAR_COLORS.length)];
  star.style.color = color;
  star.style.background = color;
  star.style.left = rnd(0, 100).toFixed(2) + 'vw';
  star.style.top  = rnd(0, 100).toFixed(2) + 'vh';
  const dur = rnd(2, 6);
  star.style.animation = `twinkle ${dur.toFixed(2)}s ease-in-out infinite`;
  star.style.animationDelay = (-Math.random() * dur).toFixed(2) + 's';
  setupStarInteractions(star, null);
  skyEl.appendChild(star);
  return star;
}

function makeAtmosphere() {
  for (let i = 0; i < 138; i++) addAtmosphereStar();
}

/* ---------- goal stars ---------- */
function renderGoalStars() {
  skyEl.querySelectorAll('.star.goal-star').forEach(n => n.remove());
  state.goals.forEach(g => {
    if (g.status === 'active') return;
    skyEl.appendChild(createGoalStar(g, false));
  });
}

function createGoalStar(goal, fresh) {
  const star = document.createElement('div');
  star.className = 'star goal-star ' + (goal.status === 'deleted' ? 'red-star' : 'purple-star');
  star.classList.add(goal.size || pickStarSize());
  star.dataset.id = goal.id;
  star.style.left = goal.starX + 'vw';
  star.style.top  = goal.starY + 'vh';

  if (fresh) {
    star.classList.add('cooling');
    star.style.animation = 'burn-pulse 0.8s ease-in-out infinite';
    setTimeout(() => {
      star.classList.remove('cooling');
      const dur = rnd(2.5, 6);
      star.style.animation = `twinkle ${dur.toFixed(2)}s ease-in-out infinite`;
      star.style.animationDelay = (-Math.random() * dur).toFixed(2) + 's';
    }, 2000);
  } else {
    const dur = rnd(2.5, 6);
    star.style.animation = `twinkle ${dur.toFixed(2)}s ease-in-out infinite`;
    star.style.animationDelay = (-Math.random() * dur).toFixed(2) + 's';
  }
  setupStarInteractions(star, goal);
  return star;
}

/* ---------- shooting star streak ---------- */
function createShootingStar(startX, startY, vx, vy, opts = {}) {
  // 0 resistance: travel at constant velocity until it punches through a screen edge
  const W = window.innerWidth, H = window.innerHeight, PAD = 60;
  const tL = vx < 0 ? (-PAD - startX) / vx : Infinity;
  const tR = vx > 0 ? ((W + PAD) - startX) / vx : Infinity;
  const tT = vy < 0 ? (-PAD - startY) / vy : Infinity;
  const tB = vy > 0 ? ((H + PAD) - startY) / vy : Infinity;
  let travelTime = Math.min(tL, tR, tT, tB);
  if (!isFinite(travelTime) || travelTime <= 0) travelTime = 600;
  travelTime = Math.min(travelTime, 6000);
  const dx = vx * travelTime;
  const dy = vy * travelTime;
  const speed = Math.hypot(vx, vy);
  const angle = Math.atan2(vy, vx);
  const angleDeg = angle * 180 / Math.PI;

  const ss = document.createElement('div');
  ss.className = 'shooting-star';
  ss.style.left = startX + 'px';
  ss.style.top  = startY + 'px';
  ss.style.setProperty('--ss-dx',    dx + 'px');
  ss.style.setProperty('--ss-dy',    dy + 'px');
  ss.style.setProperty('--ss-angle', angleDeg + 'deg');
  ss.style.setProperty('--ss-time',  travelTime + 'ms');
  ss.style.setProperty('--ss-tail',  Math.min(220, 90 + speed * 60) + 'px');
  if (opts.color) ss.style.setProperty('--ss-color', opts.color);
  document.body.appendChild(ss);
  setTimeout(() => ss.remove(), travelTime + 100);
}

/* ---------- star drag-throw ---------- */
function setupStarInteractions(starEl, goal) {
  let drag = null;
  const onDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const pt = getPoint(e);
    drag = { sx: pt.x, sy: pt.y, lx: pt.x, ly: pt.y, lt: Date.now(), vx: 0, vy: 0, moved: false };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup',   onUp);
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend',  onUp);
    document.addEventListener('touchcancel', onUp);
  };
  const onMove = (e) => {
    if (!drag) return;
    const pt = getPoint(e);
    if (!drag.moved && (Math.abs(pt.x - drag.sx) > 4 || Math.abs(pt.y - drag.sy) > 4)) drag.moved = true;
    const now = Date.now();
    const dt = Math.max(1, now - drag.lt);
    drag.vx = (pt.x - drag.lx) / dt;
    drag.vy = (pt.y - drag.ly) / dt;
    drag.lx = pt.x; drag.ly = pt.y; drag.lt = now;
  };
  const onUp = () => {
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup',   onUp);
    document.removeEventListener('touchmove', onMove);
    document.removeEventListener('touchend',  onUp);
    document.removeEventListener('touchcancel', onUp);
    if (!drag) return;
    const moved = drag.moved;
    const speed = Math.hypot(drag.vx, drag.vy);
    const vx = drag.vx, vy = drag.vy;
    drag = null;

    if (moved && speed > 0.08) {
      const rect = starEl.getBoundingClientRect();
      const sx = rect.left + rect.width / 2;
      const sy = rect.top  + rect.height / 2;
      let color = '#ffffff';
      if (goal && goal.status === 'deleted')   color = '#ff5c5c';
      if (goal && goal.status === 'completed') color = '#d080ff';

      createShootingStar(sx, sy, vx, vy, { color });
      const isAtmosphere = starEl.classList.contains('atmosphere');
      starEl.remove();
      if (isAtmosphere) {
        addAtmosphereStar();
      } else if (goal) {
        setTimeout(() => {
          goal.starX = rnd(4, 96).toFixed(2);
          goal.starY = rnd(4, 92).toFixed(2);
          save();
          skyEl.appendChild(createGoalStar(goal, false));
        }, 1500);
      }
    } else if (!moved) {
      if (state.mode === 'red' && goal) showPopup(goal);
    }
  };
  starEl.addEventListener('mousedown',  onDown);
  starEl.addEventListener('touchstart', onDown, { passive: false });
}

/* ---------- goal text → star ---------- */
function diminishToStar(id, type) {
  const goal = state.goals.find(g => g.id === id);
  if (!goal || goal.status !== 'active') return;
  const goalEl = document.querySelector(`.goal[data-id="${id}"]`);
  if (!goalEl) return;

  const rect = goalEl.getBoundingClientRect();
  const startX = rect.left + rect.width / 2;
  const startY = rect.top  + rect.height / 2;

  const tXpct = rnd(4, 96);
  const tYpct = rnd(4, 92);
  const tX = (tXpct / 100) * window.innerWidth;
  const tY = (tYpct / 100) * window.innerHeight;

  const ghost = document.createElement('div');
  ghost.className = 'ghost ghost-' + type;
  ghost.textContent = goal.text;
  ghost.style.left = startX + 'px';
  ghost.style.top  = startY + 'px';
  ghost.style.setProperty('--dx', (tX - startX) + 'px');
  ghost.style.setProperty('--dy', (tY - startY) + 'px');
  document.body.appendChild(ghost);

  goal.status = type;
  goal.starX = tXpct.toFixed(2);
  goal.starY = tYpct.toFixed(2);
  goal.size = pickStarSize();
  if (type === 'deleted') goal.deletedAt = Date.now();
  else                    goal.completedAt = Date.now();
  ['posX','posY','dx0','dy0','dx1','dy1','dx2','dy2','rot0','rot1','rot2','dur'].forEach(k => delete goal[k]);
  save();
  goalEl.remove();

  setTimeout(() => {
    ghost.remove();
    skyEl.appendChild(createGoalStar(goal, true));
  }, 1300);
}

/* ---------- goal interactions ---------- */
function setupGoalInteractions(goalEl, id) {
  let pressTimer = null;
  let drag = null;

  const cancelPress = () => {
    if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
    goalEl.classList.remove('holding');
  };

  const onDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    const pt = getPoint(e);
    drag = { sx: pt.x, sy: pt.y, lx: pt.x, ly: pt.y, lt: Date.now(), vx: 0, vy: 0, moved: false };
    goalEl.classList.add('holding');
    pressTimer = setTimeout(() => {
      pressTimer = null;
      goalEl.classList.remove('holding');
      diminishToStar(id, 'deleted');
    }, 5000);
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup',   onUp);
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend',  onUp);
    document.addEventListener('touchcancel', onUp);
  };

  const onMove = (e) => {
    if (!drag) return;
    const pt = getPoint(e);
    if (!drag.moved && (Math.abs(pt.x - drag.sx) > 6 || Math.abs(pt.y - drag.sy) > 6)) {
      drag.moved = true;
      cancelPress();
      goalEl.classList.add('dragging');
    }
    if (drag.moved) {
      e.preventDefault && e.preventDefault();
      const now = Date.now();
      const dt = Math.max(1, now - drag.lt);
      drag.vx = (pt.x - drag.lx) / dt;
      drag.vy = (pt.y - drag.ly) / dt;
      drag.lx = pt.x; drag.ly = pt.y; drag.lt = now;
      const offX = pt.x - drag.sx;
      const offY = pt.y - drag.sy;
      goalEl.style.transform = `translate(-50%, -50%) translate(${offX}px, ${offY}px)`;
    }
  };

  const onUp = () => {
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup',   onUp);
    document.removeEventListener('touchmove', onMove);
    document.removeEventListener('touchend',  onUp);
    document.removeEventListener('touchcancel', onUp);
    cancelPress();

    if (drag && drag.moved) {
      const vx = drag.vx, vy = drag.vy;
      const offX = drag.lx - drag.sx;
      const offY = drag.ly - drag.sy;
      const speed = Math.hypot(vx, vy);
      const throwTime = 850;
      const factor = Math.min(speed * 220, 700);
      const ang = Math.atan2(vy, vx);
      const finalX = offX + Math.cos(ang) * factor;
      const finalY = offY + Math.sin(ang) * factor;

      goalEl.style.transition = `transform ${throwTime}ms cubic-bezier(0.18, 0.85, 0.28, 1)`;
      goalEl.style.transform  = `translate(-50%, -50%) translate(${finalX}px, ${finalY}px)`;

      setTimeout(() => {
        goalEl.style.transition = '';
        const goalsRect = goalsEl.getBoundingClientRect();
        const elRect = goalEl.getBoundingClientRect();
        const cx = elRect.left + elRect.width / 2;
        const cy = elRect.top  + elRect.height / 2;
        const newPxPct = ((cx - goalsRect.left) / goalsRect.width)  * 100;
        const newPyPct = ((cy - goalsRect.top)  / goalsRect.height) * 100;
        const goal = state.goals.find(g => g.id === id);
        if (goal) {
          goal.posX = Math.max(4, Math.min(96, newPxPct));
          goal.posY = Math.max(4, Math.min(92, newPyPct));
          save();
        }
        goalEl.style.transform = '';
        if (goal) {
          goalEl.style.left = goal.posX + '%';
          goalEl.style.top  = goal.posY + '%';
        }
        goalEl.classList.remove('dragging');
        goalEl.style.animation = 'none';
        void goalEl.offsetWidth;
        goalEl.style.animation = '';
      }, throwTime);
    }
    drag = null;
  };

  goalEl.addEventListener('mousedown',  onDown);
  goalEl.addEventListener('touchstart', onDown, { passive: false });
  goalEl.addEventListener('dblclick', (e) => {
    e.preventDefault();
    cancelPress();
    diminishToStar(id, 'completed');
  });
}

/* ---------- active-goals rendering ---------- */
function renderActiveGoals() {
  goalsEl.innerHTML = '';
  state.goals.forEach(g => {
    if (g.status !== 'active') return;
    ensureFloat(g);
    const div = document.createElement('div');
    div.className = 'goal';
    div.dataset.id = g.id;
    div.style.left = g.posX + '%';
    div.style.top  = g.posY + '%';
    div.style.setProperty('--dx0',  g.dx0 + 'px');
    div.style.setProperty('--dy0',  g.dy0 + 'px');
    div.style.setProperty('--dx1',  g.dx1 + 'px');
    div.style.setProperty('--dy1',  g.dy1 + 'px');
    div.style.setProperty('--dx2',  g.dx2 + 'px');
    div.style.setProperty('--dy2',  g.dy2 + 'px');
    div.style.setProperty('--rot0', g.rot0 + 'deg');
    div.style.setProperty('--rot1', g.rot1 + 'deg');
    div.style.setProperty('--rot2', g.rot2 + 'deg');
    div.style.setProperty('--dur',  g.dur + 's');
    div.style.animationDelay = (-rnd(0, g.dur)) + 's, 0s';

    const dot = document.createElement('div');
    dot.className = 'goal-dot';
    const td = rnd(2.5, 5.5);
    dot.style.setProperty('--td', td.toFixed(2) + 's');
    dot.style.setProperty('--td-delay', (-rnd(0, td)).toFixed(2) + 's');

    const content = document.createElement('div');
    content.className = 'goal-content';

    const meta = document.createElement('div');
    meta.className = 'meta';
    const dt = new Date(g.created).toLocaleDateString();
    meta.textContent = g.target ? `> ${g.target}  //  ${dt}` : `> ${dt}`;

    const text = document.createElement('div');
    text.className = 'text';
    text.textContent = g.text;

    const progress = document.createElement('div');
    progress.className = 'hold-progress';

    content.appendChild(meta);
    content.appendChild(text);
    div.appendChild(dot);
    div.appendChild(content);
    div.appendChild(progress);
    goalsEl.appendChild(div);

    setupGoalInteractions(div, g.id);
  });
}

/* ---------- form ---------- */
formEl.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = textEl.value.trim();
  if (!text) return;
  const goal = {
    id: Date.now() + '-' + Math.random().toString(36).slice(2, 8),
    text,
    target: yearEl.value.trim(),
    created: Date.now(),
    status: 'active',
  };
  ensureFloat(goal);
  state.goals.unshift(goal);
  save();
  textEl.value = '';
  yearEl.value = '';
  renderActiveGoals();
});

/* ---------- modes ---------- */
function setMode(mode) {
  state.mode = mode;
  document.body.className = 'mode-' + mode;
  document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
  });
  closePopup();
}
document.querySelectorAll('.mode-btn').forEach(btn => {
  btn.addEventListener('click', () => setMode(btn.dataset.mode));
});

/* ---------- popup ---------- */
function showPopup(goal) {
  popupEl.classList.remove('popup-red', 'popup-purple');
  if (goal.status === 'deleted')   popupEl.classList.add('popup-red');
  if (goal.status === 'completed') popupEl.classList.add('popup-purple');

  const created = new Date(goal.created).toLocaleDateString();
  let header = '';
  if (goal.status === 'deleted') {
    const d = goal.deletedAt ? new Date(goal.deletedAt).toLocaleDateString() : '';
    header = `> FELL${d ? ' · ' + d : ''}  //  was logged ${created}`;
  } else if (goal.status === 'completed') {
    const d = goal.completedAt ? new Date(goal.completedAt).toLocaleDateString() : '';
    header = `> ACHIEVED${d ? ' · ' + d : ''}  //  was logged ${created}`;
  }
  if (goal.target) header += `  //  target: ${goal.target}`;
  $('popup-meta').textContent = header;
  $('popup-text').textContent = goal.text;
  popupEl.classList.remove('hidden');
}
function closePopup() { popupEl.classList.add('hidden'); }

$('popup-close').addEventListener('click', closePopup);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePopup(); });
popupEl.addEventListener('click', (e) => { if (e.target === popupEl) closePopup(); });

/* ---------- clear all ---------- */
$('clear-btn').addEventListener('click', () => {
  if (!confirm('Clear EVERYTHING — all active goals AND all stars in the sky. Continue?')) return;
  state.goals = [];
  save();
  skyEl.querySelectorAll('.star.goal-star').forEach(s => s.remove());
  renderActiveGoals();
});

/* =========================================================
   MILKY WAY — near-vertical band with nebula clouds + dust + glowing core
   ========================================================= */
function setupMilkyWay() {
  const canvas = $('milky-way');
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  let stars = [];
  let centerBrightness = state.sgrA || 1.0;
  let cx, cy, bandAngle, bandLength;

  // nebula clouds — generated with breathing animation properties
  const NEBULA_PALETTE = [
    [210, 110, 170], [195,  85, 200], [225, 130, 160], [165,  70, 185],
    [120,  60, 195], [200,  95, 160], [110,  95, 210], [225, 155, 200],
    [ 95, 115, 210], [240, 180, 220], [155,  90, 210], [205, 130, 200],
  ];
  const nebulae = [];

  function buildNebulae() {
    nebulae.length = 0;
    // big central clouds (the photo-bright bulge)
    const central = [
      { u: -0.01, v:  0.02, palette: 0, size: 320, alpha: 0.20 },
      { u:  0.04, v: -0.04, palette: 1, size: 280, alpha: 0.17 },
      { u: -0.07, v: -0.07, palette: 2, size: 240, alpha: 0.15 },
      { u:  0.10, v:  0.06, palette: 3, size: 220, alpha: 0.13 },
      { u: -0.04, v:  0.10, palette: 4, size: 200, alpha: 0.12 },
      { u:  0.02, v: -0.12, palette: 5, size: 190, alpha: 0.11 },
    ];
    for (const c of central) {
      nebulae.push({
        u: c.u, v: c.v,
        color: NEBULA_PALETTE[c.palette],
        size: c.size, alpha: c.alpha,
        breathSpeed: 0.04 + Math.random() * 0.07,
        breathPhase: Math.random() * Math.PI * 2,
      });
    }
    // mid-distance clouds along the band
    for (let i = 0; i < 10; i++) {
      const sign = Math.random() < 0.5 ? -1 : 1;
      nebulae.push({
        u: sign * (0.13 + Math.random() * 0.20),
        v: (Math.random() - 0.5) * 0.18,
        color: NEBULA_PALETTE[Math.floor(Math.random() * NEBULA_PALETTE.length)],
        size: 90 + Math.random() * 130,
        alpha: 0.06 + Math.random() * 0.08,
        breathSpeed: 0.03 + Math.random() * 0.07,
        breathPhase: Math.random() * Math.PI * 2,
      });
    }
    // far outer wisps
    for (let i = 0; i < 8; i++) {
      const sign = Math.random() < 0.5 ? -1 : 1;
      nebulae.push({
        u: sign * (0.30 + Math.random() * 0.18),
        v: (Math.random() - 0.5) * 0.30,
        color: NEBULA_PALETTE[Math.floor(Math.random() * NEBULA_PALETTE.length)],
        size: 70 + Math.random() * 90,
        alpha: 0.04 + Math.random() * 0.06,
        breathSpeed: 0.02 + Math.random() * 0.05,
        breathPhase: Math.random() * Math.PI * 2,
      });
    }
  }
  buildNebulae();

  function resize() {
    const w = canvas.offsetWidth, h = canvas.offsetHeight;
    canvas.width  = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // near-vertical band with subtle tilt — matches Milky Way photos
    bandAngle  = -Math.PI * 0.42;
    cx = w * 0.5;
    cy = h * 0.55;
    bandLength = Math.max(w, h) * 1.7;
    initStars();
  }

  function bandToScreen(u, v) {
    const ux = u * bandLength;
    const vy = v * 150;            // wider perpendicular spread → less ray-like band
    return {
      x: cx + ux * Math.cos(bandAngle) - vy * Math.sin(bandAngle),
      y: cy + ux * Math.sin(bandAngle) + vy * Math.cos(bandAngle),
    };
  }

  // distant galaxies — small fuzzy elongated patches scattered around the sky
  const distantGalaxies = [
    { xPct: 0.13, yPct: 0.32, size: 55, ratio: 0.42, rot:  0.4, color: [185, 200, 235] },
    { xPct: 0.87, yPct: 0.22, size: 70, ratio: 0.55, rot: -0.6, color: [205, 200, 220] },
    { xPct: 0.15, yPct: 0.82, size: 45, ratio: 0.48, rot:  1.2, color: [220, 205, 215] },
    { xPct: 0.92, yPct: 0.78, size: 36, ratio: 0.40, rot:  0.7, color: [195, 215, 240] },
  ];

  // isolated emission nebulae — color patches outside the main band
  const isolatedNebulae = [
    { xPct: 0.18, yPct: 0.62, color: [200,  85, 145], size:  90, alpha: 0.07 },
    { xPct: 0.84, yPct: 0.40, color: [ 80, 130, 205], size: 110, alpha: 0.06 },
    { xPct: 0.06, yPct: 0.18, color: [180,  90, 180], size:  75, alpha: 0.05 },
  ];

  function initStars() {
    stars = [];
    const w = canvas.offsetWidth, h = canvas.offsetHeight;
    const COUNT = Math.min(32000, Math.floor((w * h) / 55));

    for (let i = 0; i < COUNT; i++) {
      const u = (Math.random() - 0.5);                                              // -0.5..0.5
      const v = (Math.random() + Math.random() + Math.random() + Math.random() - 2) / 1.6;

      const { x, y } = bandToScreen(u, v);
      if (x < -40 || x > w + 40 || y < -40 || y > h + 40) continue;

      const dCenter = Math.hypot(x - cx, y - cy);
      const centerProximity = Math.exp(-dCenter / 240);

      // dust-lane darkening: a few patches along the band, narrow in v
      const dust =
        Math.exp(-Math.pow(u + 0.02, 2) * 80) * 0.55 +
        Math.exp(-Math.pow(u - 0.18, 2) * 110) * 0.40 +
        Math.exp(-Math.pow(u + 0.25, 2) * 130) * 0.35;
      const dustEffect = dust * Math.exp(-(v * v) * 1.5);

      // brightness tier — more visible stars, more bright resolved ones
      const roll = Math.random();
      let baseAlpha, size;
      if (roll < 0.005) {                        // bright resolved stars
        baseAlpha = 0.75 + Math.random() * 0.25;
        size = 1.5 + Math.random() * 1.1;
      } else if (roll < 0.13) {                  // scattered visible stars (was 5% → 13%)
        baseAlpha = 0.40 + Math.random() * 0.32;
        size = 0.8 + Math.random() * 0.7;
      } else {                                   // tiny haze/dust stars
        baseAlpha = 0.06 + Math.random() * 0.20;
        size = 0.3 + Math.random() * 0.5;
      }

      // tint: warm at the core, increasingly blue toward the arms
      const tintRoll = Math.random();
      let rgb;
      if (centerProximity > 0.45 && tintRoll < 0.55)       rgb = [255, 215, 175];   // warm core
      else if (centerProximity > 0.25 && tintRoll < 0.30)  rgb = [255, 185, 200];   // pinkish near core
      else if (tintRoll < 0.40)                             rgb = [180, 210, 255];  // saturated blue (the OB stars)
      else if (tintRoll < 0.55)                             rgb = [210, 225, 255];  // pale blue
      else if (tintRoll < 0.68)                             rgb = [240, 245, 255];  // bluish white
      else if (tintRoll < 0.78)                             rgb = [255, 240, 230];  // warm white
      else if (tintRoll < 0.88)                             rgb = [220, 200, 255];  // soft violet
      else                                                   rgb = [255, 230, 200]; // pale gold

      stars.push({
        x, y, size,
        baseAlpha: baseAlpha * (1 - dustEffect),
        centerProximity,
        twinklePhase: Math.random() * Math.PI * 2,
        twinkleSpeed: 0.3 + Math.random() * 0.7,
        rgb,
      });
    }

    // ----- FIELD STARS — uniform across the entire canvas, fills the empty sky -----
    const FIELD_COUNT = Math.floor((w * h) / 480);
    for (let i = 0; i < FIELD_COUNT; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;

      const roll = Math.random();
      let baseAlpha, size;
      if (roll < 0.008) {                          // bright resolved
        baseAlpha = 0.70 + Math.random() * 0.30;
        size = 1.4 + Math.random() * 1.0;
      } else if (roll < 0.20) {                    // visible scattered (20%)
        baseAlpha = 0.30 + Math.random() * 0.30;
        size = 0.7 + Math.random() * 0.6;
      } else {                                     // faint background
        baseAlpha = 0.10 + Math.random() * 0.18;
        size = 0.4 + Math.random() * 0.4;
      }

      const tintRoll = Math.random();
      let rgb;
      if (tintRoll < 0.40)      rgb = [195, 215, 255];   // blue (dominant in the field)
      else if (tintRoll < 0.58)  rgb = [225, 235, 255];   // pale blue
      else if (tintRoll < 0.74)  rgb = [255, 245, 230];   // warm white
      else if (tintRoll < 0.86)  rgb = [255, 235, 210];   // pale yellow
      else                        rgb = [240, 245, 255];  // neutral

      stars.push({
        x, y, size,
        baseAlpha,
        centerProximity: 0,                          // field stars don't bloom with Sgr A* slider
        twinklePhase: Math.random() * Math.PI * 2,
        twinkleSpeed: 0.3 + Math.random() * 0.7,
        rgb,
      });
    }
  }

  resize();
  window.addEventListener('resize', resize);

  let t = 0;
  function frame() {
    t += 0.012;
    const w = canvas.offsetWidth, h = canvas.offsetHeight;
    ctx.clearRect(0, 0, w, h);

    const cb = Math.max(1, centerBrightness);
    // ease-out curve: front-loaded so 5 already feels majestic, 11 caps without nuking
    const t01 = (cb - 1) / 10;             // 0..1 linear
    const curve = 1 - Math.exp(-2.4 * t01); // 0 at 1, ~0.62 at 5, ~0.91 at 11
    const cbN   = curve;                   // re-mapped for haze/nebula
    const boost = curve * 1.5;             // re-mapped for star/nebula center boost

    // ALL galaxy elements drawn additively → overlapping zones glow brighter
    ctx.globalCompositeOperation = 'lighter';

    // 1) MULTI-LAYER BAND HAZE — diffuse, ethereal blend of the galaxy into the sky
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(bandAngle);
    const halfLen = bandLength / 2;

    const hazeLayers = [
      { width: 720, color: [ 70,  45, 110], alpha: 0.025 + 0.022 * cbN },
      { width: 480, color: [115,  85, 165], alpha: 0.035 + 0.025 * cbN },
      { width: 320, color: [165, 130, 200], alpha: 0.045 + 0.025 * cbN },
      { width: 200, color: [205, 165, 215], alpha: 0.050 + 0.025 * cbN },
      { width: 110, color: [230, 195, 215], alpha: 0.055 + 0.025 * cbN },
    ];
    for (const L of hazeLayers) {
      const grad = ctx.createLinearGradient(0, -L.width, 0, L.width);
      const [r, g, b] = L.color;
      grad.addColorStop(0,   `rgba(${r},${g},${b},0)`);
      grad.addColorStop(0.5, `rgba(${r},${g},${b},${L.alpha})`);
      grad.addColorStop(1,   `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(-halfLen, -L.width, halfLen * 2, L.width * 2);
    }
    ctx.restore();

    // 2) NEBULA CLOUDS with slow breathing
    for (const n of nebulae) {
      const { x, y } = bandToScreen(n.u, n.v);
      const dCenter = Math.hypot(x - cx, y - cy);
      const centerProx = Math.exp(-dCenter / 380);
      const breath = 0.7 + 0.3 * Math.sin(t * n.breathSpeed + n.breathPhase);
      const a = Math.min(1, n.alpha * breath * (1 + 0.6 * cbN + 0.6 * centerProx * boost));
      const [r, g, b] = n.color;
      const grad = ctx.createRadialGradient(x, y, 0, x, y, n.size);
      grad.addColorStop(0,    `rgba(${r},${g},${b},${a})`);
      grad.addColorStop(0.35, `rgba(${r},${g},${b},${a * 0.55})`);
      grad.addColorStop(0.7,  `rgba(${r},${g},${b},${a * 0.18})`);
      grad.addColorStop(1,    `rgba(0,0,0,0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, n.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2b) ISOLATED EMISSION NEBULAE — color patches outside the main band
    for (const n of isolatedNebulae) {
      const nx = n.xPct * w, ny = n.yPct * h;
      const breath = 0.85 + 0.15 * Math.sin(t * 0.04 + n.xPct * 7);
      const a = n.alpha * breath;
      const [r, g, b] = n.color;
      const grad = ctx.createRadialGradient(nx, ny, 0, nx, ny, n.size);
      grad.addColorStop(0,   `rgba(${r},${g},${b},${a})`);
      grad.addColorStop(0.5, `rgba(${r},${g},${b},${a * 0.4})`);
      grad.addColorStop(1,   `rgba(0,0,0,0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(nx, ny, n.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2c) DISTANT GALAXIES — small fuzzy elongated patches with a tiny bright core
    for (const g of distantGalaxies) {
      const gx = g.xPct * w, gy = g.yPct * h;
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(g.rot);
      ctx.scale(1, g.ratio);
      const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, g.size);
      const [r, gr, b] = g.color;
      grad.addColorStop(0,   `rgba(${r},${gr},${b},0.22)`);
      grad.addColorStop(0.4, `rgba(${r},${gr},${b},0.10)`);
      grad.addColorStop(0.8, `rgba(${r},${gr},${b},0.025)`);
      grad.addColorStop(1,   `rgba(0,0,0,0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, g.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // bright core (drawn unscaled so it stays a small point)
      const coreGrad = ctx.createRadialGradient(gx, gy, 0, gx, gy, 5);
      coreGrad.addColorStop(0, `rgba(255,255,255,0.55)`);
      coreGrad.addColorStop(1, `rgba(255,255,255,0)`);
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(gx, gy, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3) GALACTIC BULGE — a single soft glow STRETCHED along the band, not a circular ball
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(bandAngle);
    ctx.scale(0.55, 1.85);                                     // squash perpendicular, stretch along band
    const bulgeR = 460 + cbN * 100;
    const ba0 = 0.10 + 0.16 * curve;                           // capped peak ~0.25 (was up to ~2.4 cumulative)
    const bulgeGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, bulgeR);
    bulgeGrad.addColorStop(0.00, `rgba(255, 220, 185, ${Math.min(1, ba0)})`);
    bulgeGrad.addColorStop(0.15, `rgba(250, 200, 175, ${Math.min(1, ba0 * 0.72)})`);
    bulgeGrad.addColorStop(0.30, `rgba(238, 175, 175, ${Math.min(1, ba0 * 0.50)})`);
    bulgeGrad.addColorStop(0.45, `rgba(218, 155, 178, ${Math.min(1, ba0 * 0.32)})`);
    bulgeGrad.addColorStop(0.60, `rgba(190, 140, 180, ${Math.min(1, ba0 * 0.19)})`);
    bulgeGrad.addColorStop(0.75, `rgba(155, 125, 180, ${Math.min(1, ba0 * 0.10)})`);
    bulgeGrad.addColorStop(0.88, `rgba(125, 110, 170, ${Math.min(1, ba0 * 0.04)})`);
    bulgeGrad.addColorStop(1.00, `rgba(0, 0, 0, 0)`);
    ctx.fillStyle = bulgeGrad;
    ctx.beginPath();
    ctx.arc(0, 0, bulgeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // very subtle Sgr A* core — small, dim, dissipates fully
    const pointR = 50 + cbN * 30;
    const pa0 = 0.13 + 0.10 * curve;                            // capped peak ~0.22 (was 0.50)
    const pointGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, pointR);
    pointGrad.addColorStop(0.00, `rgba(255, 240, 220, ${Math.min(1, pa0)})`);
    pointGrad.addColorStop(0.20, `rgba(255, 232, 210, ${Math.min(1, pa0 * 0.65)})`);
    pointGrad.addColorStop(0.45, `rgba(250, 218, 200, ${Math.min(1, pa0 * 0.32)})`);
    pointGrad.addColorStop(0.70, `rgba(240, 205, 195, ${Math.min(1, pa0 * 0.12)})`);
    pointGrad.addColorStop(1.00, `rgba(255, 230, 200, 0)`);
    ctx.fillStyle = pointGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, pointR, 0, Math.PI * 2);
    ctx.fill();

    // 4) STARS — with bloom halos on the brighter ones
    for (const s of stars) {
      const twinkle = 0.7 + 0.3 * Math.sin(t * s.twinkleSpeed + s.twinklePhase);
      // gentle center-boost — dense regions get richer, not whiter
      const centerBoost = 1 + s.centerProximity * boost * 1.4;
      const alpha = Math.min(1, s.baseAlpha * twinkle * Math.max(0.25, centerBoost));
      const sizeBoost = 1 + s.centerProximity * boost * 0.45;
      const finalSize = s.size * sizeBoost;
      const [r, g, b] = s.rgb;

      // bloom halo for visible stars
      if (s.size > 0.85 || s.centerProximity > 0.35) {
        const haloR = finalSize * 5.5;
        const haloGrad = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, haloR);
        haloGrad.addColorStop(0,   `rgba(${r},${g},${b},${alpha * 0.30})`);
        haloGrad.addColorStop(0.4, `rgba(${r},${g},${b},${alpha * 0.10})`);
        haloGrad.addColorStop(1,   `rgba(${r},${g},${b},0)`);
        ctx.fillStyle = haloGrad;
        ctx.beginPath();
        ctx.arc(s.x, s.y, haloR, 0, Math.PI * 2);
        ctx.fill();
      }

      // crisp core
      ctx.fillStyle = `rgba(${r},${g},${b},${alpha})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, finalSize, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalCompositeOperation = 'source-over';
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return {
    setCenterBrightness: (val) => { centerBrightness = val; },
  };
}

/* ---------- sidebar slider ---------- */
function setupSidebar(milkyWay) {
  const slider = $('sgr-a-brightness');
  const valueEl = $('sgr-a-value');
  if (!slider || !milkyWay) return;
  // clamp persisted state into new 1..11 range
  const initial = Math.min(11, Math.max(1, Math.round(state.sgrA || 1)));
  slider.value = initial;
  const update = () => {
    const v = parseInt(slider.value, 10);
    state.sgrA = v;
    milkyWay.setCenterBrightness(v);
    valueEl.textContent = v + ' / 11';
    save();
  };
  slider.addEventListener('input', update);
  update();
}

/* ---------- init ---------- */
load();
makeAtmosphere();
renderGoalStars();
renderActiveGoals();
setMode('default');
const milkyWay = setupMilkyWay();
setupSidebar(milkyWay);
