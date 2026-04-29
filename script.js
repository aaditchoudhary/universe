const STORAGE_KEY = 'universe_notepad_v3';
const LEGACY_KEYS = ['universe_notepad_v2', 'universe_notepad_goals_v1'];

const state = {
  goals: [],
  mode: 'default',
};

const $ = (id) => document.getElementById(id);
const skyEl = $('sky');
const goalsEl = $('goals');
const formEl = $('entry-form');
const yearEl = $('target-year');
const textEl = $('goal-text');
const popupEl = $('star-popup');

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
    }
  } catch {}
  // ensure every active goal has float params
  state.goals.forEach(g => { if (g.status === 'active') ensureFloat(g); });
}

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ goals: state.goals }));
}

/* ---------- helpers ---------- */
function rnd(min, max) { return min + Math.random() * (max - min); }

function ensureFloat(goal) {
  if (goal.posX === undefined) {
    goal.posX = rnd(18, 82);                 // % of viewport width
    goal.posY = rnd(12, 60);                 // % above the form
    goal.dx0 = rnd(-25, 25); goal.dy0 = rnd(-25, 25);
    goal.dx1 = rnd(-40, 40); goal.dy1 = rnd(-40, 40);
    goal.dx2 = rnd(-40, 40); goal.dy2 = rnd(-40, 40);
    goal.rot0 = rnd(-3, 3);
    goal.rot1 = rnd(-5, 5);
    goal.rot2 = rnd(-5, 5);
    goal.dur = rnd(35, 65);                  // seconds per orbit
  }
}

function pickStarSize() {
  const r = Math.random();
  return r < 0.55 ? 's1' : r < 0.85 ? 's2' : r < 0.96 ? 's3' : 's4';
}

/* ---------- atmosphere stars ---------- */
function makeAtmosphere() {
  const frag = document.createDocumentFragment();
  const count = 180;
  for (let i = 0; i < count; i++) {
    const star = document.createElement('div');
    star.className = 'star atmosphere ' + pickStarSize();
    star.style.left = rnd(0, 100).toFixed(2) + 'vw';
    star.style.top  = rnd(0, 100).toFixed(2) + 'vh';
    const dur = rnd(2, 6);
    star.style.animation = `twinkle ${dur.toFixed(2)}s ease-in-out infinite`;
    star.style.animationDelay = (-Math.random() * dur).toFixed(2) + 's';
    frag.appendChild(star);
  }
  skyEl.appendChild(frag);
}

/* ---------- goal stars (released = deleted/completed) ---------- */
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
    // burn 2s, then transition to white via CSS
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

  star.addEventListener('click', () => {
    if (state.mode === 'red') showPopup(goal);
  });
  return star;
}

/* ---------- diminish-to-star (the flying ghost) ---------- */
function diminishToStar(id, type /* 'deleted' | 'completed' */) {
  const goal = state.goals.find(g => g.id === id);
  if (!goal || goal.status !== 'active') return;

  const goalEl = document.querySelector(`.goal[data-id="${id}"]`);
  if (!goalEl) return;

  // capture current visual position (includes float drift)
  const rect = goalEl.getBoundingClientRect();
  const startX = rect.left + rect.width / 2;
  const startY = rect.top + rect.height / 2;

  // pick target star location anywhere in the sky
  const tXpct = rnd(4, 96);
  const tYpct = rnd(4, 92);
  const tX = (tXpct / 100) * window.innerWidth;
  const tY = (tYpct / 100) * window.innerHeight;

  // ghost: free-floating clone that animates from goal to target
  const ghost = document.createElement('div');
  ghost.className = 'ghost ghost-' + type;
  ghost.textContent = goal.text;
  ghost.style.left = startX + 'px';
  ghost.style.top  = startY + 'px';
  ghost.style.setProperty('--dx', (tX - startX) + 'px');
  ghost.style.setProperty('--dy', (tY - startY) + 'px');
  document.body.appendChild(ghost);

  // mutate goal state
  goal.status = type;
  goal.starX = tXpct.toFixed(2);
  goal.starY = tYpct.toFixed(2);
  goal.size = pickStarSize();
  if (type === 'deleted') goal.deletedAt = Date.now();
  else                    goal.completedAt = Date.now();
  // strip float params
  delete goal.posX; delete goal.posY;
  delete goal.dx0; delete goal.dy0;
  delete goal.dx1; delete goal.dy1;
  delete goal.dx2; delete goal.dy2;
  delete goal.rot0; delete goal.rot1; delete goal.rot2;
  delete goal.dur;
  save();

  // remove the floating goal element immediately
  goalEl.remove();

  // when flight ends, swap ghost for actual star
  setTimeout(() => {
    ghost.remove();
    skyEl.appendChild(createGoalStar(goal, true));
  }, 1300);
}

/* ---------- press / dblclick ---------- */
function setupGoalInteractions(goalEl, id) {
  let pressTimer = null;
  let lastTap = 0;

  const startPress = () => {
    goalEl.classList.add('holding');
    pressTimer = setTimeout(() => {
      pressTimer = null;
      goalEl.classList.remove('holding');
      diminishToStar(id, 'deleted');
    }, 5000);
  };
  const endPress = () => {
    if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
    goalEl.classList.remove('holding');
  };

  goalEl.addEventListener('mousedown', startPress);
  goalEl.addEventListener('mouseup', endPress);
  goalEl.addEventListener('mouseleave', endPress);
  goalEl.addEventListener('dblclick', (e) => {
    e.preventDefault();
    endPress();
    diminishToStar(id, 'completed');
  });

  goalEl.addEventListener('touchstart', () => startPress(), { passive: true });
  goalEl.addEventListener('touchend', () => {
    endPress();
    const now = Date.now();
    if (now - lastTap < 350) { diminishToStar(id, 'completed'); lastTap = 0; }
    else lastTap = now;
  });
  goalEl.addEventListener('touchcancel', endPress);
}

/* ---------- active-goals rendering (floating in 0g) ---------- */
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

    const meta = document.createElement('div');
    meta.className = 'meta';
    const dt = new Date(g.created).toLocaleDateString();
    meta.textContent = g.target ? `> ${g.target}  //  ${dt}` : `> ${dt}`;

    const text = document.createElement('div');
    text.className = 'text';
    text.textContent = g.text;

    const progress = document.createElement('div');
    progress.className = 'hold-progress';

    div.appendChild(meta);
    div.appendChild(text);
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

/* ---------- mode switching ---------- */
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
  if (goal.status === 'deleted')  popupEl.classList.add('popup-red');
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

function closePopup() {
  popupEl.classList.add('hidden');
}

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

/* ---------- init ---------- */
load();
makeAtmosphere();
renderGoalStars();
renderActiveGoals();
setMode('default');
