/* Shared final rules and post-game review for every game mode. */
(function () {
  const FIELD_LIMITS = { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 };
  const ROUND_NAMES = ['Opening', 'Middle', 'Last', 'End'];

  function ownColor() {
    return S.gameMode === 'multi' ? (S.playerColor || 'w') : 'w';
  }

  function reviewState() {
    S.reviewRoundStarts ||= {};
    S.reviewOpen = !!S.reviewOpen;
    return S;
  }

  function ensureLogProxy() {
    if (!S || !Array.isArray(S.log) || S._riftReviewProxy && S.log === S._riftReviewProxy) return;
    const target = S.log;
    const proxy = new Proxy(target, {
      get(array, key) {
        if (key === 'push') return (...entries) => {
          const result = Array.prototype.push.apply(array, entries);
          if (['single', 'multi'].includes(S.gameMode) && ['battle', 'roomBattle', 'finished'].includes(S.mode)) {
            for (const entry of entries) {
              if (!entry || entry.prepHidden || /정비|준비 수|시작 칸 배치/.test(entry.quality || '')) continue;
              const before = S._riftReviewPendingBefore || S._riftReviewLastBoard || S.board;
              entry.reviewBefore ||= cloneBoard(before);
              entry.reviewAfter ||= cloneBoard(S.board);
              entry.reviewRound ||= entry.round || S.round || 1;
              S._riftReviewLastBoard = cloneBoard(S.board);
              S._riftReviewPendingBefore = null;
            }
          }
          return result;
        };
        return Reflect.get(array, key, array);
      }
    });
    S._riftReviewProxyTarget = target;
    S._riftReviewProxy = proxy;
    S.log = proxy;
  }

  function fieldCount(board, color, kind) {
    return (board || []).flat().filter(piece => piece && piece.color === color && piece.kind === kind && !piece.ephemeral && !piece.summonedByGate).length;
  }

  function limitFor(piece) {
    if (piece?.kind === 'p' && S.revolutionActive && (!S.revolutionColor || S.revolutionColor === piece.color)) return Infinity;
    return FIELD_LIMITS[piece?.kind] ?? Infinity;
  }

  function placementViolation(board, color) {
    for (const [kind, limit] of Object.entries(FIELD_LIMITS)) {
      const pawnRevolution = kind === 'p' && S.revolutionActive && (!S.revolutionColor || S.revolutionColor === color);
      if (!pawnRevolution && fieldCount(board, color, kind) > limit) return { kind, limit };
    }
    return null;
  }

  function denyPlacement(kind, limit) {
    const label = NAME[kind] || '기물';
    toast(`체스판에는 ${label}을(를) ${limit}개까지만 배치할 수 있습니다.`);
  }

  const previousDeploySelected = deploySelected;
  deploySelected = function (x, y, ...args) {
    const piece = S.white?.find(unit => unit.id === S.selected);
    if (piece && ['prep', 'roomPrep'].includes(S.mode)) {
      const limit = limitFor(piece), count = fieldCount(S.board, piece.color, piece.kind);
      if (count >= limit) { denyPlacement(piece.kind, limit); return false; }
    }
    return previousDeploySelected(x, y, ...args);
  };

  const previousClickSquare = clickSquare;
  clickSquare = function (x, y, ...args) {
    // Trait Free Test is an unrestricted editor; normal match/prep caps remain enforced elsewhere.
    return previousClickSquare(x, y, ...args);
  };

  const previousLocalRoomPrepValid = riftRoomPrepLocallyValid;
  riftRoomPrepLocallyValid = function (...args) {
    return previousLocalRoomPrepValid(...args) && !placementViolation(S.board, S.playerColor || 'w');
  };

  const previousOpenNextRound = openNextRound;
  openNextRound = function (...args) {
    if (S.mode === 'prep') {
      const invalid = placementViolation(S.board, ownColor());
      if (invalid) { denyPlacement(invalid.kind, invalid.limit); return; }
    }
    const beforeMode = S.mode;
    const result = previousOpenNextRound(...args);
    if (beforeMode === 'prep' && S.mode === 'battle') {
      reviewState().reviewRoundStarts[S.round] = cloneBoard(S.board);
      S._riftReviewLastBoard = cloneBoard(S.board);
    }
    return result;
  };

  const previousNewGame = newGame;
  newGame = function (...args) {
    const result = previousNewGame(...args);
    if (S.mode === 'battle' && S.board) {
      reviewState().reviewRoundStarts[S.round || 1] = cloneBoard(S.board);
      S._riftReviewLastBoard = cloneBoard(S.board);
    }
    ensureLogProxy();
    return result;
  };

  // Keep the single-player engine inside the same per-kind roster limits.
  const previousBotPlaceBench = botPlaceBench;
  botPlaceBench = function (...args) {
    if (S.gameMode !== 'single' || S.mode !== 'prep' || !Array.isArray(S.black)) return previousBotPlaceBench(...args);
    const field = S.black.filter(piece => piece.alive && piece.inField && !piece.ephemeral && !piece.summonedByGate);
    const roomByKind = Object.fromEntries(Object.entries(FIELD_LIMITS).map(([kind, limit]) => [kind, Math.max(0, limit - field.filter(unit => unit.kind === kind).length)]));
    const available = S.black.filter(piece => {
      const candidate = piece.alive && !piece.inField && !botCoreId(piece.id) && (piece.id.startsWith('bA') || piece.id.startsWith('bF'));
      if (!candidate) return true;
      if (!roomByKind[piece.kind]) return false;
      roomByKind[piece.kind]--;
      return true;
    });
    const original = S.black;
    S.black = available;
    try { return previousBotPlaceBench(...args); }
    finally { S.black = original; }
  };

  const previousHandleRoomMessage = handleRoomMessage;
  handleRoomMessage = function (message, ...args) {
    const result = previousHandleRoomMessage(message, ...args);
    if (message?.type === 'start' && S.mode === 'roomBattle' && S.board) {
      reviewState().reviewRoundStarts[S.round || message.round || 1] = cloneBoard(S.board);
      S._riftReviewLastBoard = cloneBoard(S.board);
    }
    ensureLogProxy();
    return result;
  };

  const previousApplyLiveMove = applyLiveMove;
  applyLiveMove = function (move, ...args) {
    const track = ['battle', 'roomBattle'].includes(S.mode) && ['single', 'multi'].includes(S.gameMode);
    const before = track && S.board ? cloneBoard(S.board) : null;
    const result = previousApplyLiveMove(move, ...args);
    if (before) {
      S._riftReviewPendingBefore = before;
      S._riftReviewLastBoard = cloneBoard(S.board);
    }
    return result;
  };

  const previousAddLog = addLog;
  addLog = function (...args) {
    const result = previousAddLog(...args);
    const entry = S.log?.[S.log.length - 1];
    if (entry && ['single', 'multi'].includes(S.gameMode) && ['battle', 'roomBattle', 'finished'].includes(S.mode)) {
      const before = S._riftReviewPendingBefore || S._riftReviewLastBoard || S.board;
      entry.reviewBefore = cloneBoard(before);
      entry.reviewAfter = cloneBoard(S.board);
      entry.reviewRound = entry.round || S.round || 1;
      S._riftReviewLastBoard = cloneBoard(S.board);
      S._riftReviewPendingBefore = null;
    }
    return result;
  };

  const previousRenderBoard = renderBoard;
  renderBoard = function (...args) {
    if (!S.reviewOpen || !S.reviewBoard) return previousRenderBoard(...args);
    const liveBoard = S.board;
    S.board = S.reviewBoard;
    try { return previousRenderBoard(...args); }
    finally { S.board = liveBoard; }
  };

  function roundEntries(round) {
    return (S.log || []).filter(entry => entry.round === round && !entry.prepHidden && !/정비|준비 수|시작 칸 배치/.test(entry.quality || ''));
  }

  function currentReviewBoard(round, entries, index) {
    if (entries.length && index >= 0) return entries[index]?.reviewAfter || S.reviewRoundStarts?.[round] || S.board;
    if (entries.length) return entries[0]?.reviewBefore || S.reviewRoundStarts?.[round] || S.board;
    return S.reviewRoundStarts?.[round] || S.board;
  }

  function updateReviewView() {
    const state = reviewState(), round = state.reviewRound || 1, entries = roundEntries(round);
    state.reviewIndex = entries.length ? Math.max(-1, Math.min(entries.length - 1, state.reviewIndex ?? entries.length - 1)) : -1;
    state.reviewBoard = cloneBoard(currentReviewBoard(round, entries, state.reviewIndex));
    const current = entries[state.reviewIndex];
    const desc = document.getElementById('reviewMoveDescription');
    const score = document.getElementById('reviewMoveScore');
    const count = document.getElementById('reviewMoveCount');
    if (desc) desc.textContent = current ? current.move : entries.length ? '라운드 시작 포지션' : '이 라운드에는 기록된 수가 없습니다.';
    if (score) {
      const value = current?.score == null ? null : (S.gameMode === 'multi' ? (S.playerColor === 'b' ? -current.score : current.score) : (S.playerColor === 'b' ? -current.score : current.score));
      score.textContent = value == null ? '' : `엔진 평가 ${value >= 0 ? '+' : ''}${value.toFixed(1)} · ${current.quality || '수 기록'}`;
    }
    if (count) count.textContent = entries.length ? `${state.reviewIndex + 1} / ${entries.length}` : '—';
    document.querySelectorAll('[data-review-round]').forEach(button => {
      const active = Number(button.dataset.reviewRound) === round;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    const back = document.getElementById('reviewBackButton'), forward = document.getElementById('reviewForwardButton');
    if (back) back.disabled = !entries.length || state.reviewIndex <= -1;
    if (forward) forward.disabled = !entries.length || state.reviewIndex >= entries.length - 1;
    renderBoard();
  }

  function openReview(round = S.round || 1) {
    const state = reviewState();
    state.reviewOpen = true;
    state.reviewRound = Math.max(1, Math.min(4, round));
    const entries = roundEntries(state.reviewRound);
    state.reviewIndex = entries.length ? entries.length - 1 : -1;
    const host = document.getElementById('modalHost');
    host.innerHTML = `<div class="overlay rift-review-overlay"><section class="modal rift-review-modal" role="dialog" aria-modal="true" aria-labelledby="riftReviewTitle"><div class="eyebrow">MATCH REVIEW</div><h2 id="riftReviewTitle">리뷰</h2><nav class="rift-review-rounds" aria-label="라운드 선택">${ROUND_NAMES.map((name, index) => `<button type="button" class="btn small" data-review-round="${index + 1}">${name}</button>`).join('')}</nav><div class="rift-review-position"><strong id="reviewMoveDescription"></strong><span id="reviewMoveScore"></span></div><div class="rift-review-controls"><button type="button" class="btn rift-review-arrow" id="reviewBackButton" aria-label="뒤로: 한 수 무르기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg></button><span id="reviewMoveCount"></span><button type="button" class="btn rift-review-arrow" id="reviewForwardButton" aria-label="앞으로: 한 수 넘기기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button></div><button type="button" class="btn full" id="closeReviewButton">리뷰 닫기</button></section></div>`;
    host.querySelectorAll('[data-review-round]').forEach(button => button.addEventListener('click', () => {
      state.reviewRound = Number(button.dataset.reviewRound);
      const selected = roundEntries(state.reviewRound);
      state.reviewIndex = selected.length ? selected.length - 1 : -1;
      updateReviewView();
    }));
    document.getElementById('reviewBackButton').onclick = () => { state.reviewIndex--; updateReviewView(); };
    document.getElementById('reviewForwardButton').onclick = () => { state.reviewIndex++; updateReviewView(); };
    document.getElementById('closeReviewButton').onclick = () => {
      state.reviewOpen = false; state.reviewBoard = null; host.innerHTML = ''; render(); showFinal();
    };
    updateReviewView();
  }

  const previousShowFinal = showFinal;
  showFinal = function (...args) {
    const result = previousShowFinal(...args), modal = document.querySelector('#modalHost .modal');
    if (!modal) return result;
    let reviewButton = modal.querySelector('#reviewButton');
    if (!reviewButton) {
      reviewButton = document.createElement('button'); reviewButton.type = 'button'; reviewButton.id = 'reviewButton';
      reviewButton.className = 'btn primary full';
      const next = modal.querySelector('#newGameButton');
      modal.insertBefore(reviewButton, next || null);
    }
    reviewButton.textContent = '리뷰';
    reviewButton.onclick = () => openReview(S.round || 1);
    if (S.traitSandboxSingleMode) {
      const returnButton = modal.querySelector('#newGameButton');
      if (returnButton) {
        returnButton.textContent = '돌아가기';
        returnButton.onclick = () => document.getElementById('traitSingleExitButton')?.click();
      }
    }
    return result;
  };

  const previousRender = render;
  render = function (...args) {
    reviewState(); ensureLogProxy();
    if (S.mode === 'battle' && S.board && !S.reviewRoundStarts[S.round || 1]) S.reviewRoundStarts[S.round || 1] = cloneBoard(S.board);
    return previousRender(...args);
  };

  /* Pointer-based board dragging for both the sandbox editor and its chess test game. */
  let sandboxDrag = null, suppressSandboxClick = false;
  const boardElement = document.getElementById('board');
  if (boardElement) {
    const cellAt = (x, y) => boardElement.querySelector('[aria-label="' + coord(x, y) + '"]');
    const emptySquares = (piece, from) => S.board.flatMap((row, y) => row.map((target, x) =>
      !target && (x !== from.x || y !== from.y) ? { fx: from.x, fy: from.y, tx: x, ty: y, sandboxRelocate: true } : null
    ).filter(Boolean));
    const paintDragMoves = moves => {
      for (const move of moves) {
        const cell = cellAt(move.tx, move.ty);
        if (cell) cell.classList.add('legal');
      }
    };
    boardElement.addEventListener('pointerdown', event => {
      if (S.mode !== 'sandbox' || S.abilityMode || event.button !== 0) return;
      const cell = event.target.closest('.sq');
      if (!cell) return;
      const from = squareIndex(cell.getAttribute('aria-label'));
      const piece = from && S.board?.[from.y]?.[from.x];
      if (!piece || S.traitTool === 'erase' || S.traitSandboxPlaying && piece.color !== S.side) return;
      if (S.traitPlacement) { S.traitPlacement = null; S.traitTool = 'move'; }
      const moves = S.traitSandboxPlaying
        ? legalMoves(S.board, piece.color, piece.id).filter(move => move.fx === from.x && move.fy === from.y)
        : emptySquares(piece, from);
      sandboxDrag = { pointerId: event.pointerId, from, pieceId: piece.id, startX: event.clientX, startY: event.clientY, moved: false, ghost: null, moves };
      try { boardElement.setPointerCapture(event.pointerId); } catch {}
    }, true);
    document.addEventListener('pointermove', event => {
      const drag = sandboxDrag;
      if (!drag || event.pointerId !== drag.pointerId) return;
      if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 7) {
        const source = cellAt(drag.from.x, drag.from.y);
        const piece = S.board?.[drag.from.y]?.[drag.from.x];
        const art = source?.querySelector('.piece')?.cloneNode(true);
        if (!piece || piece.id !== drag.pieceId || !art) { sandboxDrag = null; return; }
        drag.moved = true;
        S.selected = piece; S.legal = drag.moves;
        source.classList.add('drag-origin', 'selected');
        paintDragMoves(drag.moves);
        art.classList.add('rift-sandbox-drag-ghost');
        art.setAttribute('aria-hidden', 'true');
        document.body.append(art);
        drag.ghost = art;
      }
      if (drag.moved && drag.ghost) {
        event.preventDefault();
        drag.ghost.style.left = event.clientX + 'px';
        drag.ghost.style.top = event.clientY + 'px';
      }
    }, true);
    document.addEventListener('pointerup', event => {
      const drag = sandboxDrag;
      if (!drag || event.pointerId !== drag.pointerId) return;
      sandboxDrag = null;
      if (!drag.moved) return;
      event.preventDefault(); event.stopImmediatePropagation();
      drag.ghost?.remove();
      suppressSandboxClick = true;
      window.setTimeout(() => { suppressSandboxClick = false; }, 220);
      const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('#board .sq');
      const to = target ? squareIndex(target.getAttribute('aria-label')) : null;
      const move = to && drag.moves.find(candidate => candidate.tx === to.x && candidate.ty === to.y);
      if (move?.sandboxRelocate) {
        const piece = S.board[drag.from.y]?.[drag.from.x];
        if (piece?.id === drag.pieceId && !S.board[to.y]?.[to.x]) {
          S.board[drag.from.y][drag.from.x] = null;
          S.board[to.y][to.x] = piece;
          piece.x = to.x; piece.y = to.y; piece.home = { x: to.x, y: to.y };
          writeBack(S.board); S.selected = null; S.legal = [];
        }
        render();
      } else if (move) {
        S.selected = S.board[drag.from.y]?.[drag.from.x] || null;
        S.legal = drag.moves;
        clickSquare(to.x, to.y);
      } else {
        S.selected = S.board[drag.from.y]?.[drag.from.x] || null;
        S.legal = drag.moves;
        render();
      }
    }, true);
    document.addEventListener('pointercancel', event => {
      if (!sandboxDrag || event.pointerId !== sandboxDrag.pointerId) return;
      sandboxDrag.ghost?.remove(); sandboxDrag = null; render();
    }, true);
    boardElement.addEventListener('click', event => {
      if (!suppressSandboxClick) return;
      event.preventDefault(); event.stopImmediatePropagation(); suppressSandboxClick = false;
    }, true);
  }

  const style = document.createElement('style');
  style.textContent = `.rift-review-modal{max-width:620px}.rift-review-rounds{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin:14px 0}.rift-review-rounds .active{background:var(--lime);border-color:var(--lime);color:#1b251b}.rift-review-position{min-height:78px;border:1px solid #3c493f;border-radius:8px;background:#151b18;padding:12px;display:flex;flex-direction:column;justify-content:center;gap:7px}.rift-review-position strong{font-size:16px}.rift-review-position span,.rift-review-controls span{font:12px 'DM Mono',monospace;color:var(--muted)}.rift-review-controls{display:flex;align-items:center;justify-content:center;gap:18px;margin:14px 0 5px}.rift-review-arrow{width:44px;height:40px;padding:7px;display:grid;place-items:center}.rift-review-arrow svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.rift-sandbox-drag-ghost{position:fixed;z-index:1000;width:clamp(34px,9vw,62px);height:clamp(34px,9vw,62px);pointer-events:none;transform:translate(-50%,-50%);display:grid;place-items:center;filter:drop-shadow(0 4px 5px #0009)}.rift-sandbox-drag-ghost img{width:100%;height:100%;object-fit:contain}.trait-lab #board .sq{touch-action:none;user-select:none;-webkit-user-select:none;cursor:grab}.trait-lab #board .sq:active{cursor:grabbing}@media(max-width:760px){.rift-review-modal{padding:18px}.rift-review-rounds{gap:4px}.rift-review-rounds .btn{padding:7px 3px;font-size:11px}}`;
  document.head.append(style);
})();
