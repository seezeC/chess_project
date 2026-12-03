/* Capture bounty income and clear setup moves between rounds. */
(function () {
  const CAPTURE_GOLD = 1;
  const LOST_PIECE_GOLD = 2;

  function removedEnemyPieces(beforePieces, actorColor, afterBoard) {
    const afterIds = new Set((afterBoard || []).flat().filter(Boolean).map(piece => piece.id));
    return beforePieces.filter(piece =>
      piece &&
      piece.color !== actorColor &&
      piece.kind !== 'decoy' &&
      !piece.ephemeral &&
      !afterIds.has(piece.id)
    );
  }

  const applyLiveMoveBeforeCaptureIncome = applyLiveMove;
  applyLiveMove = function (move, ...args) {
    if (S.gameMode !== 'single' || S.mode !== 'battle') {
      return applyLiveMoveBeforeCaptureIncome(move, ...args);
    }
    const moving = S.board?.[move?.fy]?.[move?.fx];
    const actorColor = moving?.color;
    const beforePieces = (S.board || []).flat().filter(Boolean).map(piece => ({
      id: piece.id,
      color: piece.color,
      kind: piece.kind,
      ephemeral: !!piece.ephemeral
    }));
    const result = applyLiveMoveBeforeCaptureIncome(move, ...args);
    awardSingleCaptureIncome(beforePieces, actorColor);
    return result;
  };

  function awardSingleCaptureIncome(beforePieces, actorColor) {
    const victims = removedEnemyPieces(beforePieces, actorColor, S.board);
    if (!victims.length) return;
    const playerColor = S.playerColor || 'w';
    let playerGold = 0, botGold = 0, captureGold = 0, compensationGold = 0;
    for (const victim of victims) {
      if (victim.color === playerColor) {
        playerGold += LOST_PIECE_GOLD;
        botGold += CAPTURE_GOLD;
        compensationGold += LOST_PIECE_GOLD;
      } else {
        playerGold += CAPTURE_GOLD;
        botGold += LOST_PIECE_GOLD;
        captureGold += CAPTURE_GOLD;
      }
    }
    S.roundEarned = (S.roundEarned || 0) + playerGold;
    S.botRoundEarned = (S.botRoundEarned || 0) + botGold;
    S.captureBountyGold = (S.captureBountyGold || 0) + captureGold;
    S.captureCompensationGold = (S.captureCompensationGold || 0) + compensationGold;
  }

  const handleAbilitySquareBeforeCaptureIncome = handleAbilitySquare;
  handleAbilitySquare = function (x, y, ...args) {
    if (S.gameMode !== 'single' || S.mode !== 'battle') {
      return handleAbilitySquareBeforeCaptureIncome(x, y, ...args);
    }
    const actorColor = S.side;
    const beforePieces = (S.board || []).flat().filter(Boolean).map(piece => ({
      id: piece.id,
      color: piece.color,
      kind: piece.kind,
      ephemeral: !!piece.ephemeral
    }));
    const result = handleAbilitySquareBeforeCaptureIncome(x, y, ...args);
    awardSingleCaptureIncome(beforePieces, actorColor);
    return result;
  };

  const prepSummaryBeforeCaptureIncome = prepSummary;
  prepSummary = function (...args) {
    const summary = prepSummaryBeforeCaptureIncome(...args);
    const bounty = Number(S.captureBountyGold) || 0;
    const compensation = Number(S.captureCompensationGold) || 0;
    if (!summary || (!bounty && !compensation)) return summary;
    const combined = Number(S.settlement?.playEarned ?? S.settlement?.earned) || 0;
    const quality = combined - bounty - compensation;
    return summary.replace(`플레이 ${combined}G`, `플레이 ${quality}G + 포획 ${bounty}G + 피격 보상 ${compensation}G`);
  };

  function resetCaptureIncome() {
    S.captureBountyGold = 0;
    S.captureCompensationGold = 0;
  }

  const newGameBeforeCaptureIncome = newGame;
  newGame = function (...args) {
    const result = newGameBeforeCaptureIncome(...args);
    riftPrepStartUnits = null;
    resetCaptureIncome();
    return result;
  };

  const openNextRoundBeforeCaptureIncome = openNextRound;
  openNextRound = function (...args) {
    const oldRound = S.round;
    const result = openNextRoundBeforeCaptureIncome(...args);
    if (S.round > oldRound && S.mode === 'battle') resetCaptureIncome();
    return result;
  };

  const endRoundBeforePrepBaseline = endRound;
  endRound = function (...args) {
    const shouldRestoreSingle = S.gameMode === 'single' && S.mode === 'battle' && S.round < 4;
    const prepBaseline = shouldRestoreSingle && riftPrepStartUnits instanceof Map ? riftPrepStartUnits : null;
    const result = endRoundBeforePrepBaseline(...args);
    if (!shouldRestoreSingle || S.mode !== 'prep' || !prepBaseline) return result;

    for (const piece of S.white.concat(S.black)) {
      const saved = prepBaseline.get(piece.id);
      if (!saved?.inField || !piece.alive || !piece.inField) continue;
      piece.x = saved.x;
      piece.y = saved.y;
      piece.home = { ...(saved.home || { x: saved.x, y: saved.y }) };
      piece.hasMoved = false;
      piece.immobilized = 0;
    }
    riftRebuildPrepBoard();
    S.board.ep = null;
    S.lastMove = null;
    S.halfmoveClock = 0;
    S.selected = null;
    S.legal = [];
    S.preMovesRemaining = S.level;
    S.prepMoveUndo = [];
    riftPrepLeadMovesUsed = 0;
    S.prepLastMover = null;

    if (S.gameMode === 'single') {
      S.botPrepBoard = cloneBoard(S.board);
      S.botPreMovesRemaining = S.botLevel;
      botPrepFreeMovesUsed = new Set();
      playHiddenBotPrepMoves();
    }
    riftCapturePrepStart();
    render();
    return result;
  };

  const deployBeforePrepBaseline = deploySelected;
  deploySelected = function (x, y, ...args) {
    const piece = S.white?.find(candidate => candidate.id === S.selected);
    const result = deployBeforePrepBaseline(x, y, ...args);
    const inMaintenance = S.mode === 'prep' || (S.gameMode === 'multi' && riftRoomMaintenance && S.mode === 'roomPrep');
    if (result && piece && inMaintenance && riftPrepStartUnits instanceof Map) {
      riftPrepStartUnits.set(piece.id, { inField: true, x, y, home: { x, y } });
    }
    return result;
  };

  const prepareRoomRoundBeforePrepBaseline = riftPrepareRoomRound;
  riftPrepareRoomRound = function (message, ...args) {
    if (riftPrepStartUnits instanceof Map) {
      const opening = new Map(riftRoomBattleOpening || []);
      const own = S.playerColor === 'w' ? S.white : S.black;
      for (const piece of own) {
        const saved = riftPrepStartUnits.get(piece.id);
        if (!saved?.inField) continue;
        opening.set(piece.id, {
          x: saved.x,
          y: S.playerColor === 'w' ? saved.y : 7 - saved.y
        });
      }
      riftRoomBattleOpening = opening;
    }
    return prepareRoomRoundBeforePrepBaseline(message, ...args);
  };

  const handleRoomMessageBeforeCaptureIncome = handleRoomMessage;
  handleRoomMessage = function (message, ...args) {
    if (message?.type === 'capture-gold') {
      if (S.gameMode === 'multi') {
        const side = S.playerColor;
        const reward = Math.max(0, Number(message.rewards?.[side]) || 0);
        if (reward) {
          riftRoomRoundEarned = (Number(riftRoomRoundEarned) || 0) + reward;
          S.captureBountyGold = (S.captureBountyGold || 0) + (Number(message.captures?.[side]) || 0);
          S.captureCompensationGold = (S.captureCompensationGold || 0) + 2 * (Number(message.losses?.[side]) || 0);
          render();
        }
      }
      return;
    }
    if (message?.type === 'start' && message.round === 1) {
      riftPrepStartUnits = null;
      resetCaptureIncome();
    }
    if (message?.type === 'start' && message.round > 1) resetCaptureIncome();
    return handleRoomMessageBeforeCaptureIncome(message, ...args);
  };
})();