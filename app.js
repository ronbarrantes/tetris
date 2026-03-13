const canvas = document.getElementById("board");
const nextCanvas = document.getElementById("next");
const scoreEl = document.getElementById("score");
const levelEl = document.getElementById("level");
const linesEl = document.getElementById("lines");
const startBtn = document.getElementById("start");
const pauseBtn = document.getElementById("pause");
const resetBtn = document.getElementById("reset");
const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlay-title");
const overlayText = document.getElementById("overlay-text");
const overlayButton = document.getElementById("overlay-button");
const touchControls = document.querySelectorAll("[data-action]");

const COLS = 10;
const ROWS = 20;
const LINES_PER_LEVEL = 10;

const PIECES = {
  I: {
    color: "#4ea8de",
    matrix: [
      [0, 0, 0, 0],
      [1, 1, 1, 1],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
  },
  O: {
    color: "#ffd166",
    matrix: [
      [1, 1],
      [1, 1],
    ],
  },
  T: {
    color: "#9b5de5",
    matrix: [
      [0, 1, 0],
      [1, 1, 1],
      [0, 0, 0],
    ],
  },
  S: {
    color: "#06d6a0",
    matrix: [
      [0, 1, 1],
      [1, 1, 0],
      [0, 0, 0],
    ],
  },
  Z: {
    color: "#ef476f",
    matrix: [
      [1, 1, 0],
      [0, 1, 1],
      [0, 0, 0],
    ],
  },
  J: {
    color: "#118ab2",
    matrix: [
      [1, 0, 0],
      [1, 1, 1],
      [0, 0, 0],
    ],
  },
  L: {
    color: "#f8961e",
    matrix: [
      [0, 0, 1],
      [1, 1, 1],
      [0, 0, 0],
    ],
  },
};

const SCORE_TABLE = [0, 40, 100, 300, 1200];
const keys = Object.keys(PIECES);

const state = {
  board: [],
  current: null,
  next: null,
  score: 0,
  level: 1,
  lines: 0,
  running: false,
  paused: false,
  dropCounter: 0,
  lastTime: 0,
  bag: [],
};

function createMatrix(rows, cols) {
  return Array.from({ length: rows }, () => Array(cols).fill(null));
}

function resetBoard() {
  state.board = createMatrix(ROWS, COLS);
}

function shuffleBag() {
  state.bag = [...keys];
  for (let i = state.bag.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [state.bag[i], state.bag[j]] = [state.bag[j], state.bag[i]];
  }
}

function pullFromBag() {
  if (state.bag.length === 0) {
    shuffleBag();
  }
  return state.bag.pop();
}

function createPiece(type) {
  const shape = PIECES[type];
  return {
    type,
    color: shape.color,
    matrix: shape.matrix.map((row) => [...row]),
    pos: { x: 0, y: 0 },
  };
}

function spawnPiece() {
  const type = state.next || pullFromBag();
  state.current = createPiece(type);
  state.next = pullFromBag();
  const matrix = state.current.matrix;
  state.current.pos.x = Math.floor((COLS - matrix[0].length) / 2);
  state.current.pos.y = -1;
  if (collides(state.current, state.board)) {
    endGame();
  }
}

function collides(piece, board) {
  const { matrix, pos } = piece;
  for (let y = 0; y < matrix.length; y += 1) {
    for (let x = 0; x < matrix[y].length; x += 1) {
      if (!matrix[y][x]) continue;
      const boardX = x + pos.x;
      const boardY = y + pos.y;
      if (boardX < 0 || boardX >= COLS || boardY >= ROWS) {
        return true;
      }
      if (boardY >= 0 && board[boardY][boardX]) {
        return true;
      }
    }
  }
  return false;
}

function mergePiece(piece, board) {
  const { matrix, pos, color } = piece;
  for (let y = 0; y < matrix.length; y += 1) {
    for (let x = 0; x < matrix[y].length; x += 1) {
      if (matrix[y][x] && pos.y + y >= 0) {
        board[pos.y + y][pos.x + x] = color;
      }
    }
  }
}

function rotateMatrix(matrix) {
  const rotated = matrix.map((row) => row.map(() => 0));
  for (let y = 0; y < matrix.length; y += 1) {
    for (let x = 0; x < matrix[y].length; x += 1) {
      rotated[x][matrix.length - 1 - y] = matrix[y][x];
    }
  }
  return rotated;
}

function attemptRotate() {
  const original = state.current.matrix;
  const rotated = rotateMatrix(original);
  const offsets = [0, -1, 1, -2, 2];
  for (const offset of offsets) {
    state.current.matrix = rotated;
    state.current.pos.x += offset;
    if (!collides(state.current, state.board)) {
      return;
    }
    state.current.pos.x -= offset;
  }
  state.current.matrix = original;
}

function movePiece(dir) {
  state.current.pos.x += dir;
  if (collides(state.current, state.board)) {
    state.current.pos.x -= dir;
  }
}

function dropPiece() {
  state.current.pos.y += 1;
  if (collides(state.current, state.board)) {
    state.current.pos.y -= 1;
    mergePiece(state.current, state.board);
    clearLines();
    spawnPiece();
  }
  state.dropCounter = 0;
}

function hardDrop() {
  while (!collides(state.current, state.board)) {
    state.current.pos.y += 1;
  }
  state.current.pos.y -= 1;
  mergePiece(state.current, state.board);
  clearLines();
  spawnPiece();
  state.dropCounter = 0;
}

function clearLines() {
  let cleared = 0;
  for (let y = ROWS - 1; y >= 0; y -= 1) {
    if (state.board[y].every((cell) => cell)) {
      const row = state.board.splice(y, 1)[0].fill(null);
      state.board.unshift(row);
      cleared += 1;
      y += 1;
    }
  }
  if (cleared > 0) {
    state.lines += cleared;
    state.score += SCORE_TABLE[cleared] * state.level;
    const nextLevel = Math.floor(state.lines / LINES_PER_LEVEL) + 1;
    if (nextLevel !== state.level) {
      state.level = nextLevel;
    }
    updateStats();
  }
}

function updateStats() {
  scoreEl.textContent = state.score;
  levelEl.textContent = state.level;
  linesEl.textContent = state.lines;
}

function drawCell(ctx, x, y, size, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, size, size);
  ctx.strokeStyle = "rgba(0, 0, 0, 0.08)";
  ctx.strokeRect(x, y, size, size);
}

function drawBoard() {
  const ctx = canvas.getContext("2d");
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);
  const cellSize = width / COLS;

  ctx.fillStyle = "#fefbf6";
  ctx.fillRect(0, 0, width, height);

  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const color = state.board[y][x];
      if (color) {
        drawCell(ctx, x * cellSize, y * cellSize, cellSize, color);
      } else {
        ctx.strokeStyle = "#eadfcb";
        ctx.strokeRect(x * cellSize, y * cellSize, cellSize, cellSize);
      }
    }
  }

  if (state.current) {
    const { matrix, pos, color } = state.current;
    for (let y = 0; y < matrix.length; y += 1) {
      for (let x = 0; x < matrix[y].length; x += 1) {
        if (matrix[y][x] && pos.y + y >= 0) {
          drawCell(
            ctx,
            (pos.x + x) * cellSize,
            (pos.y + y) * cellSize,
            cellSize,
            color
          );
        }
      }
    }
  }
}

function drawNext() {
  const ctx = nextCanvas.getContext("2d");
  const { width, height } = nextCanvas;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#fefbf6";
  ctx.fillRect(0, 0, width, height);

  if (!state.next) return;

  const piece = createPiece(state.next);
  const matrix = piece.matrix;
  const cellSize = Math.min(width / 4, height / 4);
  const offsetX = (width - matrix[0].length * cellSize) / 2;
  const offsetY = (height - matrix.length * cellSize) / 2;

  for (let y = 0; y < matrix.length; y += 1) {
    for (let x = 0; x < matrix[y].length; x += 1) {
      if (matrix[y][x]) {
        drawCell(
          ctx,
          offsetX + x * cellSize,
          offsetY + y * cellSize,
          cellSize,
          piece.color
        );
      }
    }
  }
}

function dropInterval() {
  const base = 1000;
  const factor = Math.pow(0.85, state.level - 1);
  return Math.max(120, base * factor);
}

function update(time = 0) {
  const delta = time - state.lastTime;
  state.lastTime = time;

  if (state.running && !state.paused) {
    state.dropCounter += delta;
    if (state.dropCounter > dropInterval()) {
      dropPiece();
    }
    drawBoard();
    drawNext();
  }

  requestAnimationFrame(update);
}

function resizeCanvas() {
  const ratio = window.devicePixelRatio || 1;
  const boardWidth = canvas.getBoundingClientRect().width;
  const boardHeight = boardWidth * (ROWS / COLS);
  if (canvas.style.height !== `${boardHeight}px`) {
    canvas.style.height = `${boardHeight}px`;
  }
  const targetWidth = Math.round(boardWidth * ratio);
  const targetHeight = Math.round(boardHeight * ratio);
  if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
    canvas.width = targetWidth;
    canvas.height = targetHeight;
  }

  const nextWidth = nextCanvas.getBoundingClientRect().width;
  if (nextCanvas.style.height !== `${nextWidth}px`) {
    nextCanvas.style.height = `${nextWidth}px`;
  }
  const nextTarget = Math.round(nextWidth * ratio);
  if (nextCanvas.width !== nextTarget || nextCanvas.height !== nextTarget) {
    nextCanvas.width = nextTarget;
    nextCanvas.height = nextTarget;
  }

  drawBoard();
  drawNext();
}

function startGame() {
  state.score = 0;
  state.level = 1;
  state.lines = 0;
  state.running = true;
  state.paused = false;
  state.dropCounter = 0;
  state.lastTime = 0;
  shuffleBag();
  resetBoard();
  state.next = pullFromBag();
  spawnPiece();
  updateStats();
  hideOverlay();
}

function pauseGame() {
  if (!state.running) return;
  state.paused = !state.paused;
  if (state.paused) {
    showOverlay("Paused", "Press resume to continue.", "Resume");
  } else {
    hideOverlay();
  }
}

function endGame() {
  state.running = false;
  showOverlay("Game Over", "Tap reset to play again.", "Reset");
}

function showOverlay(title, text, buttonText) {
  overlayTitle.textContent = title;
  overlayText.textContent = text;
  overlayButton.textContent = buttonText;
  overlay.hidden = false;
}

function hideOverlay() {
  overlay.hidden = true;
}

function handleAction(action) {
  if (!state.running || state.paused) return;
  switch (action) {
    case "left":
      movePiece(-1);
      break;
    case "right":
      movePiece(1);
      break;
    case "down":
      dropPiece();
      break;
    case "rotate":
      attemptRotate();
      break;
    case "drop":
      hardDrop();
      break;
    default:
      break;
  }
  drawBoard();
}

function handleKey(event) {
  if (!state.running && event.code !== "Enter") return;
  if (event.code === "KeyP") {
    pauseGame();
    return;
  }
  if (!state.running || state.paused) return;

  switch (event.code) {
    case "ArrowLeft":
      event.preventDefault();
      movePiece(-1);
      break;
    case "ArrowRight":
      event.preventDefault();
      movePiece(1);
      break;
    case "ArrowDown":
      event.preventDefault();
      dropPiece();
      break;
    case "ArrowUp":
      event.preventDefault();
      attemptRotate();
      break;
    case "Space":
      event.preventDefault();
      hardDrop();
      break;
    case "Enter":
      if (!state.running) startGame();
      break;
    default:
      break;
  }
  drawBoard();
}

function attachTouch() {
  touchControls.forEach((button) => {
    button.addEventListener("click", () => handleAction(button.dataset.action));
  });

  let startX = 0;
  let startY = 0;
  let moved = false;

  canvas.addEventListener(
    "touchstart",
    (event) => {
      event.preventDefault();
      const touch = event.touches[0];
      startX = touch.clientX;
      startY = touch.clientY;
      moved = false;
    },
    { passive: false }
  );

  canvas.addEventListener(
    "touchmove",
    (event) => {
      event.preventDefault();
      const touch = event.touches[0];
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;
      if (Math.abs(dx) > 18 || Math.abs(dy) > 18) {
        moved = true;
      }
    },
    { passive: false }
  );

  canvas.addEventListener("touchend", (event) => {
    const touch = event.changedTouches[0];
    const dx = touch.clientX - startX;
    const dy = touch.clientY - startY;
    if (!moved) {
      handleAction("rotate");
      return;
    }
    if (Math.abs(dx) > Math.abs(dy)) {
      handleAction(dx > 0 ? "right" : "left");
    } else {
      handleAction(dy > 0 ? "down" : "rotate");
    }
  });
}

function bindUI() {
  startBtn.addEventListener("click", startGame);
  pauseBtn.addEventListener("click", pauseGame);
  resetBtn.addEventListener("click", startGame);
  overlayButton.addEventListener("click", () => {
    if (!state.running) {
      startGame();
    } else {
      pauseGame();
    }
  });
  window.addEventListener("keydown", handleKey);
  window.addEventListener("resize", resizeCanvas);
  attachTouch();
}

resetBoard();
resizeCanvas();
updateStats();
showOverlay("Ready", "Press start to play.", "Start");
requestAnimationFrame(update);
bindUI();
