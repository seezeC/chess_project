/* Clear, shared implementations for Telekinesis, Idol turns and Paladin sanctuaries. */
(function () {
  const ownerForMode = () => {
    if (S.gameMode === 'multi' && S.mode === 'roomBattle') return S.playerColor;
    if (S.mode === 'sandbox') {
      if (S.traitSandboxPlaying) return S.side;
      const selected = S.selected && typeof S.selected === 'object' ? S.board?.[S.selected.y]?.[S.selected.x] || S.selected : null;
      return selected?.color || S.side;
    }
    return 'w';
  };
  const idolAt = (board, piece) => !!piece && board.flat().some(idol => idol?.kind === 'q' && idol.ability === 'idol' && idol.color === piece.color && Math.max(Math.abs(idol.x - piece.x), Math.abs(idol.y - piece.y)) <= 1);
  const idolFollowups = (board, color, movedId) => {
    const ids = [];
    for (const piece of board.flat()) {
      if (!piece || piece.color !== color || piece.id === movedId || !idolAt(board, piece)) continue;
      if (legalMoves(board, color, piece.id).length) ids.push(piece.id);
    }
    return ids;
  };

  // Idol queens have full queen movement, but they cannot capture.
  const previousPseudo = pseudo;
  pseudo = function (board, x, y) {
    const piece = board?.[y]?.[x], moves = previousPseudo(board, x, y);
    if (piece?.kind !== 'q' || piece.ability !== 'idol') return moves;
    return moves.filter(move => !board?.[move.ty]?.[move.tx] || board[move.ty][move.tx].color === piece.color);
  };
  const previousLegalMoves = legalMoves;
  legalMoves = function (board, color, onlyId = null) {
    return previousLegalMoves(board, color, onlyId).filter(move => {
      const piece = board?.[move.fy]?.[move.fx], target = board?.[move.ty]?.[move.tx];
      return !(piece?.kind === 'q' && piece.ability === 'idol' && target && target.color !== piece.color);
    });
  };
  const previousApplyMove = applyMove;
  applyMove = function (board, move) {
    const piece = board?.[move.fy]?.[move.fx], target = board?.[move.ty]?.[move.tx];
    if (piece?.kind === 'q' && piece.ability === 'idol' && target && target.color !== piece.color) return cloneBoard(board);
    return previousApplyMove(board, move);
  };

  // Paladins can strike enemies trapped in their own sanctuary.
  const previousSanctuaryPath = riftSanctuaryPathClear;
  riftSanctuaryPathClear = function (board, color, move) {
    const piece = board?.[move.fy]?.[move.fx], target = board?.[move.ty]?.[move.tx];
    // Fortify is a stationary strike, so sanctuary movement boundaries do not block it.
    if (move.fortify) return true;
    if (piece?.kind === 'r' && piece.ability === 'paladin' && target && target.color !== color && Math.abs(move.tx - move.fx) + Math.abs(move.ty - move.fy) === 1) return true;
    const startsInSanctuary = riftInSanctuary(board, color, move.fx, move.fy), captures = !!target && target.color !== color || !!move.ep;
    if (startsInSanctuary && captures) return true;
    return previousSanctuaryPath(board, color, move);
  };
  const previousAttacked = attacked;
  attacked = function (board, x, y, byColor) {
    let attackBoard = board;
    const target = board?.[y]?.[x];
    if (target?.kind === 'r' && target.ability === 'paladin' && target.color !== byColor) {
      const trappedAttackers = board.flat().filter(piece => piece?.color === byColor && Math.abs(piece.x - target.x) + Math.abs(piece.y - target.y) === 1);
      if (trappedAttackers.length) {
        attackBoard = cloneBoard(board);
        for (const piece of trappedAttackers) attackBoard[piece.y][piece.x] = null;
      }
    }
    const paladinStrike = attackBoard.flat().some(piece => piece?.color === byColor && piece.kind === 'r' && piece.ability === 'paladin' && Math.abs(piece.x - x) + Math.abs(piece.y - y) === 1);
    return paladinStrike || previousAttacked(attackBoard, x, y, byColor);
  };
  const previousSanctuaryCaptureMoves = legalMoves;
  legalMoves = function (board, color, onlyId = null) {
    return previousSanctuaryCaptureMoves(board, color, onlyId);
  };

  const previousApplyLiveMove = applyLiveMove;
  applyLiveMove = function (move) {
    const before = S.board, mover = before?.[move.fy]?.[move.fx], wasFollowup = S.pendingExtra?.type === 'idol';
    const wasInConcert = !!mover && idolAt(before, mover);
    const result = previousApplyLiveMove(move);
    if (S.mode === 'battle' || S.mode === 'sandbox') {
      if (wasFollowup) S._riftIdolQueue = [];
      else if (wasInConcert) S._riftIdolQueue = idolFollowups(S.board, mover.color, mover.id);
      else S._riftIdolQueue = [];
    }
    return result;
  };

  const previousApplyRoomMove = applyRoomMove;
  applyRoomMove = function (move, side, send, serverExtra = null) {
    if (S.mode !== 'roomBattle' || !send || serverExtra !== null || S.pendingExtra) return previousApplyRoomMove(move, side, send, serverExtra);
    const mover = S.board?.[move.fy]?.[move.fx], wasInConcert = !!mover && idolAt(S.board, mover), beforeStage = S.stageMoves;
    const preview = wasInConcert ? applyMove(S.board, move) : null;
    const followups = preview ? idolFollowups(preview, side, mover.id) : [];
    const previousIncoming = S.riftIncomingExtra;
    if (followups.length) S.riftIncomingExtra = true;
    let result;
    try { result = previousApplyRoomMove(move, side, send, serverExtra); }
    finally { S.riftIncomingExtra = previousIncoming; }
    if (followups.length && S.mode === 'roomBattle') {
      const piece = S.board.flat().find(unit => unit?.id === followups[0]);
      S.side = side; S.pendingExtra = { id: followups[0], ids: followups, type: 'idol' };
      S.selected = piece ? { x: piece.x, y: piece.y } : null; S.legal = piece ? legalMoves(S.board, side, piece.id) : [];
      S.stageMoves = beforeStage; S.statusText = '아이돌 콘서트 · 영역 안의 다른 기물 하나를 추가로 움직이세요.';
    }
    return result;
  };

  const previousCompletePlayerTurn = completePlayerTurn;
  completePlayerTurn = function (...args) {
    if (S.mode === 'battle' && S._riftIdolQueue?.length) {
      const ids = idolFollowups(S.board, 'w', S._riftLastMoverId);
      S._riftIdolQueue = ids;
      if (ids.length) {
        const piece = S.board.flat().find(unit => unit?.id === ids[0]);
        S.pendingExtra = { id: ids[0], ids, type: 'idol' };
        S.selected = piece ? { x: piece.x, y: piece.y } : null;
        S.legal = piece ? legalMoves(S.board, 'w', piece.id) : [];
        S.statusText = '아이돌 콘서트 · 영역 안의 다른 기물 하나를 추가로 움직이세요.';
        render();
        return;
      }
      S._riftIdolQueue = [];
    }
    return previousCompletePlayerTurn(...args);
  };

  function queenTelekinesisOptions(board, queen, target) {
    const dx = target.x - queen.x, dy = target.y - queen.y;
    if ((!dx && !dy) || (dx && dy && Math.abs(dx) !== Math.abs(dy))) return [];
    const sx = Math.sign(dx), sy = Math.sign(dy), options = [];
    const pullX = queen.x + sx, pullY = queen.y + sy;
    if (inside(pullX, pullY) && !board[pullY][pullX]) options.push({ x: pullX, y: pullY, slide: 'pull' });
    const pushed = cloneBoard(board), movedTarget = pushed[target.y][target.x];
    if (pushTelekinesisToEnd(pushed, movedTarget, sx, sy)) options.push({ x: movedTarget.x, y: movedTarget.y, slide: 'push' });
    return options;
  }

  function pushTelekinesisOne(board, x, y, dx, dy) {
    if (!inside(x, y)) return false;
    const piece = board[y]?.[x];
    if (!piece) return true;
    if (piece.kind === 'decoy' || piece.fusionProtected) return false;
    const nextX = x + dx, nextY = y + dy;
    if (!pushTelekinesisOne(board, nextX, nextY, dx, dy)) return false;
    board[y][x] = null;
    piece.x = nextX; piece.y = nextY; piece.hasMoved = true;
    board[nextY][nextX] = piece;
    return true;
  }

  function pushTelekinesisToEnd(board, target, dx, dy) {
    if (!target || (!dx && !dy)) return false;
    let moved = false;
    while (inside(target.x + dx, target.y + dy)) {
      if (!pushTelekinesisOne(board, target.x + dx, target.y + dy, dx, dy)) break;
      board[target.y][target.x] = null;
      target.x += dx; target.y += dy; target.hasMoved = true;
      board[target.y][target.x] = target;
      moved = true;
    }
    return moved;
  }

  function applyTelekinesis(board, queen, targetX, targetY, toX, toY, slide) {
    const target = board[targetY]?.[targetX];
    if (!queen || !target || !inside(toX, toY)) return false;
    if (slide === 'pull') {
      const dx = Math.sign(targetX - queen.x), dy = Math.sign(targetY - queen.y);
      if ((!dx && !dy) || (dx && dy && Math.abs(targetX - queen.x) !== Math.abs(targetY - queen.y)) ||
        toX !== queen.x + dx || toY !== queen.y + dy || board[toY]?.[toX]) return false;
      board[targetY][targetX] = null;
      target.x = toX; target.y = toY; target.hasMoved = true; board[toY][toX] = target;
      return true;
    }
    const dx = Math.sign(toX - targetX), dy = Math.sign(toY - targetY);
    if ((!dx && !dy) || (dx && dy && Math.abs(toX - targetX) !== Math.abs(toY - targetY))) return false;
    const next = cloneBoard(board), movedTarget = next[targetY]?.[targetX];
    if (!movedTarget || !pushTelekinesisToEnd(next, movedTarget, dx, dy) || movedTarget.x !== toX || movedTarget.y !== toY) return false;
    for (let row = 0; row < 8; row++) board[row] = next[row];
    board.ep = next.ep;
    return true;
  }

  function telekinesisTargetSquares(queen) {
    return queenRaySquares(S.board, queen.x, queen.y, false)
      .filter(square => square.p && square.p.color !== queen.color && square.p.kind !== 'k' && square.p.kind !== 'decoy' && !square.p.fusionProtected)
      .map(square => ({ tx: square.x, ty: square.y, ability: 'telekinesis-target' }));
  }

  const previousBeginAbility = beginAbility;
  beginAbility = function () {
    const owner = ownerForMode();
    if (!['battle', 'roomBattle', 'sandbox'].includes(S.mode) || S.mode !== 'sandbox' && S.side !== owner || S.mode === 'sandbox' && S.traitSandboxPlaying && S.side !== owner || !S.selected || typeof S.selected !== 'object') return previousBeginAbility();
    const piece = S.board?.[S.selected.y]?.[S.selected.x];
    if (piece?.kind !== 'q' || piece.ability !== 'abduct') return previousBeginAbility();
    S.abilityMode = { type: 'telekinesis-target', queenId: piece.id };
    S.legal = telekinesisTargetSquares(piece);
    S.statusText = S.legal.length ? '퀸 행마법 안의 적 기물을 선택하세요.' : '염동력으로 움직일 수 있는 적 기물이 없습니다.';
    render();
  };

  const previousCancelAbility = cancelAbility;
  cancelAbility = function () {
    S.abilityMode = null; S.legal = []; S.statusText = '특수 능력을 취소했습니다.'; render();
  };

  function finishTelekinesis(x, y) {
    const mode = S.abilityMode;
    if (mode.type === 'telekinesis-target') {
      const queen = S.board.flat().find(piece => piece?.id === mode.queenId), target = S.board[y]?.[x];
      if (!queen || !target || !S.legal.some(move => move.tx === x && move.ty === y)) return;
      const options = queenTelekinesisOptions(S.board, queen, target), pullOption = options.find(option => option.slide === 'pull');
      S.abilityMode = { type: 'telekinesis-destination', queenId: queen.id, targetId: target.id, pullOption };
      S.legal = options.filter(option => option.slide === 'push').map(option => ({ tx: option.x, ty: option.y, slide: option.slide, ability: 'telekinesis-destination' }));
      S.statusText = '당기기는 자동으로 퀸 바로 앞 칸에 놓입니다. 밀치려면 표시된 끝 칸을 선택하세요.'; render(); return;
    }
    const option = S.legal.find(move => move.tx === x && move.ty === y);
    if (!option) return;
    const queen = S.board.flat().find(piece => piece?.id === mode.queenId), target = S.board.flat().find(piece => piece?.id === mode.targetId);
    if (!queen || !target) return;
    const sanctuaryBoard = cloneBoard(S.board); sanctuaryBoard[y][x] = null;
    if (!riftSanctuaryPathClear(sanctuaryBoard, target.color, { fx: target.x, fy: target.y, tx: x, ty: y })) { riftPlayRejectedActionBeep(); return; }
    if (S.mode === 'roomBattle' && S.gameMode === 'multi') {
      roomSend({ type: 'ability', action: 'abduct', x: queen.x, y: queen.y, targetX: target.x, targetY: target.y, toX: x, toY: y });
      S.abilityMode = null; S.legal = []; S.selected = null; S.statusText = '염동력 사용을 확인하고 있습니다.'; render(); return;
    }
    const next = cloneBoard(S.board);
    if (!applyTelekinesis(next, queen, target.x, target.y, x, y, option.slide)) { riftPlayRejectedActionBeep(); return; }
    if (inCheck(next, queen.color)) { riftPlayRejectedActionBeep(); return; }
    const from = coord(target.x, target.y), to = coord(x, y);
    S.board = next; writeBack(S.board); S.halfmoveClock = 0; S.lastMove = { fx: queen.x, fy: queen.y, tx: x, ty: y };
    addLog(`염동력자 ${from}→${to} (${option.slide === 'pull' ? '당김' : '밀기'})`, queen.color, '특수 능력', false, staticEval(S.board), 0);
    S.abilityMode = null; S.legal = []; S.selected = null;
    if (S.mode === 'sandbox') { S.side = queen.color === 'w' ? 'b' : 'w'; riftEndTurn(S.board, queen.color); render(); }
    else { completePlayerTurn(); }
  }

  function finishTelekinesisPull() {
    const mode = S.abilityMode, pull = mode?.pullOption;
    if (mode?.type !== 'telekinesis-destination' || !pull) return;
    S.legal.push({ tx: pull.x, ty: pull.y, slide: 'pull', ability: 'telekinesis-destination' });
    finishTelekinesis(pull.x, pull.y);
  }

  const previousClickSquare = clickSquare;
  clickSquare = function (x, y) {
    if (S.abilityMode?.type === 'telekinesis-target' || S.abilityMode?.type === 'telekinesis-destination') { finishTelekinesis(x, y); return; }
    if (S.mode === 'sandbox') {
      const ids = S._riftIdolQueue || [], target = S.board?.[y]?.[x];
      if (S._riftIdolExtraAction) {
        const selected = S.selected && typeof S.selected === 'object' ? S.board?.[S.selected.y]?.[S.selected.x] : null;
        if (selected && ids.includes(selected.id)) {
          const move = S.legal.find(candidate => candidate.tx === x && candidate.ty === y);
          if (move) {
            const side = S.side; S.board = applyMove(S.board, move); writeBack(S.board);
            S._riftIdolExtraAction = false; S._riftIdolQueue = []; S.selected = null; S.legal = []; S.side = side === 'w' ? 'b' : 'w';
            const won = riftEndTurn(S.board, side); writeBack(S.board); if (won) riftDeclareTraitWin(side, '진정한 왕이 15턴을 생존했습니다.'); render(); return;
          }
        }
        if (target && ids.includes(target.id)) { S.selected = target; S.legal = legalMoves(S.board, S.side, target.id); render(); }
        return;
      }
      const selected = S.selected && typeof S.selected === 'object' ? S.board?.[S.selected.y]?.[S.selected.x] : null;
      const move = selected && S.legal?.find(candidate => candidate.tx === x && candidate.ty === y);
      const wasInConcert = !!move && idolAt(S.board, selected), side = S.side;
      const result = riftClickSquareBeforeGrandTraits(x, y);
      if (move && S.side !== side) {
        const followups = wasInConcert ? idolFollowups(S.board, side, selected.id) : [];
        if (followups.length) {
          const piece = S.board.flat().find(unit => unit?.id === followups[0]);
          S._riftIdolQueue = followups; S._riftIdolExtraAction = true; S.side = side;
          S.selected = piece || null; S.legal = piece ? legalMoves(S.board, side, piece.id) : [];
          S.statusText = '아이돌 콘서트 · 영역 안의 다른 기물 하나를 추가로 움직이세요.'; render(); return result;
        }
        S._riftIdolQueue = []; S._riftIdolExtraAction = false;
        const won = riftEndTurn(S.board, side); writeBack(S.board); if (won) riftDeclareTraitWin(side, '진정한 왕이 15턴을 생존했습니다.'); render();
      }
      return result;
    }
    return previousClickSquare(x, y);
  };

  const previousRenderAbilityAction = renderAbilityAction;
  renderAbilityAction = function () {
    const button = $('abilityActionBtn'), roomBattle = S.gameMode === 'multi' && S.mode === 'roomBattle', owner = ownerForMode(), sandbox = S.mode === 'sandbox';
    if (!button) return;
    const staleTelekinesisCancel = $('telekinesisCancelBtn');
    if (staleTelekinesisCancel && !(S.abilityMode?.type === 'telekinesis-destination' && S.abilityMode.pullOption)) staleTelekinesisCancel.style.display = 'none';
    if (sandbox && S._riftIdolExtraAction) {
      button.style.display = 'inline-block'; button.textContent = '아이돌 추가 행동 건너뛰기';
      button.onclick = () => { const side = S.side; S._riftIdolExtraAction = false; S._riftIdolQueue = []; S.selected = null; S.legal = []; S.side = side === 'w' ? 'b' : 'w'; const won = riftEndTurn(S.board, side); writeBack(S.board); if (won) riftDeclareTraitWin(side, '진정한 왕이 15턴을 생존했습니다.'); render(); };
      return;
    }
    if (S.pendingExtra?.type === 'idol' && S.side === owner) {
      button.style.display = 'inline-block'; button.textContent = '아이돌 추가 행동 건너뛰기';
      button.onclick = () => {
        if (roomBattle) { roomSend({ type: 'idol-finish' }); S.statusText = '아이돌 추가 행동을 마치는 중입니다.'; render(); }
        else { S._riftIdolQueue = []; S.pendingExtra = null; S.selected = null; S.legal = []; completePlayerTurn(); }
      };
      return;
    }
    if (!['battle', 'roomBattle', 'sandbox'].includes(S.mode) || S.mode !== 'sandbox' && S.side !== owner || sandbox && S.traitSandboxPlaying && S.side !== owner || !S.selected || typeof S.selected !== 'object') { if (sandbox) previousRenderAbilityAction(); else button.style.display = 'none'; return; }
    const telekinesisCancel = $('telekinesisCancelBtn');
    if (S.abilityMode?.type === 'telekinesis-destination' && S.abilityMode.pullOption) {
      button.style.display = 'inline-block'; button.textContent = '염동력 당기기'; button.onclick = finishTelekinesisPull;
      if (telekinesisCancel) { telekinesisCancel.style.display = 'inline-block'; telekinesisCancel.onclick = cancelAbility; }
      else {
        const cancel = document.createElement('button'); cancel.type = 'button'; cancel.id = 'telekinesisCancelBtn'; cancel.className = button.className; cancel.textContent = '취소'; cancel.onclick = cancelAbility;
        cancel.style.marginLeft = '6px'; button.insertAdjacentElement('afterend', cancel);
      }
      return;
    }
    if (telekinesisCancel) telekinesisCancel.style.display = 'none';
    if (S.abilityMode?.type?.startsWith('telekinesis')) { button.style.display = 'inline-block'; button.textContent = '염동력 취소'; button.onclick = cancelAbility; return; }
    const piece = S.board?.[S.selected.y]?.[S.selected.x];
    if (piece?.kind === 'q' && piece.ability === 'abduct') { button.style.display = 'inline-block'; button.textContent = '염동력'; button.onclick = beginAbility; return; }
    previousRenderAbilityAction();
  };
  const previousRender = render;
  render = function (...args) {
    const result = previousRender(...args);
    renderAbilityAction();
    if (S.traitSandboxSingleMode) {
      document.body.classList.remove('trait-lab');
      const panel = $('traitLabPanel');
      panel?.classList.add('trait-single-mode');
      if (panel) panel.querySelector('.trait-lab-head strong').textContent = '특성 자유 테스트 · 싱글 플레이';
      const back = $('traitSingleExitButton');
      if (back) back.hidden = false;
      $('traitSinglePlayButton')?.setAttribute('hidden', '');
      $('evalLocked').style.display = 'none';
      $('evalDetail').style.display = 'block';
      $('streakPanel').style.display = 'none';
      if (S.mode === 'battle' && S.round === 1) {
        $('stageLabel').textContent = 'Opening - Lv 1';
        $('boardSub').textContent = `자유 테스트 배치 · 엔진 약 ${difficultyElo(S.difficulty)} Elo · 8수`;
      }
      refreshEval();
    } else if (S.mode === 'sandbox') {
      const panel = $('traitLabPanel');
      panel?.classList.remove('trait-single-mode');
      if (panel) panel.querySelector('.trait-lab-head strong').textContent = '특성 자유 테스트';
      if ($('traitSingleExitButton')) $('traitSingleExitButton').hidden = true;
      if ($('traitSinglePlayButton')) $('traitSinglePlayButton').hidden = false;
    }
    return result;
  };

  let traitSandboxReturnState = null;
  function copySandboxSnapshot() {
    return {
      ...S, board: cloneBoard(S.board), white: S.white.map(copyPiece), black: S.black.map(copyPiece),
      log: S.log.map(entry => ({ ...entry })), offers: S.offers.map(offer => ({ ...offer })),
      purchased: { ...S.purchased }, positionCounts: { ...S.positionCounts },
      legal: (S.legal || []).map(move => ({ ...move })),
      selected: S.selected && typeof S.selected === 'object' ? { ...S.selected } : S.selected,
      traitPlacement: S.traitPlacement ? { ...S.traitPlacement } : null,
      prepMoveUndo: [], pendingAbilityUnits: [...(S.pendingAbilityUnits || [])],
      _riftIdolQueue: [...(S._riftIdolQueue || [])]
    };
  }

  function traitSandboxSingleReturn() {
    if (!traitSandboxReturnState) return;
    const snapshot = traitSandboxReturnState;
    traitSandboxReturnState = null;
    S = Object.assign(initialState(), snapshot);
    S.traitSandboxSingleMode = false;
    $('modalHost').innerHTML = '';
    document.body.classList.remove('trait-single-mode');
    document.body.classList.add('trait-lab');
    const panel = $('traitLabPanel');
    panel?.classList.remove('trait-single-mode');
    if (panel) panel.querySelector('.trait-lab-head strong').textContent = '특성 자유 테스트';
    if ($('traitSingleExitButton')) $('traitSingleExitButton').hidden = true;
    if ($('traitSinglePlayButton')) $('traitSinglePlayButton').hidden = false;
    render();
  }

  function traitSandboxSingleStart() {
    if (S.mode !== 'sandbox' || S.traitSandboxPlaying || !S.board) return;
    traitSandboxReturnState = copySandboxSnapshot();
    const board = cloneBoard(S.board), white = S.white.map(copyPiece), black = S.black.map(copyPiece);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const piece = board[y][x];
      if (!piece) continue;
      piece.home = { x, y };
      const roster = (piece.color === 'w' ? white : black).find(unit => unit.id === piece.id);
      if (roster) Object.assign(roster, copyPiece(piece), { alive: true, inField: true });
    }
    S = initialState();
    S.gameMode = 'single'; S.mode = 'battle'; S.round = 1; S.level = 1; S.difficulty = 'normal';
    S.playerColor = Math.random() < .5 ? 'w' : 'b'; S.side = 'w'; S.formation = 'custom';
    S.board = board; S.white = white; S.black = black; S.stageMoves = 0; S.positionCounts = {};
    S.traitSandboxSingleMode = true; S._riftIdolQueue = []; S.pendingExtra = null; S.abilityMode = null;
    freshOffers(); recordPosition(); $('modalHost').innerHTML = '';
    document.body.classList.remove('start-screen', 'trait-lab');
    document.body.classList.add('trait-single-mode');
    const panel = $('traitLabPanel');
    panel?.classList.add('trait-single-mode');
    const back = $('traitSingleExitButton');
    if (back) back.hidden = false;
    if (panel) panel.querySelector('.trait-lab-head strong').textContent = '특성 자유 테스트 · 싱글 플레이';
    render();
  }

  const traitSandboxStyle = document.createElement('style');
  traitSandboxStyle.textContent = '.trait-lab-panel.trait-single-mode .trait-lab-controls,.trait-lab-panel.trait-single-mode #traitLabBench,.trait-lab-panel.trait-single-mode #traitLabExit{display:none!important}.trait-lab-panel.trait-single-mode #traitSingleExitButton{display:inline-flex;align-items:center;justify-content:center;min-width:38px;font-size:22px;line-height:1}.trait-lab-panel #traitSingleExitButton{display:none}.trait-lab-panel.trait-single-mode #traitSingleExitButton{display:inline-flex}';
  document.head.append(traitSandboxStyle);

  function installTraitSandboxControls() {
    const panel = $('traitLabPanel'), controls = panel?.querySelector('.trait-lab-controls'), gameButton = $('traitGameToggle');
    if (!panel || !controls || !gameButton) return;
    if (!$('traitSinglePlayButton')) {
      const single = document.createElement('button');
      single.type = 'button'; single.className = 'btn'; single.id = 'traitSinglePlayButton'; single.textContent = '싱글 플레이';
      single.onclick = traitSandboxSingleStart; gameButton.insertAdjacentElement('afterend', single);
    }
    const head = panel.querySelector('.trait-lab-head');
    if (!$('traitSingleExitButton') && head) {
      const back = document.createElement('button');
      back.type = 'button'; back.className = 'btn small ghost'; back.id = 'traitSingleExitButton'; back.textContent = '×';
      back.setAttribute('aria-label', '싱글 플레이를 닫고 직전 배치로 돌아가기'); back.hidden = true;
      back.onclick = traitSandboxSingleReturn; head.append(back);
    }
  }

  const previousTraitSandboxBuild = traitBuildSandbox;
  traitBuildSandbox = function (...args) {
    const result = previousTraitSandboxBuild(...args);
    installTraitSandboxControls();
    return result;
  };
  const previousTraitStartMenu = showStartMenu;
  showStartMenu = function (...args) {
    const result = previousTraitStartMenu(...args);
    const button = $('traitLabStartButton');
    if (button) button.onclick = traitBuildSandbox;
    return result;
  };
  if ($('traitLabStartButton')) $('traitLabStartButton').onclick = traitBuildSandbox;

  const previousTraitSingleRenderLog = renderLog;
  renderLog = function (...args) {
    if (!S.traitSandboxSingleMode) return previousTraitSingleRenderLog(...args);
    const el = $('moveLog'), review = S.mode === 'finished';
    $('logCount').textContent = S.log.length + ' 수';
    if (!S.log.length) { el.innerHTML = '<div class="empty-note">첫 수를 기다리는 중</div>'; return; }
    el.innerHTML = S.log.slice().reverse().map(entry => {
      const label = review ? `${entry.quality || '—'}${entry.regret != null ? ` · −${entry.regret.toFixed(1)}` : ''}` : entry.color === 'w' ? '내 수' : '엔진';
      const score = entry.score == null ? '' : S.playerColor === 'b' ? -entry.score : entry.score;
      const scoreText = entry.score == null ? '' : `<small class="review-score">엔진 평가 ${score >= 0 ? '+' : ''}${score.toFixed(1)}</small>`;
      return `<div class="log-item"><time>R${entry.round}</time><span>${entry.move}${scoreText}</span><b class="${review && entry.bad ? 'bad' : ''}">${label}</b></div>`;
    }).join('');
  };

  // Keep the multi-room echo in sync with the server's validated push/pull result.
  riftApplyRoomAbility = function (message) {
    const { side, action, x, y, targetX, targetY, toX, toY, decoyId } = message, board = S.board;
    const source = board?.[y]?.[x];
    if (!source || source.color !== side) return;
    if (action === 'summon') {
      for (const row of board) for (let col = 0; col < 8; col++) if (row[col]?.color === side && row[col]?.kind === 'decoy') row[col] = null;
      board[targetY][targetX] = unit(decoyId || `decoy_${Math.random().toString(36).slice(2, 10)}`, side, 'decoy', targetX, targetY, { star: 1, hp: 1, maxHp: 1, isRoyal: false, isCore: false, inField: true, hasMoved: true });
    } else if (action === 'abduct') {
      const queen = board[y][x], target = board[targetY]?.[targetX];
      if (!queen || !target) return;
      const option = queenTelekinesisOptions(board, queen, target).find(move => move.x === toX && move.y === toY);
      if (!option || !applyTelekinesis(board, queen, targetX, targetY, toX, toY, option.slide)) return;
    }
    writeBack(board);
    board.ep = null; S.halfmoveClock = 0;
    S.lastMove = { fx: x, fy: y, tx: action === 'abduct' ? toX : targetX, ty: action === 'abduct' ? toY : targetY };
    S.log.push({ round: S.round, turn: S.stageMoves + 1, move: action === 'summon' ? `♔ 분신 소환 ${coord(targetX, targetY)}` : `염동력자 ${coord(targetX, targetY)}→${coord(toX, toY)}`, color: side, quality: '특수 능력', bad: false, score: staticEval(board), regret: 0 });
    S.stageMoves += side === 'b' ? 1 : 0; S.side = message.nextSide || (side === 'w' ? 'b' : 'w'); S.pendingExtra = null; S.abilityMode = null; S.selected = null; S.legal = [];
    if (message.clocks) resetRoundClocks(message.clocks);
    recordPosition(); S.statusText = side === S.playerColor ? '특수 능력을 사용했습니다.' : '상대가 특수 능력을 사용했습니다.'; render();
  };

  for (const option of ABILITY_OPTIONS.q || []) if (option[0] === 'abduct') option[2] = '퀸 행마법이 닿는 적 기물을 선택해 상하좌우 또는 앞쪽 대각선의 인접한 칸으로 당기거나, 밀치면 그 선 위의 기물들이 보드 끝 또는 더 이상 밀 수 없는 곳까지 함께 밀려납니다.';
  for (const option of ABILITY_OPTIONS.q || []) if (option[0] === 'idol') option[2] = '퀸처럼 움직이지만 기물을 잡을 수 없습니다. 콘서트 영역에 있는 기물을 움직이면, 그 기물은 다시 움직이지 못하고 영역 안의 다른 기물 하나를 추가로 움직일 수 있습니다. 추가 행동으로 영역 밖 기물은 움직일 수 없습니다.';
  for (const option of ABILITY_OPTIONS.r || []) if (option[0] === 'paladin') option[2] = '상하좌우 한 칸 성역에 갇힌 적은 기물을 잡아야 나갈 수 있습니다. 성기사는 성역의 적을 타격하거나 잡을 수 있으며, 성기사도 일반 행마법에 따른 적의 공격으로 잡힙니다.';
  for (const option of ABILITY_OPTIONS.r || []) if (option[0] === 'fortify') option[2] = '룩이 1행 또는 8행에 있으면 같은 열의 첫 적을, a열 또는 h열에 있으면 같은 행의 첫 적을 제자리에서 공격합니다.';

  // Only the Zombie King keeps two capture points. Every other unit is one-hit.
  function normalizePieceHitCount(piece) {
    if (!piece) return;
    if (piece.kind === 'k' && piece.ability === 'zombie') {
      const hasZombieHealth = piece.maxHp === 2 && Number.isInteger(piece.hp);
      piece.maxHp = 2;
      piece.hp = piece.alive === false ? 0 : hasZombieHealth ? Math.max(1, Math.min(2, piece.hp)) : 2;
    } else {
      piece.hp = 1; piece.maxHp = 1;
    }
    if (piece.rider) normalizePieceHitCount(piece.rider);
  }
  function normalizeBoardHitCounts(board) {
    if (!Array.isArray(board)) return board;
    for (const row of board) for (const piece of row || []) normalizePieceHitCount(piece);
    return board;
  }
  function normalizeStateHitCounts() {
    for (const piece of (S.white || []).concat(S.black || [])) normalizePieceHitCount(piece);
    for (const id of S.pendingAbilityUnits || []) normalizePieceHitCount(S.white?.find(piece => piece.id === id));
    normalizeBoardHitCounts(S.board);
  }
  function survivorGold(board, color) {
    const count = (board || []).flat().reduce((sum, piece) => {
      if (!piece || piece.color !== color || piece.star !== 2 || piece.kind === 'decoy' || piece.ephemeral) return sum;
      return sum + 1 + (piece.rider?.star === 2 ? 1 : 0);
    }, 0);
    return count * 2;
  }

  const riftUnitBeforeSingleHit = unit;
  unit = function (...args) {
    const piece = riftUnitBeforeSingleHit(...args);
    normalizePieceHitCount(piece);
    return piece;
  };

  const riftApplyMoveBeforeSingleHit = applyMove;
  applyMove = function (board, move) {
    normalizeBoardHitCounts(board);
    const next = riftApplyMoveBeforeSingleHit(board, move);
    return normalizeBoardHitCounts(next);
  };

  const riftApplyLiveMoveBeforeSingleHit = applyLiveMove;
  applyLiveMove = function (move, ...args) {
    normalizeStateHitCounts();
    const result = riftApplyLiveMoveBeforeSingleHit(move, ...args);
    normalizeStateHitCounts();
    return result;
  };

  const riftInCheckBeforeSingleHit = inCheck;
  inCheck = function (board, color) {
    normalizeBoardHitCounts(board);
    return riftInCheckBeforeSingleHit(board, color);
  };

  const riftLegalMovesBeforeZombieKing = legalMoves;
  legalMoves = function (board, color, unitId) {
    normalizeBoardHitCounts(board);
    return riftLegalMovesBeforeZombieKing(board, color, unitId);
  };

  const riftStaticEvalBeforeSingleHit = staticEval;
  staticEval = function (board) {
    normalizeBoardHitCounts(board);
    return riftStaticEvalBeforeSingleHit(board);
  };

  const riftStrikeBeforeSingleHit = riftStrike;
  riftStrike = function (board, x, y, color) {
    normalizeBoardHitCounts(board);
    const target = board?.[y]?.[x];
    if (target?.kind === 'k' && target.ability === 'zombie' && target.color !== color && target.hp > 1) {
      target.hp--;
      return;
    }
    return riftStrikeBeforeSingleHit(board, x, y, color);
  };

  const riftRenderBeforeSingleHit = render;
  render = function (...args) {
    normalizeStateHitCounts();
    const result = riftRenderBeforeSingleHit(...args);
    document.querySelectorAll('.hp').forEach(node => {
      const cell = node.closest('.sq'), square = cell && squareIndex(cell.getAttribute('aria-label'));
      const piece = square && S.board?.[square.y]?.[square.x];
      if (piece?.kind === 'k' && piece.ability === 'zombie') node.textContent = `${piece.hp}/2`;
      else node.remove();
    });
    const report = $('unitReport');
    if (report) report.innerHTML = report.innerHTML.replace(/·\s*목숨[^<·]*/g, '');
    document.querySelectorAll('.unit-chip[title]').forEach(node => {
      const piece = (S.white || []).concat(S.black || []).find(unit => unit.id === node.dataset.unitId);
      if (!(piece?.kind === 'k' && piece.ability === 'zombie')) node.title = node.title.replace(/\s*·\s*\d+\/\d+\s*목숨/g, '');
    });
    const eraseButton = $('traitEraseMode');
    if (eraseButton) {
      const active = S.mode === 'sandbox' && !S.traitSandboxPlaying && S.traitTool === 'erase';
      eraseButton.classList.toggle('active', active);
      eraseButton.setAttribute('aria-pressed', String(active));
    }
    return result;
  };

  for (const option of ABILITY_OPTIONS.k || []) if (option[0] === 'zombie') option[2] = '좀비 킹은 기본 체력 2를 가집니다. 두 번의 공격을 받아야 잡힙니다.';
  for (const option of ABILITY_OPTIONS.q || []) if (option[0] === 'goddess') option[2] = '처음에는 최대 3칸 이동합니다. 10번의 자기 차례를 살아남으면 누구에게도 잡히지 않습니다.';

  const riftSettleBotBeforeSurvivorGold = settleBotRound;
  settleBotRound = function (outcome) {
    const result = riftSettleBotBeforeSurvivorGold(outcome);
    const bonus = S._riftRoundSurvivors?.b || 0;
    if (bonus) {
      S.botGold += bonus;
      S.botSettlement.survivorBonus = bonus;
      S.botSettlement.total += bonus;
    }
    return result;
  };

  const riftEndRoundBeforeSurvivorGold = endRound;
  endRound = function (...args) {
    const wasSingleBattle = S.gameMode === 'single' && S.mode === 'battle';
    if (wasSingleBattle) S._riftRoundSurvivors = { w: survivorGold(S.board, 'w'), b: survivorGold(S.board, 'b') };
    const result = riftEndRoundBeforeSurvivorGold(...args);
    if (wasSingleBattle && S.mode === 'prep') {
      const bonus = S._riftRoundSurvivors?.w || 0;
      if (bonus) {
        S.gold += bonus;
        S.settlement.survivorBonus = bonus;
        S.settlement.total += bonus;
        S.statusText = '정비 골드 +' + S.settlement.total + 'G · 2성 생존 보너스 +' + bonus + 'G';
      }
    }
    S._riftRoundSurvivors = null;
    if (wasSingleBattle && S.mode === 'prep') render();
    return result;
  };

  for (const option of ABILITY_OPTIONS.q || []) if (option[0] === 'abduct') option[2] = '퀸 행마법에 해당되는 적 기물을 고른 뒤, 당기기는 자동으로 퀸 바로 앞 칸에 놓입니다. 밀치기는 선택한 방향으로 보드 끝이나 막힌 칸까지 밀어냅니다.';

  let lastIllegalSoundAt = 0;
  riftPlayRejectedActionBeep = function () {
    const now = Date.now();
    if (now - lastIllegalSoundAt < 180) return;
    lastIllegalSoundAt = now;
    playChessComSound('illegal');
  };

  const previousClickSquareForIllegalSound = clickSquare;
  clickSquare = function (x, y, ...args) {
    const target = S.board?.[y]?.[x];
    const selected = S.selected && typeof S.selected === 'object'
      ? S.selected
      : S.board?.flat().find(piece => piece?.id === S.selected);
    const hasMove = selected && (S.legal || []).some(move => move.tx === x && move.ty === y);
    const isMovePhase = ['battle', 'roomBattle', 'sandbox'].includes(S.mode);
    const rejectedMove = isMovePhase && !!selected && !hasMove && (!target || target.color !== selected.color) && (x !== selected.x || y !== selected.y) && !S.abilityMode;
    const abilityType = S.abilityMode?.type;
    const rejectedAbilityTarget = !!abilityType && !(S.legal || []).some(move => move.tx === x && move.ty === y);
    const result = previousClickSquareForIllegalSound(x, y, ...args);
    if (rejectedMove || rejectedAbilityTarget && S.abilityMode?.type === abilityType) riftPlayRejectedActionBeep();
    return result;
  };
})();
