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
let gameStartedAt = new Date();

function formatPlayedDateTime(d) {
  const dt = d instanceof Date ? d : new Date();
  return dt.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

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
  const meta = document.getElementById('gameMeta');
  if (meta) {
    meta.innerHTML = `📅 Played: <strong>${formatPlayedDateTime(gameStartedAt)}</strong> · Total rolls: <strong>${turnCount}</strong>`;
  }
  const list = document.getElementById('playersList');
  if (!list) return;
  list.innerHTML = players.map((p, idx) => {
    const rank = finishOrder.findIndex((f) => f.name === p.name);
    const turnCls = !gameOver && idx === currentIdx ? 'turn' : '';
    const stats = `🪜 ${p.ladders || 0} · 🐍 ${p.snakes || 0}`;
    const statusTxt = p.pos === 0
      ? 'Outside · <em>Needs 1</em>'
      : p.pos >= ENDGAME_EXACT_ONE_START && p.pos < TOTAL_SQUARES
        ? `<strong>Sq ${p.pos}</strong> · <em>Needs 1</em>`
        : `<strong>Sq ${p.pos}</strong>`;
    const right = rank >= 0
      ? `<span class="rank-pill">#${rank + 1} Done (${p.moves} moves · ${stats})</span>`
      : `${statusTxt} <span style="color:var(--muted);font-size:11px;">(${p.moves}m · ${stats})</span>`;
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
      fo.innerHTML = `<strong>Finish Order:</strong> ${finishOrder.map((f, i) => `${medals[i] || '#' + (i + 1)} ${f.name} <em>(${f.moves} moves · 🪜 ${f.ladders || 0} · 🐍 ${f.snakes || 0})</em>`).join(' → ')}`;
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
  else if (res.event === 'ladder') {
    p.ladders = (p.ladders || 0) + 1;
    msg += `${from} → ${from + sum} <strong style="color:#fbbf24;">🪜 Ladder to ${res.nextPos}!</strong>`;
  } else if (res.event === 'snake') {
    p.snakes = (p.snakes || 0) + 1;
    msg += `${from} → ${from + sum} <strong style="color:#f43f5e;">🐍 Snake to ${res.nextPos}! (Turn ends)</strong>`;
  } else if (res.event === 'finished') {
    finishOrder.push({ name: p.name, moves: p.moves, ladders: p.ladders || 0, snakes: p.snakes || 0 });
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
    return prev
      ? { ...prev, pos: 0, moves: 0, sixStreak: 0, ladders: 0, snakes: 0 }
      : { ...pr, pos: 0, moves: 0, sixStreak: 0, ladders: 0, snakes: 0 };
  });
  finishOrder = [];
  currentIdx = 0;
  gameOver = false;
  turnCount = 0;
  gameStartedAt = new Date();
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

// ============================================================================
// Screenshot & Share Helpers (Pure Canvas — Zero External Dependencies)
// ============================================================================
let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

function buildResultsText() {
  const medals = ['🥇', '🥈', '🥉', '4️⃣'];
  const lines = [
    '🎲 Paramapadam (பரமபத சோபனபடம்) — 132-Square Game',
    `📅 Played: ${formatPlayedDateTime(gameStartedAt)}`,
  ];
  if (finishOrder.length) {
    lines.push('', 'Finish Order:');
    finishOrder.forEach((f, i) => {
      lines.push(`${medals[i] || '#' + (i + 1)} ${f.name} — ${f.moves} moves · 🪜 ${f.ladders || 0} · 🐍 ${f.snakes || 0}`);
    });
  }
  const unfinished = players.filter((p) => !finishOrder.some((f) => f.name === p.name));
  if (unfinished.length) {
    lines.push('', finishOrder.length ? 'Still Playing:' : 'Current Positions:');
    unfinished.forEach((p) => {
      const loc = p.pos === 0 ? 'Outside (needs 1)' : `Sq ${p.pos}`;
      lines.push(`• ${p.name}: ${loc} (${p.moves} moves · 🪜 ${p.ladders || 0} · 🐍 ${p.snakes || 0})`);
    });
  }
  lines.push('', `Total rolls: ${turnCount}`, 'Play: https://amirthaganeshp.github.io/paramapadam-game/');
  return lines.join('\n');
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

async function buildSnapshotCanvas() {
  const boardImgEl = document.querySelector('.board-img');
  const boardImg = await loadImage(boardImgEl ? boardImgEl.src : 'assets/paramapadam_board.jpg');

  const pad = 28;
  const headerH = 82;
  const boardW = 900;
  const boardH = Math.round(boardW * (boardImg.naturalHeight / boardImg.naturalWidth));
  const rowH = 38;
  const footerPadTop = 20;
  const finishLineH = finishOrder.length ? 34 : 0;
  const footerH = footerPadTop + 34 + players.length * rowH + finishLineH + 34;

  const canvas = document.createElement('canvas');
  canvas.width = boardW + pad * 2;
  canvas.height = headerH + boardH + footerH + pad;
  const ctx = canvas.getContext('2d');

  // Background
  const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
  bg.addColorStop(0, '#1e293b');
  bg.addColorStop(1, '#0b1120');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Header
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 30px Inter, system-ui, sans-serif';
  ctx.fillText('Paramapadam (பரமபத சோபனபடம்)', pad, 44);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '16px Inter, system-ui, sans-serif';
  const statusTag = gameOver ? `Game Complete · ${turnCount} total rolls` : `In Progress · ${turnCount} total rolls`;
  ctx.fillText(`Played: ${formatPlayedDateTime(gameStartedAt)} · ${statusTag}`, pad, 70);

  // Board frame + image
  const bx = pad;
  const by = headerH;
  ctx.save();
  drawRoundedRect(ctx, bx, by, boardW, boardH, 12);
  ctx.clip();
  ctx.drawImage(boardImg, bx, by, boardW, boardH);

  // Optional overlay paths
  const showOv = document.getElementById('showOverlay');
  if (showOv && showOv.checked) {
    Object.entries(LADDERS).forEach(([a, b]) => {
      const p1 = squareCenterPct(Number(a));
      const p2 = squareCenterPct(Number(b));
      ctx.save();
      ctx.strokeStyle = 'rgba(251,191,36,0.9)';
      ctx.lineWidth = 4;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.moveTo(bx + (p1.x / 100) * boardW, by + (p1.y / 100) * boardH);
      ctx.lineTo(bx + (p2.x / 100) * boardW, by + (p2.y / 100) * boardH);
      ctx.stroke();
      ctx.restore();
    });
    Object.entries(SNAKES).forEach(([a, b]) => {
      const p1 = squareCenterPct(Number(a));
      const p2 = squareCenterPct(Number(b));
      ctx.save();
      ctx.strokeStyle = 'rgba(244,63,94,0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(bx + (p1.x / 100) * boardW, by + (p1.y / 100) * boardH);
      ctx.lineTo(bx + (p2.x / 100) * boardW, by + (p2.y / 100) * boardH);
      ctx.stroke();
      ctx.restore();
    });
  }
  ctx.restore();

  // Subtle gold border around board
  ctx.strokeStyle = 'rgba(248,250,252,0.22)';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, bx, by, boardW, boardH, 12);
  ctx.stroke();

  // Tokens on board
  const offsets = [[-14, -12], [14, -12], [-14, 12], [14, 12]];
  const grouped = {};
  players.forEach((p, idx) => {
    grouped[p.pos] = grouped[p.pos] || [];
    grouped[p.pos].push({ p, idx });
  });
  for (let idx = 0; idx < players.length; idx++) {
    const p = players[idx];
    const c = squareCenterPct(p.pos);
    const same = grouped[p.pos];
    const slot = same.findIndex((item) => item.idx === idx);
    const [ox, oy] = same.length > 1 ? offsets[slot % 4] : [0, 0];
    const tx = bx + (c.x / 100) * boardW + ox;
    const ty = by + (c.y / 100) * boardH + oy;
    const r = 18;

    ctx.save();
    if (!gameOver && idx === currentIdx) {
      ctx.shadowColor = 'rgba(251,191,36,0.95)';
      ctx.shadowBlur = 16;
    } else {
      ctx.shadowColor = 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = 8;
    }
    ctx.beginPath();
    ctx.arc(tx, ty, r, 0, Math.PI * 2);
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.restore();

    if (p.img) {
      try {
        const avImg = await loadImage(p.img);
        ctx.save();
        ctx.beginPath();
        ctx.arc(tx, ty, r - 2, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(avImg, tx - r + 2, ty - r + 2, (r - 2) * 2, (r - 2) * 2);
        ctx.restore();
      } catch {
        ctx.fillStyle = '#0f172a';
        ctx.font = '18px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.avatar || p.name.slice(0, 1), tx, ty + 1);
      }
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.font = '18px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.avatar || p.name.slice(0, 1), tx, ty + 1);
    }
  }

  // Leaderboard section
  let ly = by + boardH + footerPadTop;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 20px Inter, system-ui, sans-serif';
  ctx.fillText('Leaderboard & Move Counts', pad, ly + 18);
  ly += 34;

  const medals = ['🥇', '🥈', '🥉', '4️⃣'];
  players.forEach((p, idx) => {
    const rank = finishOrder.findIndex((f) => f.name === p.name);
    const isTurn = !gameOver && idx === currentIdx;
    drawRoundedRect(ctx, pad, ly, boardW, rowH - 6, 8);
    ctx.fillStyle = isTurn ? 'rgba(251,191,36,0.12)' : '#0f172a';
    ctx.fill();
    ctx.strokeStyle = isTurn ? '#fbbf24' : 'rgba(248,250,252,0.14)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(pad + 18, ly + (rowH - 6) / 2, 7, 0, Math.PI * 2);
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 15px Inter, system-ui, sans-serif';
    ctx.fillText(`${p.avatar || ''} ${p.name}`, pad + 34, ly + 21);

    const stats = `🪜 ${p.ladders || 0} · 🐍 ${p.snakes || 0}`;
    const statusStr = rank >= 0
      ? `${medals[rank] || '#' + (rank + 1)} Finished #${rank + 1} (${p.moves} moves · ${stats})`
      : p.pos === 0
        ? `Outside · Needs 1 (${p.moves} moves · ${stats})`
        : `Square ${p.pos} (${p.moves} moves · ${stats})`;
    ctx.fillStyle = rank >= 0 ? '#34d399' : '#cbd5e1';
    ctx.font = 'bold 14px Inter, system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(statusStr, pad + boardW - 14, ly + 21);
    ctx.textAlign = 'left';
    ly += rowH;
  });

  if (finishOrder.length) {
    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 14px Inter, system-ui, sans-serif';
    const orderTxt = finishOrder.map((f, i) => `${medals[i] || '#' + (i + 1)} ${f.name} (${f.moves}m · 🪜${f.ladders || 0} 🐍${f.snakes || 0})`).join('  →  ');
    ctx.fillText(`Finish Order: ${orderTxt}`, pad, ly + 20);
    ly += finishLineH;
  }

  // Watermark
  ctx.fillStyle = '#64748b';
  ctx.font = '13px Inter, system-ui, sans-serif';
  ctx.fillText('amirthaganeshp.github.io/paramapadam-game', pad, ly + 22);

  return canvas;
}

function canvasToBlob(canvas) {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function downloadScreenshot() {
  try {
    showToast('Creating screenshot...');
    const canvas = await buildSnapshotCanvas();
    const blob = await canvasToBlob(canvas);
    const ts = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    triggerDownload(blob, `paramapadam-${ts}.png`);
    showToast('PNG screenshot downloaded!');
  } catch (err) {
    console.error(err);
    showToast('Could not generate screenshot.');
  }
}

async function copyScreenshot() {
  try {
    if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
      await downloadScreenshot();
      showToast('Clipboard image not supported — downloaded PNG instead.');
      return;
    }
    showToast('Copying screenshot...');
    const canvas = await buildSnapshotCanvas();
    const blob = await canvasToBlob(canvas);
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    showToast('Screenshot copied! Paste anywhere (Ctrl+V).');
  } catch (err) {
    console.error(err);
    await downloadScreenshot();
    showToast('Clipboard blocked — downloaded PNG instead.');
  }
}

async function shareScreenshot() {
  try {
    showToast('Preparing screenshot to share...');
    const canvas = await buildSnapshotCanvas();
    const blob = await canvasToBlob(canvas);
    const ts = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const file = new File([blob], `paramapadam-${ts}.png`, { type: 'image/png' });
    const text = buildResultsText();

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: 'Paramapadam Game Snapshot',
        text,
        files: [file],
      });
      showToast('Shared!');
    } else if (navigator.share) {
      await navigator.share({
        title: 'Paramapadam Game Snapshot',
        text,
        url: 'https://amirthaganeshp.github.io/paramapadam-game/',
      });
      triggerDownload(blob, `paramapadam-${ts}.png`);
      showToast('Shared text + downloaded PNG!');
    } else {
      triggerDownload(blob, `paramapadam-${ts}.png`);
      showToast('Native Share unavailable — PNG downloaded!');
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    console.error(err);
    showToast('Share cancelled or unavailable.');
  }
}

async function copyLeaderboardText() {
  const text = buildResultsText();
  try {
    await navigator.clipboard.writeText(text);
    showToast('Results text copied to clipboard!');
  } catch {
    showToast('Could not copy text.');
  }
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
  document.getElementById('shareTopBtn').addEventListener('click', shareScreenshot);
  document.getElementById('shareBtn').addEventListener('click', shareScreenshot);
  document.getElementById('downloadPngBtn').addEventListener('click', downloadScreenshot);
  document.getElementById('copyImgBtn').addEventListener('click', copyScreenshot);
  document.getElementById('copyTextBtn').addEventListener('click', copyLeaderboardText);
  resetGame();
}
