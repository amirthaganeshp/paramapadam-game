// ============================================================================
// Paramapadam (பரமபத சோபனபடம்) — 132-Square Traditional Game Engine
// Traditional Dayakattai: 2 dice (0=blank, 1, 2, 3); 0+0 = 12 (Pannirendu)!
// Edit LADDERS / SNAKES below anytime to customize any square jump.
// ============================================================================
const TOTAL_SQUARES = 132;
const ENDGAME_EXACT_ONE_START = 122;
const DIE_FACES = [0, 1, 2, 3]; // 0 = blank (smooth unmarked side)
const BONUS_SUMS = new Set([1, 5, 6, 12]);

const TAMIL_NAMES = {
  1: 'Thayam (தாயம்)',
  2: 'Irandu (இரண்டு)',
  3: 'Moondru (மூன்று)',
  4: 'Naangu (நான்கு)',
  5: 'Ainthu (ஐந்து)',
  6: 'Aaru (ஆறு)',
  12: 'Pannirendu (பன்னிரண்டு)',
};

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

const AVATAR_OPTIONS = ['🦚', '🐘', '🪷', '🪔', '🐅', '👑', '⭐', '🕉️'];
const PLAYER_PRESETS = [
  { name: 'Player 1', color: '#38bdf8', avatar: '🦚', img: '' },
  { name: 'Player 2', color: '#fb7185', avatar: '🐘', img: '' },
  { name: 'Player 3', color: '#34d399', avatar: '🪷', img: '' },
  { name: 'Player 4', color: '#fbbf24', avatar: '🪔', img: '' },
];

// Board inner red grid calibration (percentages of paramapadam_board.jpg)
const GRID = { left: 4.3, right: 95.7, top: 13.7, bottom: 90.0, rows: 12, cols: 11 };

function squareCenterPct(sq) {
  if (sq <= 0) return { x: 2.2, y: 94.5 };
  const clamped = Math.min(TOTAL_SQUARES, Math.max(1, sq));
  const rowFromBottom = Math.floor((clamped - 1) / GRID.cols);
  const colInRow = (clamped - 1) % GRID.cols;
  const col = rowFromBottom % 2 === 0 ? colInRow : GRID.cols - 1 - colInRow;
  const rowFromTop = GRID.rows - 1 - rowFromBottom;
  const cellW = (GRID.right - GRID.left) / GRID.cols;
  const cellH = (GRID.bottom - GRID.top) / GRID.rows;
  return {
    x: GRID.left + (col + 0.5) * cellW,
    y: GRID.top + (rowFromTop + 0.55) * cellH,
  };
}

function renderDiePips(face) {
  if (face === 0) return '<span class="blank-lbl">BLANK</span>';
  return Array.from({ length: face }, () => '<span class="pip"></span>').join('');
}

function dayakattaiScore(d1, d2) {
  return d1 === 0 && d2 === 0 ? 12 : d1 + d2;
}

function rollDayakattai() {
  const d1 = DIE_FACES[Math.floor(Math.random() * DIE_FACES.length)];
  const d2 = DIE_FACES[Math.floor(Math.random() * DIE_FACES.length)];
  const sum = dayakattaiScore(d1, d2);
  return { d1, d2, sum, tamil: TAMIL_NAMES[sum] || String(sum) };
}

function computeMove(currentPos, sum, consecutiveSixes = 0) {
  if (currentPos >= TOTAL_SQUARES) {
    return { nextPos: TOTAL_SQUARES, moved: false, event: 'already_finished', bonus: false, streakSix: 0 };
  }
  const streakSix = sum === 6 ? consecutiveSixes + 1 : 0;
  // Rule: Three consecutive 6s = penalty back outside the board (pos 0)
  if (streakSix >= 3) {
    return { nextPos: 0, moved: true, event: 'three_sixes', bonus: false, streakSix: 0 };
  }
  let bonus = BONUS_SUMS.has(sum);
  // Rule: Must roll 1 (Thayam) to enter the board on square 1
  if (currentPos === 0) {
    if (sum !== 1) {
      return { nextPos: 0, moved: false, event: 'need_start_one', bonus: false, streakSix };
    }
    return { nextPos: 1, moved: true, event: 'entered', bonus: true, streakSix: 0 };
  }
  if (currentPos >= ENDGAME_EXACT_ONE_START) {
    if (sum !== 1) {
      return { nextPos: currentPos, moved: false, event: 'need_one', bonus, streakSix };
    }
    const nextPos = currentPos + 1;
    const finished = nextPos >= TOTAL_SQUARES;
    return {
      nextPos: Math.min(TOTAL_SQUARES, nextPos),
      moved: true,
      event: finished ? 'finished' : 'endgame_step',
      bonus: finished ? false : bonus,
      streakSix: 0,
    };
  }
  let nextPos = currentPos + sum;
  if (nextPos > TOTAL_SQUARES) {
    return { nextPos: currentPos, moved: false, event: 'overshoot', bonus, streakSix };
  }
  let event = 'normal';
  if (nextPos === TOTAL_SQUARES) {
    return { nextPos: TOTAL_SQUARES, moved: true, event: 'finished', bonus: false, streakSix: 0 };
  }
  if (Object.prototype.hasOwnProperty.call(LADDERS, nextPos)) {
    nextPos = LADDERS[nextPos];
    event = 'ladder';
    bonus = true; // Climbing a ladder awards a bonus roll
  } else if (Object.prototype.hasOwnProperty.call(SNAKES, nextPos)) {
    nextPos = SNAKES[nextPos];
    event = 'snake';
    bonus = false; // Landing on a snake ends turn immediately
  }
  return { nextPos, moved: true, event, bonus, streakSix };
}

// --- Game State ---
let players = [];
let finishOrder = [];
let currentIdx = 0;
let mode = 'play';
let autoTimer = null;
let autoRunning = false;
let gameOver = false;
let turnCount = 0;

function addLog(html) {
  const log = document.getElementById('gameLog');
  if (!log) return;
  const div = document.createElement('div');
  div.className = 'log-item';
  div.innerHTML = html;
  log.prepend(div);
  while (log.children.length > 70) log.removeChild(log.lastChild);
}

function tokenInner(p) {
  if (p.img) return `<img src="${p.img}" alt="${p.name}">`;
  return p.avatar || p.name.slice(0, 2);
}

function renderPlayerSetup() {
  const box = document.getElementById('playerSetup');
  if (!box) return;
  box.innerHTML = players.map((p, idx) => `
    <div class="ps-row">
      <span class="p-dot" style="background:${p.color};margin:0;"></span>
      <input type="text" data-pidx="${idx}" value="${p.name.replace(/"/g, '&quot;')}" placeholder="Player ${idx + 1}">
      <select data-aidx="${idx}" aria-label="Avatar">
        ${AVATAR_OPTIONS.map((av) => `<option value="${av}" ${av === p.avatar ? 'selected' : ''}>${av}</option>`).join('')}
      </select>
      <label class="file-lbl">📷 Img<input type="file" accept="image/*" data-fidx="${idx}"></label>
    </div>`).join('');

  box.querySelectorAll('input[data-pidx]').forEach((inp) => {
    inp.addEventListener('input', (e) => {
      const i = Number(e.target.dataset.pidx);
      const oldName = players[i].name;
      players[i].name = e.target.value.trim() || `Player ${i + 1}`;
      const fi = finishOrder.findIndex((f) => f.name === oldName);
      if (fi >= 0) finishOrder[fi].name = players[i].name;
      renderBanner();
      renderPlayers();
      renderTokens();
    });
  });
  box.querySelectorAll('select[data-aidx]').forEach((sel) => {
    sel.addEventListener('change', (e) => {
      const i = Number(e.target.dataset.aidx);
      players[i].avatar = e.target.value;
      players[i].img = '';
      renderTokens();
      renderPlayers();
    });
  });
  box.querySelectorAll('input[data-fidx]').forEach((fi) => {
    fi.addEventListener('change', (e) => {
      const i = Number(e.target.dataset.fidx);
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        players[i].img = String(ev.target.result || '');
        renderTokens();
        renderPlayers();
      };
      reader.readAsDataURL(file);
    });
  });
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
  const offsets = [[-9, -8], [9, -8], [-9, 8], [9, 8]];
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
    return `<div class="token ${isAct ? 'active-turn' : ''}" style="left:calc(${c.x.toFixed(2)}% + ${ox}px);top:calc(${c.y.toFixed(2)}% + ${oy}px);background:${p.color};" title="${p.name}: sq ${p.pos}">${tokenInner(p)}</div>`;
  }).join('');
}

function renderPlayers() {
  const list = document.getElementById('playersList');
  if (!list) return;
  list.innerHTML = players.map((p, idx) => {
    const rank = finishOrder.findIndex((f) => f.name === p.name);
    const turnCls = !gameOver && idx === currentIdx ? 'turn' : '';
    const statusTxt = p.pos === 0
      ? 'Outside · <em>Needs 1</em>'
      : p.pos >= ENDGAME_EXACT_ONE_START && p.pos < TOTAL_SQUARES
        ? `<strong>Sq ${p.pos}</strong> · <em>Needs 1</em>`
        : `<strong>Sq ${p.pos}</strong>`;
    const right = rank >= 0
      ? `<span class="rank-pill">#${rank + 1} Done (${p.moves} moves)</span>`
      : `${statusTxt} <span style="color:var(--muted);font-size:11px;">(${p.moves} moves)</span>`;
    const icon = p.img
      ? `<img src="${p.img}" style="width:16px;height:16px;border-radius:999px;vertical-align:middle;margin-right:5px;object-fit:cover;">`
      : `<span style="margin-right:5px;">${p.avatar}</span>`;
    return `<div class="p-row ${turnCls}"><span><span class="p-dot" style="background:${p.color};"></span>${icon}<strong>${p.name}</strong></span><span>${right}</span></div>`;
  }).join('');

  const fo = document.getElementById('finishOrder');
  if (fo) {
    if (!finishOrder.length) {
      fo.innerHTML = '<span style="color:var(--muted);">Finish Order: Waiting for first player to reach 132...</span>';
    } else {
      const medals = ['🥇', '🥈', '🥉', '4️⃣'];
      fo.innerHTML = `<strong>Finish Order:</strong> ${finishOrder.map((f, i) => `${medals[i] || '#' + (i + 1)} ${f.name} <em>(${f.moves} moves)</em>`).join(' → ')}`;
    }
  }
}

function renderBanner() {
  const banner = document.getElementById('turnBanner');
  if (!banner) return;
  if (gameOver) {
    banner.innerHTML = `🎉 All players finished in ${turnCount} total rolls! Final order shown below.`;
  } else {
    const p = players[currentIdx];
    const hint = p.pos === 0 ? ' (Roll 1 — Thayam — to enter!)' : p.pos >= ENDGAME_EXACT_ONE_START ? ' (Must roll 1 — Thayam!)' : '';
    banner.innerHTML = `Turn: <span style="color:${p.color};">${p.name}</span> — ${p.pos === 0 ? 'Outside Board' : 'Square ' + p.pos}${hint}`;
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
  p.moves += 1;
  const { d1, d2, sum, tamil } = rollDayakattai();
  document.getElementById('die1').innerHTML = renderDiePips(d1);
  document.getElementById('die2').innerHTML = renderDiePips(d2);
  document.getElementById('sumBadge').textContent = `${sum} · ${tamil}${BONUS_SUMS.has(sum) ? ' ★' : ''}`;

  const from = p.pos;
  const res = computeMove(from, sum, p.sixStreak || 0);
  p.pos = res.nextPos;
  p.sixStreak = res.streakSix;

  let msg = `<span style="color:${p.color};font-weight:700;">${p.name}</span> (#${p.moves}) rolled <strong>${d1} + ${d2} = ${sum}</strong> (${tamil}): `;
  if (res.event === 'three_sixes') msg += `<strong style="color:#f43f5e;">Three 6s penalty! Sent back outside (needs 1).</strong>`;
  else if (res.event === 'need_start_one') msg += `waiting outside — needs <strong>1 (Thayam)</strong> to start!`;
  else if (res.event === 'entered') msg += `entered board at <strong>Square 1!</strong>`;
  else if (res.event === 'need_one') msg += `at Sq ${from} (≥122), needs <strong>1 (Thayam)</strong> — stays.`;
  else if (res.event === 'overshoot') msg += `overshot 132 — stays at ${from}.`;
  else if (res.event === 'ladder') msg += `${from} → ${from + sum} <strong style="color:#fbbf24;">🪜 Ladder to ${res.nextPos}!</strong>`;
  else if (res.event === 'snake') msg += `${from} → ${from + sum} <strong style="color:#f43f5e;">🐍 Snake to ${res.nextPos}! (Turn ends)</strong>`;
  else if (res.event === 'finished') {
    finishOrder.push({ name: p.name, moves: p.moves });
    msg += `${from} → <strong>132 🏆 Finished #${finishOrder.length} in ${p.moves} moves!</strong>`;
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

function startAuto(overrideSpeed) {
  if (gameOver) return;
  stopAuto();
  autoRunning = true;
  const speed = overrideSpeed !== undefined ? overrideSpeed : Number(document.getElementById('autoSpeed').value);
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
  players = PLAYER_PRESETS.slice(0, count).map((pr, idx) => {
    const prev = players[idx];
    return prev ? { ...prev, pos: 0, moves: 0, sixStreak: 0 } : { ...pr, pos: 0, moves: 0, sixStreak: 0 };
  });
  finishOrder = [];
  currentIdx = 0;
  gameOver = false;
  turnCount = 0;
  document.getElementById('die1').innerHTML = renderDiePips(0);
  document.getElementById('die2').innerHTML = renderDiePips(0);
  document.getElementById('sumBadge').textContent = 'Roll: -';
  document.getElementById('gameLog').innerHTML = '';
  addLog(`New game started with <strong>${count} players</strong>. <strong>0+0 = 12 (Pannirendu)</strong>! Bonus on <strong>1, 5, 6, 12</strong>.`);
  document.getElementById('rollBtn').disabled = mode === 'auto';
  renderPlayerSetup();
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
  document.getElementById('fastPlayBtn').addEventListener('click', () => {
    setMode('auto');
    document.getElementById('autoSpeed').value = '60';
    startAuto(60);
  });
  document.getElementById('autoToggleBtn').addEventListener('click', () => (autoRunning ? stopAuto() : startAuto()));
  document.getElementById('autoSpeed').addEventListener('change', () => { if (autoRunning) startAuto(); });
  document.getElementById('showOverlay').addEventListener('change', drawOverlay);
  resetGame();
}
