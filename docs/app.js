// ============================================================================
// Paramapadam (பரமபத சோபனபடம்) — 132-Square Traditional Game Engine
// Edit LADDERS / SNAKES below anytime to customize any square jump.
// ============================================================================
const TOTAL_SQUARES = 132;
const ENDGAME_EXACT_ONE_START = 122;
const DIE_FACES = [0, 1, 2, 3]; // 0 = null / blank
const BONUS_SUMS = new Set([6, 5, 1]);

// Traditional 132-square board Ladders (start -> top)
const LADDERS = {
  19: 40,
  27: 39,
  41: 50,
  49: 61,
  52: 60,
  63: 72,
  69: 93,
  74: 83,
  79: 117,
  87: 115,
};

// Traditional 132-square board Snakes (head -> tail)
const SNAKES = {
  17: 6,
  21: 3,
  42: 21,
  54: 10,
  75: 8,
  80: 73,
  100: 78,
  106: 1,
  108: 89,
  110: 66,
  119: 96,
};

const PLAYER_PRESETS = [
  { name: 'Player 1', short: 'P1', color: '#38bdf8' },
  { name: 'Player 2', short: 'P2', color: '#fb7185' },
  { name: 'Player 3', short: 'P3', color: '#34d399' },
  { name: 'Player 4', short: 'P4', color: '#fbbf24' },
];

// Board inner red grid calibration (percentages of paramapadam_board.jpg)
const GRID = { left: 4.3, right: 95.7, top: 13.7, bottom: 90.0, rows: 12, cols: 11 };

function squareCenterPct(sq) {
  if (sq <= 0) return { x: 2.2, y: 94.5 };
  const clamped = Math.min(TOTAL_SQUARES, Math.max(1, sq));
  const rowFromBottom = Math.floor((clamped - 1) / GRID.cols); // 0..11
  const colInRow = (clamped - 1) % GRID.cols; // 0..10
  // Boustrophedon zig-zag: even rows go Left->Right, odd rows go Right->Left
  const col = rowFromBottom % 2 === 0 ? colInRow : GRID.cols - 1 - colInRow;
  const rowFromTop = GRID.rows - 1 - rowFromBottom;
  const cellW = (GRID.right - GRID.left) / GRID.cols;
  const cellH = (GRID.bottom - GRID.top) / GRID.rows;
  return {
    x: GRID.left + (col + 0.5) * cellW,
    y: GRID.top + (rowFromTop + 0.55) * cellH,
  };
}

// --- Pure Rule Step (easy to test in Node!) ---
function computeMove(currentPos, sum) {
  if (currentPos >= TOTAL_SQUARES) {
    return { nextPos: TOTAL_SQUARES, moved: false, event: 'already_finished', bonus: false };
  }
  const bonus = BONUS_SUMS.has(sum);
  if (sum === 0) {
    return { nextPos: currentPos, moved: false, event: 'zero_pass', bonus: false };
  }
  // Rule: At 122 or beyond, ONLY a roll sum of 1 advances (+1 square)
  if (currentPos >= ENDGAME_EXACT_ONE_START) {
    if (sum !== 1) {
      return { nextPos: currentPos, moved: false, event: 'need_one', bonus };
    }
    const nextPos = currentPos + 1;
    const finished = nextPos >= TOTAL_SQUARES;
    return {
      nextPos: Math.min(TOTAL_SQUARES, nextPos),
      moved: true,
      event: finished ? 'finished' : 'endgame_step',
      bonus: finished ? false : bonus,
    };
  }
  // Before 122: move forward, capped at 122 if overshoot? Actually if moving into 122..132,
  // allow landing directly on 122+ (then next turn needs 1), or exact stop at 132.
  let nextPos = currentPos + sum;
  if (nextPos > TOTAL_SQUARES) {
    return { nextPos: currentPos, moved: false, event: 'overshoot', bonus };
  }
  let event = 'normal';
  if (nextPos === TOTAL_SQUARES) {
    return { nextPos: TOTAL_SQUARES, moved: true, event: 'finished', bonus: false };
  }
  if (Object.prototype.hasOwnProperty.call(LADDERS, nextPos)) {
    nextPos = LADDERS[nextPos];
    event = 'ladder';
  } else if (Object.prototype.hasOwnProperty.call(SNAKES, nextPos)) {
    nextPos = SNAKES[nextPos];
    event = 'snake';
  }
  return { nextPos, moved: true, event, bonus };
}

// --- Game State ---
let players = [];
let finishOrder = [];
let currentIdx = 0;
let mode = 'play'; // 'play' | 'auto'
let autoTimer = null;
let autoRunning = false;
let gameOver = false;
let turnCount = 0;

function rollDayakattai() {
  const d1 = DIE_FACES[Math.floor(Math.random() * DIE_FACES.length)];
  const d2 = DIE_FACES[Math.floor(Math.random() * DIE_FACES.length)];
  return { d1, d2, sum: d1 + d2 };
}

function addLog(html) {
  const log = document.getElementById('gameLog');
  if (!log) return;
  const div = document.createElement('div');
  div.className = 'log-item';
  div.innerHTML = html;
  log.prepend(div);
  while (log.children.length > 60) log.removeChild(log.lastChild);
}

function drawOverlay() {
  const svg = document.getElementById('overlaySvg');
  if (!svg) return;
  if (!document.getElementById('showOverlay').checked) {
    svg.innerHTML = '';
    return;
  }
  let out = '';
  Object.entries(LADDERS).forEach(([a, b]) => {
    const p1 = squareCenterPct(Number(a));
    const p2 = squareCenterPct(Number(b));
    out += `<line x1="${p1.x.toFixed(1)}" y1="${p1.y.toFixed(1)}" x2="${p2.x.toFixed(1)}" y2="${p2.y.toFixed(1)}" stroke="#fbbf24" stroke-width="0.9" stroke-dasharray="1.6,1" opacity="0.85"/>`;
  });
  Object.entries(SNAKES).forEach(([a, b]) => {
    const p1 = squareCenterPct(Number(a));
    const p2 = squareCenterPct(Number(b));
    out += `<line x1="${p1.x.toFixed(1)}" y1="${p1.y.toFixed(1)}" x2="${p2.x.toFixed(1)}" y2="${p2.y.toFixed(1)}" stroke="#f43f5e" stroke-width="0.9" opacity="0.8"/>`;
  });
  svg.innerHTML = out;
}

function renderTokens() {
  const layer = document.getElementById('tokensLayer');
  if (!layer) return;
  const offsets = [[-8, -7], [8, -7], [-8, 7], [8, 7]];
  const grouped = {};
  players.forEach((p, idx) => {
    grouped[p.pos] = grouped[p.pos] || [];
    grouped[p.pos].push({ p, idx });
  });
  layer.innerHTML = players.map((p, idx) => {
    const c = squareCenterPct(p.pos);
    const same = grouped[p.pos];
    const slot = same.findIndex((item) => item.idx === idx);
    const [ox, oy] = same.length > 1 ? offsets[slot % 4] : [0, 0];
    const isAct = !gameOver && idx === currentIdx;
    return `<div class="token ${isAct ? 'active-turn' : ''}" style="left:calc(${c.x.toFixed(2)}% + ${ox}px);top:calc(${c.y.toFixed(2)}% + ${oy}px);background:${p.color};" title="${p.name}: sq ${p.pos}">${p.short}</div>`;
  }).join('');
}

function renderPlayers() {
  const list = document.getElementById('playersList');
  if (!list) return;
  list.innerHTML = players.map((p, idx) => {
    const rank = finishOrder.indexOf(p.name);
    const turnCls = !gameOver && idx === currentIdx ? 'turn' : '';
    const needOne = p.pos >= ENDGAME_EXACT_ONE_START && p.pos < TOTAL_SQUARES ? ' · <em>Needs 1</em>' : '';
    const right = rank >= 0
      ? `<span class="rank-pill">#${rank + 1} Done</span>`
      : `<strong>Sq ${p.pos}</strong>${needOne}`;
    return `<div class="p-row ${turnCls}"><span><span class="p-dot" style="background:${p.color};"></span><strong>${p.name}</strong></span><span>${right}</span></div>`;
  }).join('');

  const fo = document.getElementById('finishOrder');
  if (fo) {
    if (!finishOrder.length) {
      fo.innerHTML = '<span style="color:var(--muted);">Finish Order: Waiting for first player to reach 132...</span>';
    } else {
      const medals = ['🥇', '🥈', '🥉', '4️⃣'];
      fo.innerHTML = `<strong>Finish Order:</strong> ${finishOrder.map((n, i) => `${medals[i] || '#' + (i + 1)} ${n}`).join(' → ')}`;
    }
  }
}

function renderBanner() {
  const banner = document.getElementById('turnBanner');
  if (!banner) return;
  if (gameOver) {
    banner.innerHTML = `🎉 All players finished in ${turnCount} rolls! Final order shown below.`;
  } else {
    const p = players[currentIdx];
    const hint = p.pos >= ENDGAME_EXACT_ONE_START ? ' (Must roll 1!)' : '';
    banner.innerHTML = `Turn: <span style="color:${p.color};">${p.name}</span> — currently on Square ${p.pos}${hint}`;
  }
}

function advanceTurn() {
  if (finishOrder.length >= players.length) {
    gameOver = true;
    stopAuto();
    return;
  }
  for (let i = 0; i < players.length; i++) {
    currentIdx = (currentIdx + 1) % players.length;
    if (players[currentIdx].pos < TOTAL_SQUARES) break;
  }
}

function takeTurn() {
  if (gameOver) return;
  const p = players[currentIdx];
  if (p.pos >= TOTAL_SQUARES) {
    advanceTurn();
    renderAll();
    return;
  }
  turnCount += 1;
  const { d1, d2, sum } = rollDayakattai();
  document.getElementById('die1').innerHTML = `${d1}<small>${d1 === 0 ? 'NULL' : 'D1'}</small>`;
  document.getElementById('die2').innerHTML = `${d2}<small>${d2 === 0 ? 'NULL' : 'D2'}</small>`;
  document.getElementById('sumBadge').textContent = `Sum: ${sum}${BONUS_SUMS.has(sum) ? ' ★ Again!' : ''}`;

  const from = p.pos;
  const res = computeMove(from, sum);
  p.pos = res.nextPos;

  let msg = `<span style="color:${p.color};font-weight:700;">${p.name}</span> rolled <strong>${d1} + ${d2} = ${sum}</strong>: `;
  if (res.event === 'zero_pass') msg += 'Null (0) — no move.';
  else if (res.event === 'need_one') msg += `at Sq ${from} (≥122), needs <strong>1</strong> — stays.`;
  else if (res.event === 'overshoot') msg += `overshot 132 — stays at ${from}.`;
  else if (res.event === 'ladder') msg += `${from} → ${from + sum} <strong style="color:#fbbf24;">🪜 Ladder to ${res.nextPos}!</strong>`;
  else if (res.event === 'snake') msg += `${from} → ${from + sum} <strong style="color:#f43f5e;">🐍 Snake to ${res.nextPos}!</strong>`;
  else if (res.event === 'finished') {
    finishOrder.push(p.name);
    msg += `${from} → <strong>132 🏆 Finished #${finishOrder.length}!</strong>`;
  } else {
    msg += `${from} → <strong>${res.nextPos}</strong>.`;
  }
  if (res.bonus && !gameOver) msg += ' <strong style="color:#34d399;">(Play Again!)</strong>';
  addLog(msg);

  if (finishOrder.length >= players.length) {
    gameOver = true;
    stopAuto();
    addLog(`<strong>🎉 Game Complete in ${turnCount} rolls!</strong>`);
  } else if (!res.bonus) {
    advanceTurn();
  }
  renderAll();
}

function stopAuto() {
  autoRunning = false;
  if (autoTimer) { clearInterval(autoTimer); autoTimer = null; }
  const btn = document.getElementById('autoToggleBtn');
  if (btn) btn.textContent = '▶ Start Autoplay';
}

function startAuto() {
  if (gameOver) return;
  stopAuto();
  autoRunning = true;
  const speed = Number(document.getElementById('autoSpeed').value);
  const btn = document.getElementById('autoToggleBtn');
  if (btn) btn.textContent = '⏸ Pause Autoplay';
  autoTimer = setInterval(() => {
    if (gameOver) { stopAuto(); return; }
    takeTurn();
  }, speed);
}

function setMode(nextMode) {
  mode = nextMode;
  document.getElementById('modePlayBtn').classList.toggle('btn-active', mode === 'play');
  document.getElementById('modeAutoBtn').classList.toggle('btn-active', mode === 'auto');
  document.getElementById('autoControls').style.display = mode === 'auto' ? 'flex' : 'none';
  document.getElementById('rollBtn').disabled = mode === 'auto' || gameOver;
  if (mode === 'play') stopAuto();
}

function resetGame() {
  stopAuto();
  const count = Number(document.getElementById('playerCount').value);
  players = PLAYER_PRESETS.slice(0, count).map((pr) => ({ ...pr, pos: 0 }));
  finishOrder = [];
  currentIdx = 0;
  gameOver = false;
  turnCount = 0;
  document.getElementById('die1').innerHTML = '-<small>D1</small>';
  document.getElementById('die2').innerHTML = '-<small>D2</small>';
  document.getElementById('sumBadge').textContent = 'Sum: -';
  document.getElementById('gameLog').innerHTML = '';
  addLog(`New game started with <strong>${count} players</strong>. Roll <strong>6, 5, or 1</strong> to play again!`);
  document.getElementById('rollBtn').disabled = mode === 'auto';
  renderAll();
}

function renderAll() {
  renderBanner();
  renderPlayers();
  renderTokens();
  drawOverlay();
}

if (typeof document !== 'undefined') {
  document.getElementById('rollBtn').addEventListener('click', takeTurn);
  document.getElementById('resetBtn').addEventListener('click', resetGame);
  document.getElementById('playerCount').addEventListener('change', resetGame);
  document.getElementById('modePlayBtn').addEventListener('click', () => setMode('play'));
  document.getElementById('modeAutoBtn').addEventListener('click', () => setMode('auto'));
  document.getElementById('autoToggleBtn').addEventListener('click', () => (autoRunning ? stopAuto() : startAuto()));
  document.getElementById('autoSpeed').addEventListener('change', () => { if (autoRunning) startAuto(); });
  document.getElementById('showOverlay').addEventListener('change', drawOverlay);
  resetGame();
}
