// Shared maintenance rules and multiplayer campaign flow.
let riftPrepLeadMovesUsed = 0;
let riftPrepStartUnits = null;
let riftPrepStartLogLength = 0;
let riftRoomMaintenance = false;
let riftRoomBattleOpening = null;
let riftRoomPrepDeadline = null;
let riftRoomPrepTimedOut = false;
let riftRoomPrepTimeoutRetry = 0;
let riftRoomRoundEarned = 0;
let riftRoomGoodStreak = 0;

function riftCapturePrepStart() {
  riftPrepStartUnits = new Map();
  for (const piece of S.white.concat(S.black)) {
    if (!piece?.alive) continue;
    riftPrepStartUnits.set(piece.id, {
      inField: !!piece.inField,
      x: piece.inField ? piece.x : piece.home?.x ?? piece.x,
      y: piece.inField ? piece.y : piece.home?.y ?? piece.y,
      home: { ...(piece.home || { x: piece.x, y: piece.y }) }
    });
  }
  riftPrepStartLogLength = S.log.length;
  riftPrepLeadMovesUsed = 0;
  S.preMovesRemaining = S.level;
  S.prepMoveUndo = [];
}

function riftRebuildPrepBoard() {
  for(const piece of S.white.concat(S.black))if(piece){piece.magnetLinks=[];piece.magnetUsed=false;}
  const wasResetting = S.maintenanceReset;
  S.maintenanceReset = true;
  try { S.board = makeBoard(); }
  finally { S.maintenanceReset = wasResetting; }
  return S.board;
}

function riftCaptureRoomBattleOpening() {
  riftRoomBattleOpening = new Map();
  for (const piece of S.board?.flat() || []) if (piece) riftRoomBattleOpening.set(piece.id, { x: piece.x, y: piece.y });
}

const riftPreviousEndRound = endRound;
endRound = function (...args) {
  const result = riftPreviousEndRound(...args);
  if ((S.gameMode === 'single' && S.mode === 'prep') || (S.gameMode === 'multi' && riftRoomMaintenance && S.mode === 'roomPrep')) riftCapturePrepStart();
  return result;
};

function riftAutoFuse(triggerId) {
  let trigger = S.white.find(piece => piece.id === triggerId && piece.alive && !piece.inField);
  let changed = false, madeThreeStar = false;
  if (!trigger) return false;
  while (trigger.star < 3) {
    const need = trigger.star === 1 ? 3 : 2;
    const group = S.white.filter(piece => piece.alive && !piece.inField && piece.kind === trigger.kind && piece.star === trigger.star);
    if (group.length < need) break;
    const parts = [trigger, ...group.filter(piece => piece.id !== trigger.id).slice(0, need - 1)];
    if (parts.length !== need) break;
    const location = { ...(parts[0].home || { x: 0, y: 0 }) };
    const nextStar = trigger.star + 1, royal = parts.some(piece => piece.isRoyal);
    S.white = S.white.filter(piece => !parts.includes(piece));
    trigger = unit(`wF${Math.random().toString(36).slice(2, 9)}`, 'w', parts[0].kind, location.x, location.y, {
      star: nextStar, hp: nextStar === 3 ? 2 : nextStar, maxHp: nextStar === 3 ? 2 : nextStar,
      isRoyal: royal, isCore: false, inField: false
    });
    S.white.push(trigger);
    if (nextStar === 3) { S.pendingAbilityUnits.push(trigger.id);madeThreeStar = true; }
    changed = true;
  }
  if (changed) toast(madeThreeStar ? '★3 완성 · 특수 능력을 선택하세요.' : '기물 성급이 자동 합성되었습니다.');
  return changed;
}
autoFuse = riftAutoFuse;

function riftLegalPrepMoves(unitId) {
  const piece = S.board?.flat().find(candidate => candidate?.id === unitId);
  if (!piece || piece.color !== 'w') return [];
  const moves = legalMoves(S.board, 'w', unitId).filter(move =>
    prepTerritoryAllows('w', move.ty) && !S.board[move.ty][move.tx] && !move.ep && !move.kingSwap &&
    !move.fortify && !move.abduct && !move.cannon && !riftPrepWouldDoublePawn(piece, move.tx)
  );
  if (piece.kind === 'p') {
    const twoY = piece.y + 2;
    const alreadyAvailable = moves.some(move => move.tx === piece.x && move.ty === twoY);
    if (!alreadyAvailable && inside(piece.x, piece.y + 1) && inside(piece.x, twoY) && prepTerritoryAllows('w', twoY) &&
      !S.board[piece.y + 1][piece.x] && !S.board[twoY][piece.x] && !riftPrepWouldDoublePawn(piece, piece.x)) {
      const doubleMove = { fx: piece.x, fy: piece.y, tx: piece.x, ty: twoY, double: true };
      if (!inCheck(applyMove(S.board, doubleMove), 'w')) moves.push(doubleMove);
    }
  }
  return moves;
}
legalPrepMovesFrom = riftLegalPrepMoves;
function isFreeInitialPrepMove(piece, move) {
  return !!piece?.isCore && ['p','r','b','n'].includes(piece.kind) && isCoreHomeSquare(piece, move.fx, move.fy);
}
function riftPrepWouldDoublePawn(piece, targetFile) {
  return piece?.kind === 'p' && (S.board?.flat() || []).some(other => other && other.color === piece.color && other.id !== piece.id && other.kind === 'p' && other.x === targetFile);
}
const riftPrepHomeMovesBeforePawnRule = prepHomeMovesFor;
prepHomeMovesFor = function (unitId) {
  const piece = S.board?.flat().find(candidate => candidate?.id === unitId);
  return riftPrepHomeMovesBeforePawnRule(unitId).filter(move => !riftPrepWouldDoublePawn(piece, move.tx));
};
prepMovesFrom = function (unitId) {
  const piece = S.board?.flat().find(candidate => candidate?.id === unitId);
  const chessMoves = riftLegalPrepMoves(unitId).filter(move => isFreeInitialPrepMove(piece, move) || S.preMovesRemaining > 0);
  return [...chessMoves, ...prepHomeMovesFor(unitId)];
};
prepRestrictedMovesFrom = function (unitId) { return prepHomeMovesFor(unitId); };

executePrepMove = function (requestedMove) {
  if (S.mode !== 'prep' || S.side !== 'w' || !requestedMove) return false;
  const { fx, fy, tx, ty } = requestedMove;
  if (!inside(fx, fy) || !inside(tx, ty) || (fx === tx && fy === ty)) return false;
  const piece = S.board[fy]?.[fx];
  if (!piece || piece.color !== 'w' || S.board[ty][tx]) return false;
  const chessMove = riftLegalPrepMoves(piece.id).find(move => move.tx === tx && move.ty === ty);
  const freeInitialMove = !!chessMove && isFreeInitialPrepMove(piece, chessMove);
  const homeMove = !chessMove && prepHomeMovesFor(piece.id).find(move => move.tx === tx && move.ty === ty);
  if (!chessMove && !homeMove) { toast('정비 수는 합법 행마 또는 빈 기본 시작 칸으로만 둘 수 있습니다.');return false; }
  if (chessMove && !freeInitialMove && S.preMovesRemaining <= 0) { toast('레벨의 선행 수를 모두 사용했습니다.');return false; }
  if (chessMove && piece.kind === 'p' && (ty === 0 || ty === 7) && !PROMOTION_KINDS.includes(chessMove.promoteTo || chessMove.promotionKind)) {
    showPromotionPicker(chessMove, piece);return false;
  }
  const changed = [piece];
  if (chessMove?.castle) { const rook = S.board[fy][chessMove.castle === 'k' ? 7 : 0];if (rook) changed.push(rook); }
  const record = prepMoveSnapshot(changed);
  let description;
  if (chessMove) {
    description = moveLabel(chessMove, S.board);
    S.board = applyMove(S.board, chessMove);
    if (!freeInitialMove) riftPrepLeadMovesUsed++;
    S.preMovesRemaining = Math.max(0, S.level - riftPrepLeadMovesUsed);
    S.prepLastMover = 'w';
  } else {
    S.board[fy][fx] = null;
    piece.x = tx;piece.y = ty;piece.home = { x: tx, y: ty };piece.hasMoved = false;
    S.board[ty][tx] = piece;S.formation = 'custom';
    description = `${icon(piece.kind, 'w')} ${coord(fx, fy)}→${coord(tx, ty)} · 시작 칸 배치`;
  }
  S.prepMoveUndo.push(record);syncPrepHomes();S.selected = null;S.legal = [];
  S.log.push({ round: S.round, turn: riftPrepLeadMovesUsed, move: description, color: 'w', quality: chessMove ? (freeInitialMove ? '초기 칸 무료 수' : '정비 선행 수') : '시작 칸 배치', bad: false, score: staticEval(S.board), regret: null });
  if (chessMove && S.gameMode === 'single') playHiddenBotPrepMoves(record);
  S.statusText = chessMove ? (freeInitialMove ? '기본 시작 칸의 합법 이동은 무료입니다.' : `선행 수 ${S.preMovesRemaining}/${S.level}회 남음`) : '기본 기물을 빈 시작 칸으로 옮겼습니다. 선행 수는 차감되지 않습니다.';
  render();return true;
};

function resetPrepMoves() {
  const inRoomPrep = S.gameMode === 'multi' && riftRoomMaintenance && S.mode === 'roomPrep';
  if (!(S.mode === 'prep' && (S.gameMode === 'single' || S.gameMode === 'multi')) && !inRoomPrep) return;
  if (inRoomPrep && S.roomSelfReady) { toast('준비를 제출한 뒤에는 상대가 준비할 때까지 수정할 수 없습니다.');return; }
  if (!riftPrepStartUnits) { toast('정비 시작 위치를 찾지 못했습니다.');return; }
  for (const piece of S.white.concat(S.black)) {
    const saved = riftPrepStartUnits.get(piece.id);
    if (saved && piece.alive) {
      piece.inField = saved.inField;piece.x = saved.x;piece.y = saved.y;piece.home = { ...saved.home };
      piece.hasMoved = false;piece.immobilized = 0;
    } else if (piece.inField) piece.inField = false;
  }
  riftRebuildPrepBoard();S.board.ep = null;S.prepMoveUndo = [];riftPrepLeadMovesUsed = 0;
  S.preMovesRemaining = S.level;S.prepLastMover = null;S.selected = null;S.legal = [];
  S.log.splice(riftPrepStartLogLength);S.lastMove = null;
  S.statusText = '정비 시작 위치로 되돌렸습니다. 선행 수를 모두 돌려받았습니다.';
  render();
}

const riftPreviousClickSquare = clickSquare;
clickSquare = function (x, y) {
  if (S.gameMode === 'multi' && riftRoomMaintenance && S.mode === 'roomPrep') {
    if (S.roomSelfReady) { toast('준비 제출 후에는 배치를 바꿀 수 없습니다.');return; }
    S.mode = 'prep';
    try { return riftPreviousClickSquare(x, y); }
    finally { S.mode = 'roomPrep';render(); }
  }
  return riftPreviousClickSquare(x, y);
};

function riftWithRoomPrep(action) {
  if (!riftRoomMaintenance || S.mode !== 'roomPrep') return action();
  if (S.roomSelfReady) { toast('준비 제출 후에는 상점을 변경할 수 없습니다.');return; }
  S.mode = 'prep';
  try { return action(); }
  finally { S.mode = 'roomPrep';render(); }
}
for (const name of ['buyOffer', 'reroll', 'buyLevel', 'benchSelected', 'sellSelected', 'deploySelected', 'chooseAbility']) {
  const before = window[name];
  window[name] = function (...args) { return riftWithRoomPrep(() => before.apply(this, args)); };
}
const riftBuyLevelWithPrepMoves = buyLevel;
buyLevel = function (...args) {
  const before = S.level,result = riftBuyLevelWithPrepMoves(...args);
  if (S.level > before && (S.mode === 'prep' || (S.gameMode === 'multi' && riftRoomMaintenance))) {
    S.preMovesRemaining = Math.max(0, S.level - riftPrepLeadMovesUsed);
    render();
  }
  return result;
};

function riftPrepPayload() {
  const units = S.white.filter(piece => piece.alive).map(piece => ({
    id: `${S.playerColor}_${String(piece.id).replace(/^(?:[wb]_)+/, '')}`,
    kind: piece.kind,star: piece.star,hp: piece.hp,maxHp: piece.maxHp,ability: piece.ability || null,
    isRoyal: !!piece.isRoyal,isCore: !!piece.isCore,inField: !!piece.inField,
    x: piece.inField ? piece.x : 0,y: piece.inField ? piece.y : 0
  }));
  return { level: S.level,gold: S.gold,leadMovesUsed: riftPrepLeadMovesUsed,units };
}

function riftPrepareRoomRound(message) {
  $('modalHost').innerHTML = '';
  const own = S.playerColor === 'w' ? S.white : S.black;
  const opening = riftRoomBattleOpening || new Map();
  const local = own.filter(piece => piece.alive).map(piece => {
    const saved = opening.get(piece.id);
    if (saved) {
      piece.x = saved.x;piece.y = S.playerColor === 'w' ? saved.y : 7 - saved.y;
      piece.home = { x: piece.x, y: piece.y };piece.inField = true;
    } else piece.inField = false;
    // Black's original army is marked non-core for bot bookkeeping. Restore
    // core identity when that army becomes the private maintenance army.
    piece.isCore = /^(?:[wb]_)*[wb](?:P[0-7]|B[0-7])$/.test(piece.id);
    piece.color = 'w';piece.hasMoved = false;piece.immobilized = 0;
    return piece;
  });
  S.white = local;S.black = [];S.round = message.round;S.level = Math.min(6, Math.max(1, S.level));
  const win = message.outcome === S.playerColor,draw = message.outcome === 'draw';
  const base = ({ 1: 10, 2: 12, 3: 14 })[message.round] || 0;
  const resultBonus = win ? message.round + 2 : draw ? 2 : 0;
  const playEarned = riftRoomRoundEarned;
  const streakBonus = Math.floor(riftRoomGoodStreak / 2);
  const interest = Math.min(5, Math.floor(S.gold / 10));
  const total = Math.max(0,base + playEarned + resultBonus + streakBonus) + interest;
  S.gold += total;S.settlement = { base,playEarned,resultBonus,streakBonus,interest,total };
  riftRoomRoundEarned = 0;riftRoomGoodStreak = 0;
  S.finish = { outcome: draw ? 'draw' : win ? 'win' : 'loss',reason: message.reason || '라운드 종료' };
  S.roundEarned = 0;S.stageMoves = 0;S.mode = 'roomPrep';riftRoomMaintenance = true;
  S.roomSelfReady = false;S.roomPeerReady = false;S.roomPeerConnected = true;S.statusText = `정비 골드 +${total}G · 상대 정비는 비공개입니다.`;
  S.selected = null;S.legal = [];S.side = 'w';S.preMovesRemaining = S.level;S.prepMoveUndo = [];S.prepLastMover = null;riftPrepLeadMovesUsed = 0;
  S.pendingAbilityUnits = [];S.board = makeBoard();S.board.ep = null;S.lastMove = null;S.halfmoveClock = 0;
  S.positionCounts = {};freshOffers();riftRoomBattleOpening = null;riftRoomPrepDeadline = Date.now() + 120000;
  riftRoomPrepTimedOut = false;riftRoomPrepTimeoutRetry = 0;
  riftRebuildPrepBoard();
  riftCapturePrepStart();render();
}

function riftDecodeRoomArmy(raw, color) {
  return (raw?.units || []).map(saved => {
    const x = saved.x,y = color === 'w' ? saved.y : 7 - saved.y;
    return unit(saved.id,color,saved.kind,x,y,{
      star: saved.star,hp: saved.hp,maxHp: saved.maxHp,ability: saved.ability,isRoyal: saved.isRoyal,isCore: saved.isCore,
      inField: saved.inField,alive: true,hasMoved: false,immobilized: 0,home: { x,y },origin: { x,y },captureCount:saved.captureCount||0,
      windmillStep:saved.windmillStep||0,sniperUsedRound:saved.sniperUsedRound||0,madKnightActive:!!saved.madKnightActive,
      fusionActive:!!saved.fusionActive,ephemeral:!!saved.ephemeral,revolutionSpawned:!!saved.revolutionSpawned,
      windmillLastAxis:saved.windmillLastAxis==='diagonal'?'diagonal':'orthogonal',maceMoves:saved.maceMoves||0,horseStep:saved.horseStep||0,
      goddessTurns:saved.goddessTurns||0,goddessAwake:!!saved.goddessAwake,gateTurnCount:saved.gateTurnCount||0,magnetUsed:!!saved.magnetUsed,
      magnetLinks:Array.isArray(saved.magnetLinks)?saved.magnetLinks:[],
      trueKingTurns:saved.trueKingTurns||0,growthMoves:Array.isArray(saved.growthMoves)?saved.growthMoves:[],growthSize:saved.growthSize||0,summonedByGate:!!saved.summonedByGate,
      rider:saved.rider?{...saved.rider,home:{x,y},origin:{x,y}}:undefined
    });
  });
}

function riftLoadRoomBattle(message) {
  const armies = message.armies || {};
  S.white = riftDecodeRoomArmy(armies.w,'w');S.black = riftDecodeRoomArmy(armies.b,'b');
  S.level = armies[S.playerColor]?.level || S.level;S.gold = armies[S.playerColor]?.gold ?? S.gold;
  S.board = (message.board || []).map(row => row.map(piece => piece ? { ...piece,home: { ...(piece.home || { x: piece.x,y: piece.y }) },rider:piece.rider?{...piece.rider,home:{...(piece.rider.home||{x:piece.x,y:piece.y})},origin:{...(piece.rider.origin||piece.rider.home||{x:piece.x,y:piece.y})}}:undefined } : null));
  S.board.ep = null;S.round = message.round;S.mode = 'roomBattle';riftRoomMaintenance = false;
  S.roomSelfReady = false;S.roomPeerReady = false;S.stageMoves = 0;S.roundEarned = 0;S.finish = null;
  S.preMovesRemaining = 0;S.prepMoveUndo = [];riftPrepLeadMovesUsed = 0;S.selected = null;S.legal = [];
  S.side = 'w';S.pendingExtra = null;S.abilityMode = null;S.halfmoveClock = 0;S.positionCounts = {};
  riftRoomRoundEarned = 0;riftRoomGoodStreak = 0;
  recordPosition();riftCaptureRoomBattleOpening();resetRoundClocks(message.clocks);render();playChessComSound('start');
  showRoundAnnouncement(S.round);
}

const riftPreviousReadyRoom = readyRoom;
readyRoom = function () {
  if (!riftRoomMaintenance || S.mode !== 'roomPrep') return riftPreviousReadyRoom();
  if (S.roomSelfReady) return;
  if (!S.roomPeerConnected) { toast('상대가 연결될 때까지 기다려 주세요.');return; }
  if (S.pendingAbilityUnits.length) { toast('★3 특수 능력을 먼저 선택하세요.');return; }
  if (!hasFieldKing()) { toast('필드에 킹 1개를 배치해야 합니다.');return; }
  if (fieldCost() > fieldCap()) { toast('필드 코스트 한도를 초과했습니다.');return; }
  S.roomSelfReady = true;S.statusText = '정비를 제출했습니다. 상대 준비를 기다립니다.';
  roomSend({ type: 'ready',setup: riftPrepPayload() });render();
};

const riftPreviousRoomMessage = handleRoomMessage;
handleRoomMessage = function (message) {
  if (message?.type === 'round-end') { riftPrepareRoomRound(message);return; }
  if (message?.type === 'prep-error') { S.roomSelfReady = false;S.statusText = message.message || '배치를 다시 확인해 주세요.';render();toast(S.statusText);return; }
  if (message?.type === 'start' && message.round > 1 && message.armies) { riftLoadRoomBattle(message);return; }
  const result = riftPreviousRoomMessage(message);
  if (message?.type === 'start' && S.gameMode === 'multi' && S.mode === 'roomBattle') {
    S.round = 1;riftRoomMaintenance = false;riftCaptureRoomBattleOpening();
  }
  return result;
};

// Re-enable the normal shop renderer; it was suppressed by the piece-art hook.
renderOffers = boardBeforeShopArtwork;

const riftPreviousRender = render;
render = function (...args) {
  if (S.gameMode === 'multi' && riftRoomMaintenance && S.mode === 'roomPrep') {
    const side = S.playerColor;S.mode = 'prep';S.playerColor = 'w';
    try { riftPreviousRender(...args); }
    finally { S.mode = 'roomPrep';S.playerColor = side; }
    $('board').classList.toggle('black-view',side === 'b');$('board').closest('.board-wrap').classList.toggle('black-view',side === 'b');
    document.body.classList.remove('room-mode');
    $('phasePill').textContent = `${PHASES[S.round - 1]} 정비`;$('stageLabel').textContent = `ROOM ${S.roomCode} · ROUND ${S.round}`;
    $('boardTitle').textContent = `${PHASES[S.round - 1]} 라운드 정비`;
    $('boardSub').textContent = '상대의 구매·배치·진급·선행 수는 라운드 시작 때 공개됩니다.';
    $('turnTag').textContent = S.roomSelfReady ? '준비 제출 완료' : '정비 중';
    $('moveCount').textContent = `선행 수 ${S.preMovesRemaining} / ${S.level}`;
    $('roundGold').textContent = `${S.settlement?.total || 0}G 정산`;
    $('levelNote').textContent = `필드 ${fieldCost()} / ${fieldCap()} · 배치 ${deploymentRows()}행 · 행마 선행 수 ${S.preMovesRemaining}/${S.level}`;
    const currentLevelPrice = levelPrice(S.level);
    $('levelBtn').innerHTML = `레벨업 <span class="cost">${currentLevelPrice}G</span>`;$('levelBtn').disabled = S.roomSelfReady || S.level >= 6 || S.gold < currentLevelPrice;
    $('rerollBtn').disabled = S.roomSelfReady || S.gold < 2;
    $('benchBtn').disabled = S.roomSelfReady || $('benchBtn').disabled;$('sellBtn').disabled = S.roomSelfReady || $('sellBtn').disabled;
    for (const offer of $('offers').querySelectorAll('button')) offer.disabled ||= S.roomSelfReady;
    $('startBtn').style.display = 'inline-block';$('startBtn').textContent = S.roomSelfReady ? '상대 준비 대기 중' : '정비 완료 · 다음 라운드 →';
    $('startBtn').disabled = S.roomSelfReady || !hasFieldKing() || fieldCost() > fieldCap() || S.pendingAbilityUnits.length > 0;
    $('statusLine').textContent = S.statusText || '기물을 영입하고 배치한 뒤 정비 완료를 누르세요.';
    $('levelBtn').onclick = buyLevel;$('rerollBtn').onclick = reroll;$('benchBtn').onclick = benchSelected;$('sellBtn').onclick = sellSelected;$('startBtn').onclick = readyRoom;
    $('undoPrepMoveBtn').textContent = '정비 초기화';$('undoPrepMoveBtn').style.display = 'inline-block';$('undoPrepMoveBtn').disabled = !S.prepMoveUndo.length;$('undoPrepMoveBtn').onclick = resetPrepMoves;
    return;
  }
  const result = riftPreviousRender(...args);
  if (S.mode === 'prep' && S.gameMode === 'single') {
    $('levelBtn').onclick = buyLevel;$('rerollBtn').onclick = reroll;$('benchBtn').onclick = benchSelected;$('sellBtn').onclick = sellSelected;$('startBtn').onclick = openNextRound;
    $('undoPrepMoveBtn').textContent = '정비 초기화';$('undoPrepMoveBtn').style.display = 'inline-block';
    $('undoPrepMoveBtn').disabled = !S.prepMoveUndo.length;$('undoPrepMoveBtn').onclick = resetPrepMoves;
    $('moveCount').textContent = `${S.stageMoves} / ${Number.isFinite(currentStageLimit()) ? currentStageLimit() : '∞'}`;
    $('levelNote').textContent = `필드 ${fieldCost()} / ${fieldCap()} · 선행 수 ${S.preMovesRemaining}/${S.level}`;
  }
  if (S.gameMode === 'multi' && S.mode === 'roomBattle') {
    $('phasePill').textContent = `${PHASES[S.round - 1]} 라운드`;$('stageLabel').textContent = `ROOM ${S.roomCode} · ROUND ${S.round}`;
    $('boardTitle').textContent = `${PHASES[S.round - 1]} · 레벨 ${S.level}`;
    $('boardSub').textContent = '';
    $('roundGold').textContent = `수 보상 +${riftRoomRoundEarned}G`;
  }
  return result;
};

const riftPreviousRenderBoard = renderBoard;
renderBoard = function (...args) {
  const result = riftPreviousRenderBoard(...args);
  if (S.mode === 'prep' && S.selected && typeof S.selected === 'string') {
    const piece = S.board?.flat().find(candidate => candidate?.id === S.selected);
    if (piece?.inField) for (const move of prepMovesFrom(piece.id)) {
      $('board').querySelector(`[aria-label="${coord(move.tx, move.ty)}"]`)?.classList.add('legal');
    }
  }
  return result;
};

const riftPreviousRoomPrepAction = clickSquare;
// The maintenance board is an isolated local view in each room client.
const riftPreviousRoomPrepMoveSelected = moveSelected;
moveSelected = function (move) {
  if (S.gameMode === 'multi' && riftRoomMaintenance && S.mode === 'roomPrep') {
    S.mode = 'prep';
    try { return riftPreviousRoomPrepMoveSelected(move); }
    finally { S.mode = 'roomPrep';render(); }
  }
  return riftPreviousRoomPrepMoveSelected(move);
};

const riftPreviousBenchSelected = benchSelected;
benchSelected = function (...args) {
  const piece = S.white.find(candidate => candidate.id === S.selected);
  const wasField = !!piece?.alive && !!piece.inField;
  const id = piece?.id;
  const result = riftPreviousBenchSelected.apply(this,args);
  if (wasField && (!S.white.some(candidate => candidate.id === id && candidate.alive && candidate.inField))) {
    S.prepMoveUndo.push({ maintenanceBench: true });
    render();
  }
  return result;
};

setInterval(() => {
  if (!riftRoomMaintenance || S.mode !== 'roomPrep' || S.roomSelfReady || !riftRoomPrepDeadline || Date.now() < riftRoomPrepDeadline) return;
  riftRoomPrepTimedOut = true;riftRoomPrepTimeoutRetry = 0;
  riftPrepareTimedRoomFallback(false);
}, 500);

const riftPreviousEnterRoom = enterRoom;
enterRoom = function (...args) {
  riftRoomMaintenance = false;riftRoomBattleOpening = null;riftPrepStartUnits = null;riftPrepLeadMovesUsed = 0;riftRoomPrepDeadline = null;riftRoomPrepTimedOut = false;riftRoomPrepTimeoutRetry = 0;
  riftRoomRoundEarned = 0;riftRoomGoodStreak = 0;
  const result = riftPreviousEnterRoom(...args);
  S.round = 1;S.level = 1;S.gold = 5;S.offerSeed = Math.floor(Math.random() * 233280);
  return result;
};

render();

playHiddenBotPrepMoves = function () {
  if (S.gameMode !== 'single' || S.mode !== 'prep') return 0;
  if (!S.botPrepBoard) S.botPrepBoard = cloneBoard(S.board || makeBoard());
  const visibleBoard = S.board;let moved = 0;
  S.board = cloneBoard(S.botPrepBoard);
  try {
    while (S.botPreMovesRemaining > 0) {
      const moves = legalMoves(S.board,'b').filter(move => prepTerritoryAllows('b',move.ty) &&
        !S.board[move.ty][move.tx] && !move.ep && !move.castle && !move.kingSwap && !move.fortify && !move.abduct && !move.cannon);
      if (!moves.length) break;
      const move = chooseBotMove(moves),piece = S.board[move.fy][move.fx];
      const label = moveLabel(move,S.board),reward = botMoveReward(moves,move);
      S.board = applyMove(S.board,move);S.botPreMovesRemaining--;moved++;
      S.botRoundEarned += reward;
      S.log.push({ round:S.round,turn:moved,move:label,color:'b',quality:'엔진 준비 수',bad:false,score:staticEval(S.board),regret:null,prepHidden:true });
    }
    S.botPrepBoard = cloneBoard(S.board);
  } finally { S.board = visibleBoard; }
  return moved;
};

function riftRoomExtraType(piece, move, captured) {
  if (!piece || !move) return null;
  if (piece.kind === 'b' && piece.ability === 'billiard' && (move.tx === 0 || move.tx === 7 || move.ty === 0 || move.ty === 7)) return 'billiard';
  if (piece.kind === 'n' && piece.ability === 'backstep' && captured && (piece.color === 'w' ? move.ty < move.fy : move.ty > move.fy)) return 'backstep';
  return null;
}

const riftOriginalRoomEndCheck = checkRoomEnd;
checkRoomEnd = function (...args) {
  if (S.riftSuppressRoomEnd||S.riftIncomingExtra) return false;
  return riftOriginalRoomEndCheck(...args);
};

const riftOriginalApplyRoomMove = applyRoomMove;
applyRoomMove = function (move, side, send) {
  if (S.gameMode !== 'multi' || S.mode !== 'roomBattle') return riftOriginalApplyRoomMove(move, side, send);
  const pieceBefore = S.board?.[move.fy]?.[move.fx];
  const targetBefore = move.ep ? S.board?.[move.fy]?.[move.tx] : S.board?.[move.ty]?.[move.tx];
  const legal = legalMoves(S.board,side).find(candidate => candidate.fx===move.fx&&candidate.fy===move.fy&&candidate.tx===move.tx&&candidate.ty===move.ty);
  const predicted = riftRoomExtraType(pieceBefore,legal,!!targetBefore&&(targetBefore.hp||1)<=1);
  const predictedHasFollowup = predicted && legalMoves(applyMove(S.board,legal),side,pieceBefore.id).length>0;
  const wasExtra = !!S.pendingExtra,incomingExtra = !!S.riftIncomingExtra;
  const willExtra = !wasExtra && (incomingExtra || (!!send && !!predictedHasFollowup));
  const beforeStage = S.stageMoves;
  S.riftSuppressRoomEnd = !!willExtra;
  let result;
  try { result = riftOriginalApplyRoomMove(move,side,send); }
  finally { S.riftSuppressRoomEnd = false; }
  if (willExtra && S.mode === 'roomBattle') {
    const moved = S.board.flat().find(candidate => candidate?.id===pieceBefore?.id);
    const type = predicted || 'billiard';
    S.side=side;S.pendingExtra={id:pieceBefore.id,type};S.selected=moved?{x:moved.x,y:moved.y}:null;
    S.legal=moved?legalMoves(S.board,side,moved.id):[];S.stageMoves=beforeStage;
    S.statusText=type==='backstep'?'후방 포획 · 같은 나이트로 한 번 더 움직이세요.':'가장자리 도착 · 같은 비숍으로 한 번 더 움직이세요.';
    S.clockActiveSide=side;S.clockTurnStartedAt=Date.now();
  } else {
    S.pendingExtra=null;
  }
  render();return result;
};

const riftPreviousBattleClick = clickSquare;
clickSquare = function (x,y) {
  if (S.gameMode==='multi'&&S.mode==='roomBattle'&&S.pendingExtra) {
    const target=S.board[y]?.[x],selected=S.selected&&typeof S.selected==='object'?S.board[S.selected.y]?.[S.selected.x]:null;
    if (selected?.id===S.pendingExtra.id) {
      const move=S.legal.find(candidate=>candidate.tx===x&&candidate.ty===y);
      if (move) { moveSelected(move);return; }
    }
    if (target?.id===S.pendingExtra.id) { S.selected={x,y};S.legal=legalMoves(S.board,S.playerColor,target.id);render();return; }
    toast('추가 이동은 같은 기물로 해야 합니다.');return;
  }
  return riftPreviousBattleClick(x,y);
};

const riftPreviousMessageForExtra = handleRoomMessage;
handleRoomMessage = function (message) {
  if (message?.type==='move') S.riftIncomingExtra=!!message.extra;
  try { return riftPreviousMessageForExtra(message); }
  finally { S.riftIncomingExtra=false; }
};

// Multiplayer move quality pays out the same gold as the single-player
// campaign. Only the local player's own moves are added to their wallet.
const riftApplyRoomMoveBeforeIncome = applyRoomMove;
applyRoomMove = function (move,side,send) {
  if (S.gameMode !== 'multi' || S.mode !== 'roomBattle') return riftApplyRoomMoveBeforeIncome(move,side,send);
  const legal = legalMoves(S.board,side).find(candidate=>candidate.fx===move.fx&&candidate.fy===move.fy&&candidate.tx===move.tx&&candidate.ty===move.ty);
  const analysis = legal ? classifyRoomMove(legal,side) : null,logLength = S.log.length;
  const result = riftApplyRoomMoveBeforeIncome(move,side,send);
  if (analysis && S.log.length > logLength && side === S.playerColor) {
    const [,pay,kind] = qualityFor(analysis.regret);
    riftRoomRoundEarned += pay;riftRoomGoodStreak = kind === 'good' ? riftRoomGoodStreak + 1 : 0;
  }
  if (S.mode === 'roomBattle' && S.pendingExtra == null) {
    const king = findKing(S.board,side)?.p;
    if (king?.immobilized > 0) { king.immobilized--;const roster=(side==='w'?S.white:S.black).find(piece=>piece.id===king.id);if(roster)roster.immobilized=king.immobilized; }
  }
  return result;
};

const riftRoomEndCheckBeforeAuthority = checkRoomEnd;
checkRoomEnd = function (...args) {
  if (S.gameMode === 'multi' && S.mode === 'roomBattle') return false;
  return riftRoomEndCheckBeforeAuthority(...args);
};

const riftInCheckBeforeShield = inCheck;
inCheck = function (board,color) {
  const king = findKing(board,color);
  if (king?.p && king.p.hp > 1) return false;
  return riftInCheckBeforeShield(board,color);
};

const riftLegalMovesBeforeFreeze = legalMoves;
legalMoves = function (board,color,unitId) {
  return riftLegalMovesBeforeFreeze(board,color,unitId).filter(move=>{
    const piece = board[move.fy]?.[move.fx];
    return !(piece?.kind==='k' && piece.immobilized>0);
  });
};

const riftApplyLiveMoveBeforeDecoy = applyLiveMove;
applyLiveMove = function (move) {
  const target = move.ep ? S.board?.[move.fy]?.[move.tx] : S.board?.[move.ty]?.[move.tx];
  const result = riftApplyLiveMoveBeforeDecoy(move);
  if (S.gameMode==='multi' && S.mode==='roomBattle' && target?.kind==='decoy' && (target.hp||1)<=1) {
    const king = findKing(S.board,target.color)?.p;
    if (king?.ability==='schrodinger') { king.immobilized=2;const roster=(target.color==='w'?S.white:S.black).find(piece=>piece.id===king.id);if(roster)roster.immobilized=2; }
  }
  return result;
};

function riftApplyRoomAbility(message) {
  const { side,action,x,y,targetX,targetY,toX,toY,decoyId } = message;
  const board = S.board,source = board?.[y]?.[x];
  if (!source || source.color !== side) return;
  if (action === 'summon') {
    for (const row of board) for (let col=0;col<8;col++) if (row[col]?.color===side&&row[col]?.kind==='decoy') row[col]=null;
    board[targetY][targetX]=unit(decoyId||`decoy_${Math.random().toString(36).slice(2,10)}`,side,'decoy',targetX,targetY,{star:1,hp:1,maxHp:1,isRoyal:false,isCore:false,inField:true,hasMoved:true});
  } else if (action === 'abduct') {
    const piece=board[targetY]?.[targetX];if(!piece||!board[toY]||board[toY][toX])return;
    board[targetY][targetX]=null;piece.x=toX;piece.y=toY;piece.hasMoved=true;board[toY][toX]=piece;writeBack(board);
  }
  board.ep=null;S.halfmoveClock=0;S.lastMove={fx:x,fy:y,tx:action==='abduct'?toX:targetX,ty:action==='abduct'?toY:targetY};
  S.log.push({round:S.round,turn:S.stageMoves+1,move:action==='summon'?`♔ 분신 소환 ${coord(targetX,targetY)}`:`♛ 염동력자 ${coord(targetX,targetY)}→${coord(toX,toY)}`,color:side,quality:'특수 능력',bad:false,score:staticEval(board),regret:0});
  S.stageMoves += side==='b'?1:0;S.side=side==='w'?'b':'w';S.pendingExtra=null;S.abilityMode=null;S.selected=null;S.legal=[];
  if (message.clocks) resetRoundClocks(message.clocks);
  recordPosition();S.statusText=side===S.playerColor?'특수 능력을 사용했습니다.':'상대가 특수 능력을 사용했습니다.';render();
}

const riftRoomMessageBeforeAbility = handleRoomMessage;
handleRoomMessage = function (message) {
  if (message?.type==='ability'&&S.gameMode==='multi'&&S.mode==='roomBattle') { riftApplyRoomAbility(message);return; }
  return riftRoomMessageBeforeAbility(message);
};

const riftRenderAbilityBeforeRoomAbility = renderAbilityAction;
renderAbilityAction = function () {
  if (S.gameMode!=='multi'||S.mode!=='roomBattle'||S.side!==S.playerColor||!S.selected||typeof S.selected!=='object') return riftRenderAbilityBeforeRoomAbility();
  const piece=S.board?.[S.selected.y]?.[S.selected.x],button=$('abilityActionBtn');
  if (!piece||!((piece.kind==='k'&&piece.ability==='schrodinger')||(piece.kind==='q'&&piece.ability==='abduct'))) { button.style.display='none';return; }
  button.style.display='inline-block';button.textContent=S.abilityMode?'능력 취소':piece.kind==='k'?'분신 소환':'염동력자 능력';button.onclick=S.abilityMode?cancelAbility:beginAbility;
};

const riftBeginAbilityBeforeRoomAbility = beginAbility;
beginAbility = function () {
  if (S.gameMode!=='multi'||S.mode!=='roomBattle') return riftBeginAbilityBeforeRoomAbility();
  if (S.side!==S.playerColor||!S.selected||typeof S.selected!=='object') return;
  const piece=S.board[S.selected.y]?.[S.selected.x];
  if (piece?.kind==='k'&&piece.ability==='schrodinger') {
    if (inCheck(S.board,piece.color)) { toast('체크 중에는 분신을 소환할 수 없습니다.');return; }
    S.abilityMode={type:'roomSummon',kingId:piece.id};S.legal=[];
    for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)if((dx||dy)&&inside(piece.x+dx,piece.y+dy)&&(!S.board[piece.y+dy][piece.x+dx]||(S.board[piece.y+dy][piece.x+dx].kind==='decoy'&&S.board[piece.y+dy][piece.x+dx].color===piece.color)))S.legal.push({tx:piece.x+dx,ty:piece.y+dy});
    S.statusText='킹 주변의 빈칸을 눌러 분신을 소환하세요.';render();return;
  }
  if (piece?.kind==='q'&&piece.ability==='abduct') {
    S.abilityMode={type:'roomAbductPick',queenId:piece.id};S.legal=queenRaySquares(S.board,piece.x,piece.y,false).filter(square=>square.p&&square.p.kind!=='k'&&square.p.kind!=='decoy').map(square=>({tx:square.x,ty:square.y}));
    S.statusText='퀸 사정거리 안의 기물을 선택하세요.';render();
  }
};

function riftQueenAbductTargets(queen,target) {
  const open=cloneBoard(S.board);open[target.y][target.x]=null;
  return queenRaySquares(open,queen.x,queen.y,true).filter(square=>square.x!==target.x||square.y!==target.y);
}

function riftHandleRoomAbilitySquare(x,y) {
  const mode=S.abilityMode;
  if(mode?.type==='roomSummon'){
    if(!S.legal.some(move=>move.tx===x&&move.ty===y))return;const king=S.board.flat().find(piece=>piece?.id===mode.kingId);if(!king)return;
    roomSend({type:'ability',action:'summon',x:king.x,y:king.y,targetX:x,targetY:y});S.abilityMode=null;S.legal=[];S.selected=null;S.statusText='분신 소환을 확인하고 있습니다.';render();return;
  }
  if(mode?.type==='roomAbductPick'){
    const target=S.board[y]?.[x],queen=S.board.flat().find(piece=>piece?.id===mode.queenId);if(!target||!queen||!S.legal.some(move=>move.tx===x&&move.ty===y))return;
    S.abilityMode={type:'roomAbductPlace',queenId:queen.id,targetX:x,targetY:y};S.legal=riftQueenAbductTargets(queen,target).map(square=>({tx:square.x,ty:square.y}));S.statusText='선택한 기물을 퀸 사정거리 안 빈칸으로 옮기세요.';render();return;
  }
  if(mode?.type==='roomAbductPlace'){
    if(!S.legal.some(move=>move.tx===x&&move.ty===y))return;const queen=S.board.flat().find(piece=>piece?.id===mode.queenId);if(!queen)return;
    roomSend({type:'ability',action:'abduct',x:queen.x,y:queen.y,targetX:mode.targetX,targetY:mode.targetY,toX:x,toY:y});S.abilityMode=null;S.legal=[];S.selected=null;S.statusText='염동력자 이동을 확인하고 있습니다.';render();
  }
}

const riftRoomClickBeforeAbility = clickSquare;
clickSquare = function (x,y) {
  if(S.gameMode==='multi'&&S.mode==='roomBattle'&&S.abilityMode?.type?.startsWith('room')){riftHandleRoomAbilitySquare(x,y);return;}
  return riftRoomClickBeforeAbility(x,y);
};

// Room maintenance is stored as roomPrep rather than prep. Keep the shared
// two-minute card visible while that private planning phase is active.
const riftRenderClockBeforeRoomPrep = renderClockDisplay;
renderClockDisplay = function (now=Date.now()) {
  riftRenderClockBeforeRoomPrep(now);
  if (S.gameMode!=='multi'||!riftRoomMaintenance||S.mode!=='roomPrep'||document.body.classList.contains('start-screen')) return;
  const panel=$('clockPanel'),pair=$('battleClockPair'),card=$('prepClockCard');
  if(!panel||!pair||!card)return;
  panel.hidden=false;pair.hidden=true;card.hidden=false;
  $('clockCaption').textContent='';
  const deadline=Number.isFinite(riftRoomPrepDeadline)?riftRoomPrepDeadline:((S.roomSelfReady||riftRoomPrepTimedOut)?now:now+PREP_CLOCK_MS);
  const remaining=Math.max(0,deadline-now);
  $('prepClockValue').textContent=clockText(remaining);card.classList.toggle('low-time',remaining<=30000);
};

// The server/client prep counter is one action per legal chess move. Only
// moving a core piece among its empty original setup squares is free.
function riftEnterRoomPrep(action) {
  const oldMode=S.mode,oldColor=S.playerColor;
  S.mode='prep';S.playerColor='w';
  try{return action()}
  finally{S.mode=oldMode;S.playerColor=oldColor;render()}
}

function riftPaintRoomPrepDrag(drag) {
  const board=$('board');
  for(const cell of board.children)cell.classList.remove('selected','legal','capture','prep-cost');
  if(drag.fromBench){
    const piece=S.white.find(candidate=>candidate.id===drag.pieceId);
    drag.dropSquares=benchDeploymentTargets(piece);paintBenchDeploymentTargets(drag.dropSquares);return;
  }
  const piece=S.board?.flat().find(candidate=>candidate?.id===drag.pieceId);
  if(piece)board.querySelector(`[aria-label="${coord(piece.x,piece.y)}"]`)?.classList.add('selected');
  for(const move of drag.moves||[])board.querySelector(`[aria-label="${coord(move.tx,move.ty)}"]`)?.classList.add('legal');
}

// Install room prep drag handling separately: the older pointer handlers are
// intentionally scoped to single-player prep and otherwise ignore roomPrep.
document.addEventListener('pointerdown',event=>{
  if(S.gameMode!=='multi'||!riftRoomMaintenance||S.mode!=='roomPrep'||S.roomSelfReady)return;
  const chip=event.target.closest('.unit-chip');
  if(chip){
    const piece=S.white.find(candidate=>candidate.id===chip.dataset.unitId&&candidate.alive&&!candidate.inField);
    if(!piece)return;
    activeDrag={roomPrep:true,fromBench:true,pieceId:piece.id,cell:chip,startX:event.clientX,startY:event.clientY,moved:false,pointerId:event.pointerId,ghost:null,dropSquares:[]};
    try{chip.setPointerCapture(event.pointerId)}catch{}
    event.stopImmediatePropagation();return;
  }
  const cell=event.target.closest('.sq');if(!cell)return;
  const from=squareIndex(cell.getAttribute('aria-label')),piece=S.board?.[from.y]?.[from.x];
  if(!piece||piece.color!=='w')return;
  const moves=riftEnterRoomPrep(()=>prepMovesFrom(piece.id));
  // Do not set the legacy `prep` flag here: older single-player document
  // handlers also listen for it and would consume this drag before us.
  activeDrag={roomPrep:true,pieceId:piece.id,from,cell,startX:event.clientX,startY:event.clientY,moved:false,pointerId:event.pointerId,ghost:null,moves};
  try{cell.setPointerCapture(event.pointerId)}catch{}
  event.stopImmediatePropagation();
},true);

document.addEventListener('pointermove',event=>{
  const drag=activeDrag;if(!drag?.roomPrep||event.pointerId!==drag.pointerId)return;
  if(!drag.moved&&Math.hypot(event.clientX-drag.startX,event.clientY-drag.startY)>7){
    drag.moved=true;drag.cell.classList.add('drag-origin');
    S.selected=drag.pieceId;S.legal=drag.moves||[];riftPaintRoomPrepDrag(drag);createDragGhost(drag,event);
  }
  if(drag.moved){placeDragGhost(event);event.preventDefault()}
  event.stopImmediatePropagation();
},true);

document.addEventListener('pointerup',event=>{
  const drag=activeDrag;if(!drag?.roomPrep||event.pointerId!==drag.pointerId)return;
  activeDrag=null;clearDragVisual(drag);
  if(!drag.moved){
    if(!drag.fromBench){event.preventDefault();riftHandlePrivatePrepSquareClick(drag.from.x,drag.from.y);ignoreBoardClick=true;setTimeout(()=>{ignoreBoardClick=false},160)}
    event.stopImmediatePropagation();return
  }
  event.preventDefault();event.stopImmediatePropagation();
  ignoreBoardClick=true;setTimeout(()=>{ignoreBoardClick=false},160);
  const drop=document.elementFromPoint(event.clientX,event.clientY);
  if(drag.fromBench){
    const square=drop?.closest('.sq');
    if(!square){S.selected=drag.pieceId;S.legal=[];render();toast('대기석 기물을 배치 가능한 빈칸으로 드래그하세요.');return}
    const to=squareIndex(square.getAttribute('aria-label'));
    if(!drag.dropSquares?.some(candidate=>candidate.x===to.x&&candidate.y===to.y)){S.selected=drag.pieceId;render();toast('이 칸에는 기물을 배치할 수 없습니다.');return}
    riftEnterRoomPrep(()=>{S.selected=drag.pieceId;S.legal=[];deploySelected(to.x,to.y);S.selected=null;S.legal=[]});return;
  }
  if(drop?.closest('#benchSection')){
    riftEnterRoomPrep(()=>{S.selected=drag.pieceId;benchSelected()});return;
  }
  const square=drop?.closest('.sq');
  if(!square){S.selected=drag.pieceId;render();toast('기물을 유효한 칸이나 대기석에 놓으세요.');return}
  const to=squareIndex(square.getAttribute('aria-label')),move=drag.moves?.find(candidate=>candidate.tx===to.x&&candidate.ty===to.y);
  if(move)riftEnterRoomPrep(()=>{S.selected=drag.pieceId;S.legal=drag.moves;executePrepMove(move)});
  else{S.selected=drag.pieceId;render();toast('행마법에 맞지 않는 칸입니다. 기물은 원래 칸에 남아 있습니다.')}
},true);

document.addEventListener('pointercancel',event=>{
  if(activeDrag?.roomPrep&&event.pointerId===activeDrag.pointerId){const drag=activeDrag;activeDrag=null;clearDragVisual(drag);S.selected=null;S.legal=[];render();event.stopImmediatePropagation()}
},true);

// Make ★3 pieces unmistakable on the board and expose their trait only on
// a true hover over an opponent's piece (press/drag deliberately suppresses it).
const riftRenderBoardBeforeThreeStar = renderBoard;
renderBoard = function (...args) {
  const result=riftRenderBoardBeforeThreeStar(...args);
  for(const cell of $('board').children){
    const square=squareIndex(cell.getAttribute('aria-label')),piece=S.board?.[square.y]?.[square.x],glyph=cell.querySelector('.piece'),star=cell.querySelector('.star');
    cell.classList.toggle('three-star',piece?.star===3);
    glyph?.classList.toggle('three-star',piece?.star===3);
    if(star)star.style.display=piece?.star===3?'none':'';
  }
  return result;
};

const riftAbilityTooltip=document.createElement('div');
riftAbilityTooltip.id='riftAbilityTooltip';riftAbilityTooltip.setAttribute('role','tooltip');riftAbilityTooltip.hidden=true;
const riftTooltipEyebrow=document.createElement('small'),riftTooltipName=document.createElement('strong'),riftTooltipDescription=document.createElement('span');
riftTooltipEyebrow.textContent='상대 3성 특성';riftAbilityTooltip.append(riftTooltipEyebrow,riftTooltipName,riftTooltipDescription);document.body.append(riftAbilityTooltip);
let riftHoverBlockedUnitId=null,riftTooltipUnitId=null;
function riftHideAbilityTooltip(){riftAbilityTooltip.hidden=true;riftTooltipUnitId=null}
function riftShowAbilityTooltip(piece,event){
  const ability=ABILITY_OPTIONS[piece.kind]?.find(option=>option[0]===piece.ability);if(!ability){riftHideAbilityTooltip();return}
  riftTooltipEyebrow.textContent=S.mode==='sandbox'?'특성 설명':'상대 3성 특성';riftTooltipName.textContent=ability[1];riftTooltipDescription.textContent=ability[2];riftAbilityTooltip.hidden=false;riftTooltipUnitId=piece.id;
  const left=Math.min(event.clientX+14,window.innerWidth-riftAbilityTooltip.offsetWidth-12),top=Math.min(event.clientY+14,window.innerHeight-riftAbilityTooltip.offsetHeight-12);
  riftAbilityTooltip.style.left=`${Math.max(12,left)}px`;riftAbilityTooltip.style.top=`${Math.max(12,top)}px`;
}
document.addEventListener('pointerdown',event=>{
  const square=event.target.closest('#board .sq'),pos=square&&squareIndex(square.getAttribute('aria-label')),piece=pos&&S.board?.[pos.y]?.[pos.x];
  if(piece)riftHoverBlockedUnitId=piece.id;
  riftHideAbilityTooltip();
},true);
document.addEventListener('pointerout',event=>{
  const from=event.target.closest('#board .sq'),to=event.relatedTarget?.closest?.('#board .sq');
  if(from!==to){const pos=from&&squareIndex(from.getAttribute('aria-label')),piece=pos&&S.board?.[pos.y]?.[pos.x];if(piece?.id===riftHoverBlockedUnitId)riftHoverBlockedUnitId=null;if(piece?.id===riftTooltipUnitId)riftHideAbilityTooltip()}
},true);
document.addEventListener('pointermove',event=>{
  if(event.buttons||activeDrag||S.gameMode!=='multi'||S.mode!=='roomBattle'){riftHideAbilityTooltip();return}
  const square=event.target.closest('#board .sq');if(!square){riftHideAbilityTooltip();return}
  const pos=squareIndex(square.getAttribute('aria-label')),piece=S.board?.[pos.y]?.[pos.x];
  if(!piece||piece.color===S.playerColor||piece.star!==3||!piece.ability||piece.ability==='stealth'||piece.id===riftHoverBlockedUnitId){riftHideAbilityTooltip();return}
  if(riftTooltipUnitId!==piece.id||riftAbilityTooltip.hidden)riftShowAbilityTooltip(piece,event);
  else{const left=Math.min(event.clientX+14,window.innerWidth-riftAbilityTooltip.offsetWidth-12),top=Math.min(event.clientY+14,window.innerHeight-riftAbilityTooltip.offsetHeight-12);riftAbilityTooltip.style.left=`${Math.max(12,left)}px`;riftAbilityTooltip.style.top=`${Math.max(12,top)}px`}
});

const riftRenderBeforeRoomPrepCounter=render;
render=function(...args){
  const result=riftRenderBeforeRoomPrepCounter(...args);
  if(S.gameMode==='multi'&&riftRoomMaintenance&&S.mode==='roomPrep')$('moveCount').textContent=`선행 수 ${riftPrepLeadMovesUsed}/${S.level}`;
  return result;
};

function riftRestoreRoomPrepStart(){
  if(!riftPrepStartUnits)return false;
  for(const piece of S.white.concat(S.black)){
    const saved=riftPrepStartUnits.get(piece.id);
    if(saved&&piece.alive){piece.inField=saved.inField;piece.x=saved.x;piece.y=saved.y;piece.home={...saved.home};piece.hasMoved=false;piece.immobilized=0}
    else if(piece.inField)piece.inField=false;
  }
  riftRebuildPrepBoard();S.board.ep=null;S.lastMove=null;S.selected=null;S.legal=[];
  S.log.splice(riftPrepStartLogLength);renderLog();S.prepMoveUndo=[];riftPrepLeadMovesUsed=0;S.preMovesRemaining=S.level;S.prepLastMover=null;
  return true;
}

function riftEnsureTimedRoomKing(){
  const kings=S.white.filter(piece=>piece.alive&&piece.kind==='k'&&piece.isRoyal);
  let king=kings.find(piece=>piece.inField)||kings[0];
  if(!king){king=unit(`wK${Math.random().toString(36).slice(2,8)}`,'w','k',4,0,{isRoyal:true,isCore:true,inField:false});S.white.push(king)}
  for(const extra of kings)if(extra!==king){extra.isRoyal=false;extra.inField=false;for(const row of S.board)for(let x=0;x<8;x++)if(row[x]?.id===extra.id)row[x]=null}
  for(const row of S.board)for(let x=0;x<8;x++)if(row[x]?.id===king.id)row[x]=null;
  king.color='w';king.alive=true;king.isRoyal=true;king.kind='k';king.hasMoved=false;king.immobilized=0;
  if(fieldCost()+(king.inField?0:cost(king))>fieldCap()){
    const excess=S.white.filter(piece=>piece.alive&&piece.inField&&piece!==king&&!piece.isRoyal).sort((a,b)=>cost(b)-cost(a));
    for(const piece of excess){if(fieldCost()+(king.inField?0:cost(king))<=fieldCap())break;piece.inField=false;for(const row of S.board)for(let x=0;x<8;x++)if(row[x]?.id===piece.id)row[x]=null}
  }
  const home=king.home||{x:4,y:0};let target=inside(home.x,home.y)&&home.y<=3&&!S.board[home.y][home.x]?{x:home.x,y:home.y}:null;
  if(!target){for(let y=0;y<=3&&!target;y++)for(let x=0;x<8;x++)if(!S.board[y][x]){target={x,y};break}}
  if(!target){
    const displaced=S.board[0][4];if(displaced&&displaced.id!==king.id){const roster=S.white.find(piece=>piece.id===displaced.id);if(roster)roster.inField=false;S.board[0][4]=null}
    target={x:4,y:0};
  }
  king.inField=true;king.x=target.x;king.y=target.y;king.home={...target};S.board[target.y][target.x]=king;
  return hasFieldKing();
}

function riftRoomPrepLocallyValid(){
  const pieces=S.white.filter(piece=>piece.alive),royalKings=pieces.filter(piece=>piece.kind==='k'&&piece.isRoyal);
  if(!Number.isInteger(S.level)||S.level<1||S.level>6||!Number.isInteger(S.gold)||S.gold<0||S.gold>999||riftPrepLeadMovesUsed<0||riftPrepLeadMovesUsed>S.level||pieces.length>48||royalKings.length!==1||!hasFieldKing()||S.pendingAbilityUnits.length)return false;
  let total=0;const squares=new Set();
  for(const piece of pieces){
    if(!'pnbrqk'.includes(piece.kind)||!Number.isInteger(piece.star)||piece.star<1||piece.star>3||!Number.isInteger(piece.hp)||piece.hp<1||piece.hp>3||!Number.isInteger(piece.maxHp)||piece.maxHp<piece.hp||piece.maxHp>3)return false;
    if(piece.star===3&&!piece.ability)return false;
    if(piece.ability&&!ABILITY_OPTIONS[piece.kind]?.some(option=>option[0]===piece.ability))return false;
    if(piece.isRoyal&&piece.kind!=='k')return false;
    if(!piece.inField)continue;
    if(!/^[wb]_[A-Za-z0-9_-]{1,48}$/.test(`${S.playerColor}_${piece.id}`))return false;
    if(!Number.isInteger(piece.x)||!Number.isInteger(piece.y)||piece.x<0||piece.x>7||piece.y<0||piece.y>3)return false;
    const square=`${piece.x},${piece.y}`;if(squares.has(square))return false;squares.add(square);
    if(S.board[piece.y]?.[piece.x]?.id!==piece.id)return false;
    total+=cost(piece);
  }
  return total<=fieldCap();
}

function riftAutoChooseRoomAbilities(){
  for(const id of [...S.pendingAbilityUnits]){
    const piece=S.white.find(candidate=>candidate.id===id&&candidate.alive&&candidate.star===3),choice=ABILITY_OPTIONS[piece?.kind]?.[0];
    if(!piece||!choice)continue;
    piece.ability=choice[0];piece.maxHp=piece.kind==='k'&&choice[0]==='zombie'?3:2;piece.hp=piece.maxHp;
    S.pendingAbilityUnits=S.pendingAbilityUnits.filter(candidate=>candidate!==id);
  }
  for(const piece of S.white)if(piece.alive&&piece.star===3&&!piece.ability){const fallback=ABILITY_OPTIONS[piece.kind]?.[0];if(fallback){piece.ability=fallback[0];piece.maxHp=piece.kind==='k'&&fallback[0]==='zombie'?3:2;piece.hp=piece.maxHp}}
  S.pendingAbilityUnits=[];
}

function riftPrepareTimedRoomFallback(forceRestore=false){
  const previousMode=S.mode,previousColor=S.playerColor;S.mode='prep';S.playerColor='w';S.side='w';S.roomSelfReady=false;
  try{
    if(forceRestore)riftRestoreRoomPrepStart();
    riftAutoChooseRoomAbilities();
    if(!hasFieldKing())riftEnsureTimedRoomKing();
    if(!riftRoomPrepLocallyValid()){
      riftRestoreRoomPrepStart();riftAutoChooseRoomAbilities();riftEnsureTimedRoomKing();
    }
    if(!riftRoomPrepLocallyValid()){
      for(const piece of S.white)if(piece.alive&&!piece.isRoyal&&piece.inField&&piece.y>3){piece.inField=false;for(const row of S.board)for(let x=0;x<8;x++)if(row[x]?.id===piece.id)row[x]=null}
      for(const piece of S.white.filter(candidate=>candidate.alive&&candidate.inField&&!candidate.isRoyal).sort((a,b)=>cost(b)-cost(a))){if(fieldCost()<=fieldCap())break;piece.inField=false;for(const row of S.board)for(let x=0;x<8;x++)if(row[x]?.id===piece.id)row[x]=null}
      riftEnsureTimedRoomKing();
    }
    S.prepMoveUndo=[];riftPrepLeadMovesUsed=0;S.preMovesRemaining=S.level;S.selected=null;S.legal=[];
  }finally{S.mode=previousMode;S.playerColor=previousColor;S.side='w'}
  riftRoomPrepDeadline=null;S.statusText='정비 시간이 끝나 배치를 확정하고 라운드를 시작합니다.';render();readyRoom();
}

function riftRetryTimedRoomPrep(){
  if(!riftRoomPrepTimedOut||riftRoomPrepTimeoutRetry>=1||!riftRoomMaintenance||S.mode!=='roomPrep')return false;
  riftRoomPrepTimeoutRetry++;riftPrepareTimedRoomFallback(true);return true;
}

const riftHandleRoomBeforeTimedPrepRecovery=handleRoomMessage;
handleRoomMessage=function(message){
  if((message?.type==='error'||message?.type==='prep-error')&&riftRetryTimedRoomPrep())return;
  return riftHandleRoomBeforeTimedPrepRecovery(message);
};

const riftClickSquareBeforeRoomPrepSelection=clickSquare;
clickSquare=function(x,y){
  if(S.gameMode==='multi'&&riftRoomMaintenance&&S.mode==='roomPrep'){
    if(S.roomSelfReady){riftPlayRejectedActionBeep();return}
    const previousMode=S.mode,previousColor=S.playerColor;S.mode='prep';S.playerColor='w';S.side='w';
    try{return riftClickSquareBeforeRoomPrepSelection(x,y)}
    finally{S.mode=previousMode;S.playerColor=previousColor;render()}
  }
  return riftClickSquareBeforeRoomPrepSelection(x,y);
};

document.addEventListener('click',event=>{
  if(S.gameMode!=='multi'||!riftRoomMaintenance||S.mode!=='roomPrep')return;
  if(ignoreBoardClick&&event.target.closest('#board .sq, #benchList .unit-chip')){ignoreBoardClick=false;event.preventDefault();event.stopImmediatePropagation();return}
  const chip=event.target.closest('#benchList .unit-chip');
  if(chip){event.preventDefault();event.stopImmediatePropagation();if(S.roomSelfReady){riftPlayRejectedActionBeep();return}const piece=S.white.find(candidate=>candidate.id===chip.dataset.unitId&&candidate.alive&&!candidate.inField);if(!piece)return;S.selected=S.selected===piece.id?null:piece.id;S.legal=[];render();return}
  const cell=event.target.closest('#board .sq');if(!cell)return;
  event.preventDefault();event.stopImmediatePropagation();const square=squareIndex(cell.getAttribute('aria-label'));clickSquare(square.x,square.y);
},true);

let riftRejectedActionAudio=null;
function riftPlayRejectedActionBeep(){
  try{
    const AudioContextClass=window.AudioContext||window.webkitAudioContext;if(!AudioContextClass)return;
    if(!riftRejectedActionAudio)riftRejectedActionAudio=new AudioContextClass();
    const context=riftRejectedActionAudio,resumed=context.resume?.();resumed?.catch?.(()=>{});const start=context.currentTime;
    for(const [offset,frequency] of [[0,740],[0.12,520]]){
      const oscillator=context.createOscillator(),gain=context.createGain(),time=start+offset;
      oscillator.type='square';oscillator.frequency.setValueAtTime(frequency,time);
      gain.gain.setValueAtTime(0.0001,time);gain.gain.exponentialRampToValueAtTime(0.055,time+0.012);gain.gain.exponentialRampToValueAtTime(0.0001,time+0.085);
      oscillator.connect(gain);gain.connect(context.destination);oscillator.start(time);oscillator.stop(time+0.09);
    }
  }catch{}
}

const riftToastBeforeRejectedBeeps=toast;
toast=function(message){
  const warning=/선택하세요|입력하세요|연결에 실패|서버 연결 실패|연결할 수 없|불가|불가능|못합니다|부족|초과|없습니다|없어요|없는 수|필요합니다|필요하세요|올바르지|유효하지|행마법에 맞지|이동할 수 없|배치할 수 없|시작할 수 없|한도|다시 정비|기다려 주세요|할 수 없습니다|안 됩니다|않습니다|실패했습니다|막혀 있습니다|킹을.*배치|합법.*남았|비어 있는|빈칸|유효한 칸|다른 진영|먼저.*하세요|확인해 주세요|node\.js/i.test(String(message));
  if(warning){riftPlayRejectedActionBeep();return}
  return riftToastBeforeRejectedBeeps(message);
};

function riftUpdateRoundProgress(){
  const bar=$('roundProgress'),fill=$('roundProgressFill'),label=$('roundProgressLabel'),value=$('roundProgressValue');
  if(!bar||!fill||!label||!value)return;
  const active=(S.gameMode==='single'&&S.mode==='battle')||(S.gameMode==='multi'&&S.mode==='roomBattle');
  const limit=currentStageLimit();
  if(!active||!Number.isFinite(limit)||document.body.classList.contains('start-screen')){bar.hidden=true;return}
  let progress=S.stageMoves;
  if(S.gameMode==='single'&&S.side==='b'&&!S.pendingExtra)progress-=0.5;
  if(S.gameMode==='multi'&&S.side==='b'&&!S.pendingExtra)progress+=0.5;
  progress=Math.max(0,Math.min(limit,progress));
  const shown=Number(progress.toFixed(1)),percent=Math.round(shown/limit*100);
  const phase=PHASES[S.round-1]||'라운드';
  bar.hidden=false;bar.setAttribute('aria-valuenow',String(percent));bar.setAttribute('aria-valuetext',`${phase} ${shown} / ${limit}수`);
  label.textContent=`${phase} 진행`;value.textContent=`${shown} / ${limit}수`;fill.style.width=`${percent}%`;
}
const riftRenderBeforeRoundProgress=render;
render=function(...args){const result=riftRenderBeforeRoundProgress(...args);riftUpdateRoundProgress();return result};
riftUpdateRoundProgress();

// Black multiplayer prep uses a white-oriented private board internally, so
// keep that normalized board upright and draw the player's pieces in black.
const riftRenderBeforeBlackRoomPrepView=render;
render=function(...args){
  const result=riftRenderBeforeBlackRoomPrepView(...args);
  if(S.gameMode==='multi'&&riftRoomMaintenance&&S.mode==='roomPrep'&&S.playerColor==='b'){
    const board=$('board'),wrap=board.closest('.board-wrap');
    board.classList.remove('black-view','black-player-view');wrap?.classList.remove('black-view');
    for(const cell of board.children){
      const square=squareIndex(cell.getAttribute('aria-label')),piece=S.board?.[square.y]?.[square.x],glyph=cell.querySelector('.piece');
      if(!piece||!glyph)continue;
      if(!putPieceArtwork(glyph,piece.kind,'b')){glyph.textContent=icon(piece.kind,'b');glyph.classList.remove('w','b');glyph.classList.add('b')}
    }
  }
  return result;
};

// A single, consistent click path for field pieces in both maintenance modes.
function riftHandlePrivatePrepSquareClick(x,y){
  const roomPrep=S.gameMode==='multi'&&riftRoomMaintenance&&S.mode==='roomPrep';
  const singlePrep=S.gameMode==='single'&&S.mode==='prep';
  if(!roomPrep&&!singlePrep)return false;
  if(roomPrep&&S.roomSelfReady){riftPlayRejectedActionBeep();return true}
  const oldMode=S.mode,oldColor=S.playerColor,oldSide=S.side;
  if(roomPrep){S.mode='prep';S.playerColor='w'}
  S.side='w';
  try{
    const target=S.board?.[y]?.[x]||null;
    const selected=typeof S.selected==='string'?S.white.find(piece=>piece.id===S.selected&&piece.alive):null;
    if(selected?.inField){
      if(selected.x===x&&selected.y===y){S.selected=null;S.legal=[]}
      else{
        const move=prepMovesFrom(selected.id).find(candidate=>candidate.tx===x&&candidate.ty===y);
        if(move)executePrepMove(move);
        else if(target?.color==='w'){S.selected=target.id;S.legal=prepMovesFrom(target.id)}
        else toast('선택한 기물의 합법 이동 칸을 선택하세요.');
      }
    }else if(selected){
      if(target?.color==='w'){S.selected=target.id;S.legal=prepMovesFrom(target.id)}
      else if(!target&&deploySelected(x,y)){S.selected=null;S.legal=[]}
      else toast('대기석 기물은 비어 있는 기본 칸에만 배치할 수 있습니다.');
    }else if(target?.color==='w'){
      S.selected=target.id;S.legal=prepMovesFrom(target.id);
    }else{S.selected=null;S.legal=[]}
  }finally{S.mode=oldMode;S.playerColor=oldColor;S.side=oldSide}
  render();
  return true;
}
const riftClickBeforePrivatePrepSelection=clickSquare;
clickSquare=function(x,y){
  if(riftHandlePrivatePrepSquareClick(x,y))return;
  return riftClickBeforePrivatePrepSelection(x,y);
};

let riftRoundAnnouncementTimer=null;
function showRoundAnnouncement(round){
  const panel=$('roundAnnouncement'),text=$('roundAnnouncementText');if(!panel||!text)return;
  const phase=({1:'오프닝',2:'미들',3:'라스트',4:'엔딩'})[round]||'게임';
  text.textContent=`${phase} 게임 시작`;panel.hidden=false;panel.classList.remove('show');
  void panel.offsetWidth;panel.classList.add('show');
  if(riftRoundAnnouncementTimer)clearTimeout(riftRoundAnnouncementTimer);
  riftRoundAnnouncementTimer=window.setTimeout(()=>{panel.hidden=true;panel.classList.remove('show')},1700);
}

const riftNewGameBeforeAnnouncement=newGame;
newGame=function(...args){const result=riftNewGameBeforeAnnouncement(...args);if(S.gameMode==='single'&&S.mode==='battle'&&S.round===1)showRoundAnnouncement(1);return result};

const riftEnglishRoundNames={1:'Opening',2:'Mid',3:'Last',4:'End'};
const riftRenderBeforeConciseRoundUi=render;
render=function(...args){
  const result=riftRenderBeforeConciseRoundUi(...args);
  const activeBattle=(S.gameMode==='single'&&S.mode==='battle')||(S.gameMode==='multi'&&S.mode==='roomBattle');
  const privateMaintenance=(S.gameMode==='single'&&S.mode==='prep')||(S.gameMode==='multi'&&S.mode==='roomPrep'&&riftRoomMaintenance);
  const title=$('boardTitle'),subtitle=$('boardSub');
  if(activeBattle){
    title.textContent=`${riftEnglishRoundNames[S.round]||'Game'} - Lv ${S.level}`;title.hidden=false;
    subtitle.textContent='';subtitle.hidden=true;
  }else if(privateMaintenance){
    title.textContent='';title.hidden=true;subtitle.textContent='';subtitle.hidden=true;
  }else{title.hidden=false;subtitle.hidden=false}
  const exit=$('roomPrepExit');
  exit.hidden=!(S.gameMode==='multi'&&S.mode==='roomPrep'&&S.round===1&&!document.body.classList.contains('start-screen'));
  return result;
};
$('roomPrepExit').onclick=()=>returnToRoomLobby(true);

const riftRoomMessageBeforeForfeitUi=handleRoomMessage;
handleRoomMessage=function(message){
  const result=riftRoomMessageBeforeForfeitUi(message);
  if(message?.type==='start'&&S.gameMode==='multi'&&S.mode==='roomBattle'){S.statusText='';render()}
  return result;
};

/* A stealth bishop stays in the authoritative position, but is omitted from
   the opposing player's board view until the game ends. */
const riftRenderBoardBeforeStealthView = renderBoard;
renderBoard = function (...args) {
  const result = riftRenderBoardBeforeStealthView(...args);
  if (!['battle','roomBattle'].includes(S.mode) || !['single','multi'].includes(S.gameMode)) return result;
  const viewerColor = S.gameMode === 'single' ? 'w' : S.playerColor;
  const board = $('board');
  for (const cell of board.children) {
    const square = squareIndex(cell.getAttribute('aria-label'));
    const piece = S.board?.[square.y]?.[square.x];
    const concealed = piece?.kind === 'b' && piece.ability === 'stealth' && piece.color !== viewerColor;
    cell.classList.toggle('stealth-concealed', !!concealed);
    if (concealed) {
      cell.classList.remove('last','selected','legal','capture');
      cell.replaceChildren();
    }
  }
  if (S.lastMove?.moverStealth && S.lastMove.moverColor !== viewerColor) {
    board.querySelector(`[aria-label="${coord(S.lastMove.fx,S.lastMove.fy)}"]`)?.classList.remove('last');
    board.querySelector(`[aria-label="${coord(S.lastMove.tx,S.lastMove.ty)}"]`)?.classList.remove('last');
  }
  return result;
};

/* Keep the move identity beside the normal move record so the opponent's UI
   can omit an invisible bishop move without changing the actual game state. */
const riftApplyLiveMoveBeforeStealthHistory = applyLiveMove;
applyLiveMove = function (move, ...args) {
  const moving = S.board?.[move.fy]?.[move.fx];
  const result = riftApplyLiveMoveBeforeStealthHistory(move, ...args);
  if (moving && S.lastMove) {
    S.lastMove = {
      ...S.lastMove,
      moverId: moving.id,
      moverColor: moving.color,
      moverStealth: moving.kind === 'b' && moving.ability === 'stealth'
    };
  }
  return result;
};

const riftAddLogBeforeStealthHistory = addLog;
addLog = function (...args) {
  const result = riftAddLogBeforeStealthHistory(...args);
  const entry = S.log?.[S.log.length - 1];
  const lastMove = S.lastMove;
  if (entry && lastMove?.moverStealth && entry.color === lastMove.moverColor) entry.stealthMove = true;
  return result;
};

const riftRenderLogBeforeStealthFilter = renderLog;
renderLog = function (...args) {
  if (!['single','multi'].includes(S.gameMode)) return riftRenderLogBeforeStealthFilter(...args);
  const viewerColor = S.gameMode === 'single' ? 'w' : S.playerColor;
  const fullLog = S.log;
  S.log = fullLog.filter(entry => !(entry.stealthMove && entry.color !== viewerColor));
  try { return riftRenderLogBeforeStealthFilter(...args); }
  finally { S.log = fullLog; }
};

const RIFT_GLOSSARY_KINDS = ['p','n','b','r','q','k'];
let riftGlossaryPreviousNodes = [];
let riftGlossaryWasStartScreen = false;

function riftRenderGlossaryCategory(kind) {
  const host = $('glossaryEntries');
  const options = ABILITY_OPTIONS[kind] || [];
  host.innerHTML = options.map(([, name, description]) =>
    `<article class="glossary-entry"><h3>${name}</h3><p>${description}</p></article>`
  ).join('') || '<p class="hint">아직 등록된 특성이 없습니다.</p>';
  $('glossaryTabs').querySelectorAll('[data-kind]').forEach(button => {
    button.classList.toggle('active', button.dataset.kind === kind);
    button.setAttribute('aria-selected', button.dataset.kind === kind ? 'true' : 'false');
  });
}

function openGlossary() {
  const host = $('modalHost');
  riftGlossaryPreviousNodes = [...host.childNodes];
  riftGlossaryWasStartScreen = document.body.classList.contains('start-screen');
  const tabs = RIFT_GLOSSARY_KINDS.map(kind =>
    `<button type="button" class="glossary-tab" role="tab" data-kind="${kind}" aria-selected="false"><span class="glossary-piece-image" data-kind="${kind}"></span> ${NAME[kind]}</button>`
  ).join('');
  host.innerHTML = `<div class="overlay"><section class="modal glossary-modal" role="dialog" aria-modal="true" aria-labelledby="glossaryTitle"><button type="button" class="modal-close" id="closeGlossaryButton" aria-label="사전 닫기">×</button><div class="eyebrow">PIECE ENCYCLOPEDIA</div><h2 id="glossaryTitle">3성 특성 사전</h2><p class="glossary-intro">기물을 ★3으로 합성하면 특성 하나를 선택할 수 있어요. 기물 종류를 눌러 특성과 효과를 확인하세요.</p><div class="glossary-tabs" id="glossaryTabs" role="tablist" aria-label="기물 종류">${tabs}</div><div id="glossaryEntries" class="glossary-entry-list" role="tabpanel"></div><button type="button" class="btn full" id="closeGlossaryFooter">닫기</button></section></div>`;
  $('glossaryTabs').querySelectorAll('.glossary-piece-image').forEach(glyph => putPieceArtwork(glyph, glyph.dataset.kind, 'w'));
  $('closeGlossaryButton').onclick = closeGlossary;
  $('closeGlossaryFooter').onclick = closeGlossary;
  $('glossaryTabs').querySelectorAll('[data-kind]').forEach(button => {
    button.onclick = () => riftRenderGlossaryCategory(button.dataset.kind);
  });
  riftRenderGlossaryCategory('p');
}

function closeGlossary() {
  const host = $('modalHost');
  host.replaceChildren(...riftGlossaryPreviousNodes);
  riftGlossaryPreviousNodes = [];
  if (riftGlossaryWasStartScreen) showStartMenu();
}

const RIFT_TUTORIAL_STEPS = [
  { selector:'#board', label:'기본 규칙', title:'체스판에서 대국해요', text:'기물은 체스의 기본 행마법으로 움직입니다. 상대 킹이 체크메이트되면 그 라운드는 즉시 끝나요. 기물은 잡히면 사라지고, 성급이 오른 기물은 목숨이 더 많습니다.' },
  { selector:'#phasePill', label:'라운드 흐름', title:'네 단계로 이어집니다', text:'Opening은 8수, Mid는 14수, Last는 20수를 두면 정비로 넘어갑니다. End는 승부가 날 때까지 진행해요. 대국은 최대 5분, 정비는 최대 2분입니다.' },
  { selector:'.economy', label:'레벨과 골드', title:'레벨로 더 큰 군대를 꾸려요', text:'레벨이 오르면 필드 코스트 한도와 정비 때 둘 수 있는 선행 수가 늘어요. 기물 비용이 한도를 넘으면 배치할 수 없습니다. 남은 골드는 10골드마다 이자 1골드, 최대 5골드를 받아요.' },
  { selector:'#offers', label:'상점', title:'필요한 기물을 영입해요', text:'상점은 네 칸입니다. 기물을 사면 그 칸은 비고, 리롤하거나 다음 정비가 시작될 때 새로 채워집니다. 구매한 기물은 대기석에 들어옵니다.' },
  { selector:'#benchSection', label:'대기석', title:'대기석에서 합성하고 배치해요', text:'같은 종류와 성급의 기물 3개가 대기석에 모이면 ★2로 자동 합성됩니다. ★2 두 개는 ★3이 되고 특성을 고릅니다. 기물을 대기석에서 보드로 드래그해 배치할 수 있어요.' },
  { selector:'#levelNote', label:'정비', title:'다음 라운드를 준비해요', text:'정비 중 기본 기물은 허용된 시작 칸 사이에서 무료로 옮길 수 있어요. 그 밖의 합법 수는 레벨만큼만 둘 수 있습니다. 폰은 같은 열에 겹치지 않게 배치하고, 초기화하면 정비를 시작한 위치로 돌아갑니다.' },
  { selector:'#board', label:'조작', title:'클릭하거나 드래그하세요', text:'기물을 한 번 눌러 선택하고, 한 번 더 눌러 선택을 해제할 수 있어요. 기물을 끌면 가능한 칸이 표시되고, 그 칸에 놓으면 이동합니다. 대기석 기물도 보드로 끌어 배치할 수 있습니다.' },
  { selector:'.log-panel', label:'기록과 승패', title:'기록은 언제든, 평가는 대국 뒤에', text:'수 기록은 진행 중에도 볼 수 있고, 수 평가와 엔진 평가는 게임이 끝난 뒤 복기에서 열립니다. 체크메이트나 시간 초과로 승패가 정해지며, 상대가 나가면 기권승으로 처리됩니다.' },
  { selector:'#glossaryButton', label:'특성 사전', title:'특성은 사전에서 다시 볼 수 있어요', text:'화면 위쪽 책 아이콘을 눌러 언제든 기물별 ★3 특성을 확인하세요. 이제 메뉴로 돌아가 원하는 모드로 시작해 보세요.' }
];
let riftTutorialIndex = -1;
let riftTutorialWasStartScreen = false;

function startTutorial() {
  riftTutorialWasStartScreen = document.body.classList.contains('start-screen');
  S = initialState();S.board = makeBoard();freshOffers();recordPosition();S.mode = 'tutorial';render();
  document.body.classList.remove('start-screen');
  riftTutorialIndex = 0;
  $('modalHost').innerHTML = '<div class="tutorial-shade" id="tutorialShade"></div><div class="tutorial-focus" id="tutorialFocus"></div><section class="tutorial-card" id="tutorialCard" role="dialog" aria-modal="true" aria-live="polite"><div class="eyebrow" id="tutorialLabel"></div><h2 id="tutorialTitle"></h2><p id="tutorialText"></p><div class="tutorial-count" id="tutorialCount"></div><div class="tutorial-actions"><button type="button" class="btn ghost" id="tutorialExit">나가기</button><button type="button" class="btn" id="tutorialPrevious">이전</button><button type="button" class="btn primary" id="tutorialNext">다음</button></div></section>';
  $('tutorialExit').onclick = endTutorial;
  $('tutorialPrevious').onclick = () => { if (riftTutorialIndex > 0) { riftTutorialIndex--; riftRenderTutorialStep(); } };
  $('tutorialNext').onclick = () => {
    if (riftTutorialIndex + 1 >= RIFT_TUTORIAL_STEPS.length) endTutorial();
    else { riftTutorialIndex++; riftRenderTutorialStep(); }
  };
  riftRenderTutorialStep();
}

function riftRenderTutorialStep() {
  const step = RIFT_TUTORIAL_STEPS[riftTutorialIndex];
  if (!step) return;
  const target = document.querySelector(step.selector);
  target?.scrollIntoView({ behavior:'auto', block:'center', inline:'center' });
  $('tutorialLabel').textContent = step.label;
  $('tutorialTitle').textContent = step.title;
  $('tutorialText').textContent = step.text;
  $('tutorialCount').textContent = `${riftTutorialIndex + 1} / ${RIFT_TUTORIAL_STEPS.length}`;
  $('tutorialPrevious').disabled = riftTutorialIndex === 0;
  $('tutorialNext').textContent = riftTutorialIndex + 1 === RIFT_TUTORIAL_STEPS.length ? '메뉴로' : '다음';
  const rect = target?.getBoundingClientRect();
  const shade = $('tutorialShade'), focus = $('tutorialFocus'), card = $('tutorialCard');
  if (!rect || rect.width < 1 || rect.height < 1) {
    shade.style.setProperty('--spot-x','50%');shade.style.setProperty('--spot-y','45%');
    shade.style.setProperty('--spot-rx','150px');shade.style.setProperty('--spot-ry','90px');
    focus.style.display='none';
  } else {
    const x=rect.left+rect.width/2,y=rect.top+rect.height/2;
    shade.style.setProperty('--spot-x',`${x}px`);shade.style.setProperty('--spot-y',`${y}px`);
    shade.style.setProperty('--spot-rx',`${Math.min(innerWidth/2,rect.width/2+22)}px`);
    shade.style.setProperty('--spot-ry',`${Math.min(innerHeight/2,rect.height/2+20)}px`);
    focus.style.display='block';focus.style.left=`${rect.left-7}px`;focus.style.top=`${rect.top-7}px`;
    focus.style.width=`${rect.width+14}px`;focus.style.height=`${rect.height+14}px`;
  }
  card.style.top='auto';card.style.bottom='auto';
  if (rect && rect.top+rect.height/2 > innerHeight*.45) card.style.top=`max(12px, env(safe-area-inset-top))`;
  else card.style.bottom=`max(12px, env(safe-area-inset-bottom))`;
}

function endTutorial() {
  riftTutorialIndex = -1;
  $('modalHost').innerHTML = '';
  S.mode = 'menu';S.selected = null;S.legal = [];renderClockDisplay();
  if (riftTutorialWasStartScreen) { document.body.classList.add('start-screen');showStartMenu(); }
}

// Capacity and upgrade prices keep the level route useful while leaving room
// for spending on rerolls, purchases, and star upgrades.
const RIFT_FIELD_CAP_BY_LEVEL = Object.freeze({1:41,2:44,3:48,4:55,5:65,6:80});
const RIFT_LEVEL_UP_PRICES = Object.freeze({1:8,2:11,3:16,4:23,5:32});
fieldCap=function(){return RIFT_FIELD_CAP_BY_LEVEL[S.level]||41};
botFieldCap=function(){return RIFT_FIELD_CAP_BY_LEVEL[S.botLevel]||41};
levelPrice=function(level){return RIFT_LEVEL_UP_PRICES[level]||45};

function riftShopWeights(level){
  const step=Math.max(0,Math.min(5,level-1));
  return{p:48-step,n:16+step*.2,b:16+step*.2,r:10+step*.2,q:5+step*.2,k:5+step*.2};
}
function riftRollShop(level,seed){
  const weights=riftShopWeights(level),kinds=Object.keys(weights),total=Object.values(weights).reduce((sum,value)=>sum+value,0);
  const offerSeed=(seed*9301+49297)%233280;let rollSeed=offerSeed;
  const rnd=()=>{rollSeed=(rollSeed*9301+49297)%233280;return rollSeed/233280};
  const offers=[];
  for(let i=0;i<4;i++){
    let roll=rnd()*total,kind=kinds.find(candidate=>(roll-=weights[candidate])<0)||'p';
    offers.push({kind,price:BUY_PRICE[kind]});
  }
  return{seed:offerSeed,offers};
}
freshOffers=function(){
  const result=riftRollShop(S.level,randomOfferSeed());S.offerSeed=result.seed;S.offers=result.offers;
};
botMakeOffers=function(){
  const result=riftRollShop(S.botLevel,S.botOfferSeed);S.botOfferSeed=result.seed;S.botOffers=result.offers;
};

const RIFT_VOLUME_STORAGE_KEY='chessRiftVolume';
function riftReadVolume(){
  try{const stored=localStorage.getItem(RIFT_VOLUME_STORAGE_KEY);if(stored===null)return 3;const level=Number(stored);return Number.isInteger(level)&&level>=0&&level<=5?level:3}
  catch{return 3}
}
let riftVolumeLevel=riftReadVolume();
function riftVolumeRatio(){return .62*riftVolumeLevel/5}
function riftSyncVolumeControl(){
  const value=$('volumeValue'),battery=$('volumeBattery'),toggle=$('volumeSettingsButton'),panel=$('volumePanel');
  if(value)value.textContent=`${riftVolumeLevel} / 5`;
  if(battery)for(const button of battery.querySelectorAll('[data-level]')){
    const level=Number(button.dataset.level);
    button.classList.toggle('active',riftVolumeLevel>0&&level>0&&level<=riftVolumeLevel);
    button.setAttribute('aria-pressed',String(level===riftVolumeLevel));
  }
  if(toggle&&panel){toggle.setAttribute('aria-expanded',String(!panel.hidden));toggle.setAttribute('aria-label',panel.hidden?'음량 설정 열기':'음량 설정 닫기')}
}
function setGameVolume(level){
  const next=Number(level);if(!Number.isInteger(next)||next<0||next>5)return;
  riftVolumeLevel=next;try{localStorage.setItem(RIFT_VOLUME_STORAGE_KEY,String(next))}catch{}
  for(const audio of chessComAudioCache.values())audio.volume=riftVolumeRatio();
  riftSyncVolumeControl();
}
function toggleVolumeSettings(){
  const panel=$('volumePanel');if(!panel)return;panel.hidden=!panel.hidden;riftSyncVolumeControl();
}
function closeVolumeSettings(){const panel=$('volumePanel');if(panel&&!panel.hidden){panel.hidden=true;riftSyncVolumeControl()}}
playChessComSound=function(name){
  if(name==='checkmate'){playChessComSound('check');window.setTimeout(()=>playChessComSound('end'),260);return}
  const file=chessComSoundFiles[name];if(!file)return;
  let audio=chessComAudioCache.get(name);
  if(!audio){audio=new Audio(chessComSoundBase+file);audio.preload='auto';chessComAudioCache.set(name,audio)}
  try{audio.volume=riftVolumeRatio();audio.currentTime=0;const playing=audio.play();if(playing?.catch)playing.catch(()=>{})}catch{}
};
const riftVolumeBattery=$('volumeBattery');
if(riftVolumeBattery)riftVolumeBattery.addEventListener('click',event=>{const button=event.target.closest('[data-level]');if(button)setGameVolume(button.dataset.level)});
const riftVolumeButton=$('volumeSettingsButton');
if(riftVolumeButton)riftVolumeButton.addEventListener('click',toggleVolumeSettings);
document.addEventListener('pointerdown',event=>{if(!$('volumeSettings')?.contains(event.target))closeVolumeSettings()});
document.addEventListener('keydown',event=>{if(event.key==='Escape')closeVolumeSettings()});
riftSyncVolumeControl();
const riftRenderWithCurrentUpgradePrice=render;
render=function(...args){
  const result=riftRenderWithCurrentUpgradePrice(...args);
  if(S.level<6){const button=$('levelBtn');if(button)button.innerHTML=`레벨업 <span class="cost">${levelPrice(S.level)}G</span>`}
  return result;
};
freshOffers();
render();
