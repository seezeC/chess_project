/* Extra three-star traits and the free-form trait lab. */
for (const [id, name, description] of [
  ['vanguard','선봉대장','이 폰이 움직일 때마다 후방의 빈칸에 임시 폰을 소환합니다. 임시 폰은 라운드가 끝나면 사라집니다.'],
  ['little-bishop','리틀 비숍','앞 대각선 한 칸으로 이동하며, 빈칸 이동과 잡기를 모두 할 수 있습니다.'],
  ['bulldozer','불도저','이 폰이 수를 마치면 한 칸 전진합니다. 앞에 적이 있으면 자동으로 잡습니다.'],
  ['revolution','혁명','혁명 폰과 필드의 ★2 폰 7개가 있으면 비폰 군대를 정리하고, 특성 선택 전인 ★3 폰 15개를 받으며 폰만 배치할 수 있습니다.'],
]) ABILITY_OPTIONS.p.push([id, name, description]);
for (const [id, name, description] of [
  ['windmill','풍차','비숍과 룩의 행마법을 한 번씩 번갈아 사용합니다.'],
  ['sniper','저격수','라운드마다 한 번, 체스판의 킹을 제외한 적 기물 하나를 제거합니다.'],
  ['wizard','마법사','비숍의 시야에 있는 기물을 골라 비숍의 시야 내 빈칸으로 보냅니다. 비숍은 움직이지 않고 턴을 넘깁니다.'],
  ['fusion','퓨전','퓨전 비숍 둘이 필드에 함께 올라오면 하나로 합쳐집니다. 남은 비숍은 대각선 비숍 이동과 킹의 한 칸 이동 범위를 함께 사용합니다.'],
]) ABILITY_OPTIONS.b.push([id, name, description]);
for (const [id, name, description] of [
  ['assassin-knight','암살자','기물을 잡으면 원래 위치로 돌아옵니다.'],
  ['mount','지게꾼','아군 기물을 나이트에 태워 함께 움직일 수 있습니다. 탑승 기물은 나이트가 잡히지 않는 한 공격받지 않습니다.'],
  ['mad-knight','광마','누적 3회 포획 뒤 활성화됩니다. 활성화 후 포획하면 한 번 더 움직입니다.'],
  ['ring','링','링 나이트 두 개가 만드는 정사각형 안의 아군(나이트 제외)은 한 번 더 움직입니다.'],
]) ABILITY_OPTIONS.n.push([id, name, description]);
for (const [id, name, description] of [
  ['mace','철퇴','룩은 최대 3칸 이동합니다. 두 번 움직일 때마다 수직 이동은 좌우, 수평 이동은 상하 한 칸을 함께 공격합니다.'],
  ['paladin','성기사','룩의 상하좌우 한 칸이 성역이 됩니다. 적은 성역에 들어가거나 빠져나갈 수 없고, 룩은 대각선 공격으로만 잡힙니다.'],
  ['gate','게이트','룩이 모서리에 있으면 자기 차례가 끝날 때 자기 진영 절반의 빈칸에 1성 폰을 소환합니다.'],
  ['magnet','자기장','자기장 룩 두 개가 같은 행이나 열에 놓이면 사이에 있는 적 기물을 한 번 공격합니다.'],
]) ABILITY_OPTIONS.r.push([id, name, description]);
for (const [id, name, description] of [
  ['horse','승마','퀸 이동과 나이트 이동을 번갈아 사용합니다.'],
  ['idol','아이돌','퀸처럼 움직이지만 기물을 잡을 수 없습니다. 콘서트 영역의 기물을 움직이면 영역 안의 다른 기물 하나를 추가로 움직일 수 있습니다. 먼저 움직인 기물은 추가 행동 대상이 아니며, 영역 밖 기물은 움직일 수 없습니다.'],
  ['empress','황후','황후 퀸이 살아 있는 동안 킹이 직접 잡혀도 게임은 계속됩니다. 황후 퀸이 잡히면 게임이 끝납니다.'],
  ['goddess','여신','처음에는 최대 3칸 이동합니다. 10번의 자기 차례를 살아남으면 누구에게도 잡히지 않습니다.'],
]) ABILITY_OPTIONS.q.push([id, name, description]);
for (const [id, name, description] of [
  ['growth','폭식 슬라임','처음에는 움직이지 못합니다. 2성 이상 아군 기물을 끌어다 먹이면 그 기물의 행마법을 얻습니다.'],
  ['general','장군','킹사이드 캐슬링만 할 수 있습니다. 경로가 비고 체크 중이 아니면 킹과 아군 기물의 위치를 바꿔 캐슬링합니다.'],
  ['democracy','민주주의','이 킹이 직접 잡혀도 게임은 계속됩니다. 해당 진영의 기물이 전부 잡혀야 패배합니다.'],
  ['true-king','진정한 왕','처음에는 움직이지 못합니다. 체스판에서 자기 차례 15번을 생존하면 즉시 승리합니다.'],
]) ABILITY_OPTIONS.k.push([id, name, description]);

const traitPseudoBefore = pseudo;
const traitCloneBoardBeforeRiders = cloneBoard;
cloneBoard = function(board) {
  return traitCloneBoardBeforeRiders(board).map(row=>row.map(piece=>piece?{
    ...piece,
    rider:piece.rider?{...piece.rider,home:piece.rider.home?{...piece.rider.home}:undefined,origin:piece.rider.origin?{...piece.rider.origin}:undefined}:undefined
  }:null));
};
pseudo = function(board, x, y) {
  const piece = board?.[y]?.[x];
  if (!piece) return [];
  const color = piece.color, direction = color === 'w' ? 1 : -1;
  if (piece.kind === 'p' && piece.ability === 'little-bishop') {
    const moves = [];
    for (const dx of [-1, 1]) {
      const tx = x + dx, ty = y + direction, target = board[ty]?.[tx];
      if (inside(tx, ty) && (!target || (target.color !== color))) moves.push({fx:x,fy:y,tx,ty,littleBishop:true});
    }
    return moves;
  }
  if (piece.kind === 'b' && piece.ability === 'billiard') {
    const reflected = [], emitted = new Set();
    for (const [startDx,startDy] of [[1,1],[1,-1],[-1,1],[-1,-1]]) {
      let cx=x,cy=y,dx=startDx,dy=startDy;
      const seenStates=new Set();
      while (true) {
        const state=`${cx},${cy},${dx},${dy}`;
        if(seenStates.has(state))break;
        seenStates.add(state);
        const nx=cx+dx,ny=cy+dy;
        if(!inside(nx,ny)){
          if(!inside(nx,cy))dx=-dx;
          if(!inside(cx,ny))dy=-dy;
          continue;
        }
        const target=board[ny][nx];
        if(target){
          if(target.color!==color&&target.ability!=='assassin'){
            const key=`${nx},${ny}`;if(!emitted.has(key)){reflected.push({fx:x,fy:y,tx:nx,ty:ny});emitted.add(key);}
          }
          break;
        }
        const key=`${nx},${ny}`;if(!emitted.has(key)){reflected.push({fx:x,fy:y,tx:nx,ty:ny});emitted.add(key);}
        cx=nx;cy=ny;
      }
    }
    return reflected;
  }
  let moves = traitPseudoBefore(board, x, y);
  if (piece.kind === 'b' && (piece.ability === 'windmill' || piece.ability === 'fusion'&&piece.fusionActive)) {
    if (piece.ability === 'fusion'&&piece.fusionActive || piece.ability === 'windmill'&&((piece.windmillStep || 0) % 2 === 1)) {
      const dirs = piece.ability === 'fusion'&&piece.fusionActive
        ? [[1,0],[-1,0],[0,1],[0,-1]]
        : [[1,0],[-1,0],[0,1],[0,-1]];
      const orthogonal = [];
      for (const [dx,dy] of dirs) for (let distance=1; distance<8; distance++) {
        const tx=x+dx*distance,ty=y+dy*distance;
        if (!inside(tx,ty)) break;
        const target=board[ty][tx];
        if (!target) orthogonal.push({fx:x,fy:y,tx,ty});
        else { if (target.color!==color&&target.ability!=='assassin') orthogonal.push({fx:x,fy:y,tx,ty});break; }
      }
      if (piece.ability === 'fusion'&&piece.fusionActive) {
        const diagonals=[];
        for(const [dx,dy] of [[1,1],[1,-1],[-1,1],[-1,-1]])for(let d=1;d<8;d++){
          const tx=x+dx*d,ty=y+dy*d;if(!inside(tx,ty))break;const target=board[ty][tx];
          if(!target)diagonals.push({fx:x,fy:y,tx,ty});
          else{if(target.color!==color&&target.ability!=='assassin')diagonals.push({fx:x,fy:y,tx,ty});break;}
        }
        moves=orthogonal.concat(diagonals);
      } else moves=orthogonal;
    }
  }
  if (piece.kind === 'n' && piece.ability === 'mount' && piece.rider) {
    const tx=x,ty=y+direction;
    if(inside(tx,ty)&&!board[ty][tx])moves.push({fx:x,fy:y,tx,ty,dismount:true});
  }
  if (!piece.isRoyal && !piece.rider) {
    for(let ty=0;ty<8;ty++)for(let tx=0;tx<8;tx++){
      const carrier=board[ty][tx];
      if(carrier?.color!==color||carrier.kind!=='n'||carrier.ability!=='mount'||carrier.rider)continue;
      const opened=cloneBoard(board);opened[ty][tx]=null;
      if(traitPseudoBefore(opened,x,y).some(move=>move.tx===tx&&move.ty===ty))moves.push({fx:x,fy:y,tx,ty,mount:true});
    }
  }
  return moves;
};

const traitApplyBefore = applyMove;
applyMove = function(board, move) {
  if (move.mount) {
    const next=cloneBoard(board),rider=next[move.fy][move.fx],carrier=next[move.ty][move.tx];
    if(!rider||carrier?.kind!=='n'||carrier.ability!=='mount'||carrier.rider)return next;
    next[move.fy][move.fx]=null;carrier.rider=copyPiece(rider);carrier.rider.x=carrier.x;carrier.rider.y=carrier.y;carrier.hasMoved=true;return next;
  }
  if (move.dismount) {
    const next=cloneBoard(board),carrier=next[move.fy][move.fx];
    if(!carrier?.rider||next[move.ty][move.tx])return next;
    const rider=copyPiece(carrier.rider);carrier.rider=null;carrier.hasMoved=true;rider.x=move.tx;rider.y=move.ty;rider.hasMoved=true;next[move.ty][move.tx]=rider;return next;
  }
  const mover=board?.[move.fy]?.[move.fx],target=move.ep?board?.[move.fy]?.[move.tx]:board?.[move.ty]?.[move.tx];
  const realCapture=!!target&&!target.isRoyal;
  const wasMadActive=!!mover?.madKnightActive;
  let next=traitApplyBefore(board,move);
  const moved=next.flat().find(item=>item?.id===mover?.id);
  if(moved&&moved.kind==='b'&&moved.ability==='windmill')moved.windmillStep=(moved.windmillStep||0)+1;
  if(moved&&realCapture){
    moved.captureCount=(moved.captureCount||0)+1;
    if(moved.ability==='mad-knight'&&moved.captureCount>=3)moved.madKnightActive=true;
    if(moved.kind==='n'&&moved.ability==='assassin-knight'){
      next[move.ty][move.tx]=null;moved.x=move.fx;moved.y=move.fy;next[move.fy][move.fx]=moved;
    }
  }
  if(moved&&moved.kind==='p'&&moved.ability==='bulldozer'){
    const toY=moved.y+(moved.color==='w'?1:-1),ahead=next[toY]?.[moved.x];
    if(inside(moved.x,toY)&&(!ahead||ahead.color!==moved.color&&!(ahead.kind==='q'&&ahead.ability==='goddess'&&ahead.goddessAwake))){
      next[moved.y][moved.x]=null;moved.y=toY;if(ahead)next[toY][moved.x]=null;next[toY][moved.x]=moved;next.ep=null;
    }
  }
  if(moved&&moved.kind==='p'&&moved.ability==='vanguard'&&moved.x===move.tx&&moved.y===move.ty){
    const y=moved.y+(moved.color==='w'?-1:1);
    if(inside(moved.x,y)&&!next[y][moved.x]){const pawn=unit(`vg_${Math.random().toString(36).slice(2,12)}`,moved.color,'p',moved.x,y,{ephemeral:true,isCore:false,inField:true});next[y][moved.x]=copyPiece(pawn);}
  }
  return next;
};

const traitWriteBackBefore = writeBack;
writeBack = function(board) {
  traitWriteBackBefore(board);
  for(const carrier of board.flat())if(carrier?.rider){
    const roster=(carrier.rider.color==='w'?S.white:S.black).find(item=>item.id===carrier.rider.id);
    if(roster){Object.assign(roster,copyPiece(carrier.rider));roster.alive=true;roster.inField=true;roster.x=carrier.x;roster.y=carrier.y;}
  }
};

function traitRingContains(piece,board) {
  if(!piece||piece.kind==='n')return false;
  const rings=board.flat().filter(item=>item?.kind==='n'&&item.ability==='ring'&&item.color===piece.color);
  if(rings.length<2)return false;
  for(let i=0;i<rings.length;i++)for(let j=i+1;j<rings.length;j++){
    const a=rings[i],b=rings[j],dx=Math.abs(a.x-b.x),dy=Math.abs(a.y-b.y);
    if(!dx||dx!==dy)continue;
    if(piece.x>=Math.min(a.x,b.x)&&piece.x<=Math.max(a.x,b.x)&&piece.y>=Math.min(a.y,b.y)&&piece.y<=Math.max(a.y,b.y))return true;
  }
  return false;
}
function traitRoomExtra(mover,board,captured,realCapture,from,to) {
  if(!mover)return false;
  const oldExtra=mover.kind==='n'&&mover.ability==='backstep'&&realCapture&&(mover.color==='w'?to.y<from.y:to.y>from.y);
  const moved=board.flat().find(item=>item?.id===mover.id);
  return !!oldExtra||!!(moved&&moved.kind==='n'&&moved.ability==='mad-knight'&&(moved.captureCount||0)>=3&&realCapture)||traitRingContains(moved,board);
}

const traitApplyLiveBefore = applyLiveMove;
applyLiveMove = function(move) {
  const before=S.board,mover=before?.[move.fy]?.[move.fx],target=move.ep?before?.[move.fy]?.[move.tx]:before?.[move.ty]?.[move.tx];
  const realCapture=!!target&&!target.isRoyal;
  const wasMadActive=!!mover?.madKnightActive;
  const result=traitApplyLiveBefore(move);
  const moved=S.board.flat().find(piece=>piece?.id===result.pieceId);
  S._riftTraitExtraMove=traitRoomExtra(mover,S.board,target,realCapture,{x:move.fx,y:move.fy},result.to);
  for(const pawn of S.board.flat().filter(piece=>piece?.ephemeral&&!S.white.concat(S.black).some(unit=>unit.id===piece.id))){(pawn.color==='w'?S.white:S.black).push(copyPiece(pawn));}
  if(moved&&moved.kind==='p'&&moved.ability==='bulldozer')writeBack(S.board);
  return result;
};

const traitEndRoundBeforeEphemeral = endRound;
endRound = function(...args) {
  S.white=S.white.filter(piece=>!piece.ephemeral);S.black=S.black.filter(piece=>!piece.ephemeral);
  S._riftTraitExtraMove=false;
  return traitEndRoundBeforeEphemeral(...args);
};

function traitFusionBeforeRound() {
  return false;
}
const traitOpenRoundBeforeFusion=openNextRound;
openNextRound=function(...args){
  if(S.mode==='prep'){
    traitTryRevolution();
    if(S.pendingAbilityUnits.length){render();return}
    traitFusionBeforeRound();
  }
  return traitOpenRoundBeforeFusion(...args);
};

function traitTryRevolution(color='w') {
  if(S.revolutionActive)return false;
  const roster=color==='w'?S.white:S.black;
  const field=(S.mode==='sandbox'?S.board.flat():roster).filter(piece=>piece&&piece.alive!==false&&piece.inField&&piece.color===color);
  const revolutionary=field.find(piece=>piece.kind==='p'&&piece.ability==='revolution');
  if(!revolutionary||field.filter(piece=>piece.kind==='p'&&piece.star===2).length<7)return false;
  let proceeds=0;
  for(const piece of [...roster])if(piece.kind!=='k'){
    if(piece.alive&&S.mode!=='sandbox')proceeds+=saleValue(piece);piece.alive=false;piece.inField=false;roster.splice(roster.indexOf(piece),1);
    if(S.board)for(let y=0;y<8;y++)for(let x=0;x<8;x++)if(S.board[y][x]?.id===piece.id)S.board[y][x]=null;
  }
  S.gold+=proceeds;
  if(S.mode!=='sandbox'){
    S.pendingAbilityUnits=S.pendingAbilityUnits.filter(id=>roster.some(piece=>piece.id===id));
  }
  for(let i=0;i<15;i++){const piece=unit(`rev3_${color}_${S.round}_${i}_${Math.random().toString(36).slice(2,6)}`,color,'p',i%8,color==='w'?1:6,{star:3,hp:2,maxHp:2,inField:false,ability:null,revolutionSpawned:true});roster.push(piece);if(S.mode!=='sandbox')S.pendingAbilityUnits.push(piece.id);}
  S.revolutionActive=true;S.revolutionColor=color;S.board=S.mode==='sandbox'?traitSandboxBoardFromRosters():makeBoard();S.selected=null;S.statusText='혁명 발동 · 폰만 필드에 배치할 수 있습니다.';render();return true;
}
function traitSandboxBoardFromRosters(){const board=Array.from({length:8},()=>Array(8).fill(null));for(const piece of [...S.white,...S.black])if(piece.alive&&piece.inField){const x=Number.isInteger(piece.x)?piece.x:piece.home.x,y=Number.isInteger(piece.y)?piece.y:piece.home.y;if(inside(x,y)&&!board[y][x])board[y][x]=copyPiece(piece);}return board;}

const traitDeployBeforeRevolution=deploySelected;
deploySelected=function(x,y){
  const piece=S.white.find(item=>item.id===S.selected);
  if(S.revolutionActive&&piece&&piece.color===S.revolutionColor&&!['p','k'].includes(piece.kind)){toast('혁명 상태에서는 폰과 킹만 배치할 수 있습니다.');return false;}
  if(S.revolutionActive&&piece?.kind==='p'&&y===0){
    if(!piece.alive||piece.inField||S.board[y][x]||fieldCost()+cost(piece)>fieldCap())return false;
    piece.inField=true;piece.x=x;piece.y=y;piece.home={x,y};S.board[y][x]=piece;S.formation='custom';return true;
  }
  return traitDeployBeforeRevolution(x,y);
};
const traitBuyBeforeRevolution=buyOffer;
buyOffer=function(index){if(S.revolutionActive&&S.offers[index]&&!['p','k'].includes(S.offers[index].kind)){toast('혁명 상태에서는 폰과 킹만 영입할 수 있습니다.');return}return traitBuyBeforeRevolution(index)};

const traitCompleteTurnBeforeBonus=completePlayerTurn;
completePlayerTurn=function(...args){
  const bonus=!!S._riftTraitExtraMove&&!S._riftTraitExtraBlocked;S._riftTraitExtraMove=false;S._riftTraitExtraBlocked=false;
  if(bonus&&S.mode==='battle'&&!isCheckmate(S.board,'b')){
    const mover=S.board.flat().find(piece=>piece?.id===S.lastMove?.pieceId)||S.board.flat().find(piece=>piece?.color==='w'&&piece.id===S._riftLastMoverId);
    const id=mover?.id||S._riftLastMoverId;
    const moves=id?legalMoves(S.board,'w',id):[];
    if(moves.length){const pos=S.board.flat().find(piece=>piece?.id===id);S.pendingExtra={id,type:'trait'};S.selected={x:pos.x,y:pos.y};S.legal=moves;S.abilityMode=null;S.statusText='특성 발동 · 한 번 더 움직이세요.';render();return;}
  }
  return traitCompleteTurnBeforeBonus(...args);
};
const traitMoveSelectedBeforeBonus=moveSelected;
moveSelected=function(move){
  S._riftLastMoverId=S.board?.[move.fy]?.[move.fx]?.id||null;
  S._riftTraitExtraBlocked=!!S.pendingExtra;
  S._riftTraitExtraMove=false;
  const result=traitMoveSelectedBeforeBonus(move);
  if(S.pendingExtra)S._riftTraitExtraMove=false;
  return result;
};

function traitBishopRay(board,x,y,emptyOnly=false) {
  const result=[];
  for(const [dx,dy] of [[1,1],[1,-1],[-1,1],[-1,-1]])for(let d=1;d<8;d++){
    const tx=x+dx*d,ty=y+dy*d;if(!inside(tx,ty))break;const piece=board[ty][tx];
    if(piece){if(!emptyOnly)result.push({x:tx,y:ty,piece});break;}result.push({x:tx,y:ty,piece:null});
  }
  return result;
}
function traitSelectedPiece(){return S.selected&&typeof S.selected==='object'?S.board?.[S.selected.y]?.[S.selected.x]:null;}
function traitActorSide(){return S.gameMode==='multi'?S.playerColor:'w';}
function traitStartAbility(piece) {
  if(!piece)return false;
  if(piece.ability==='sniper'){
    if(piece.sniperUsedRound===S.round){toast('저격수는 라운드마다 한 번 사용할 수 있습니다.');return true;}
    S.abilityMode={type:'traitSniper',pieceId:piece.id};
    S.legal=S.board.flatMap((row,y)=>row.map((target,x)=>target&&target.color!==piece.color&&target.kind!=='k'?{tx:x,ty:y}:null).filter(Boolean));
    S.statusText='킹을 제외한 적 기물을 선택해 저격하세요.';render();return true;
  }
  if(piece.ability==='wizard'){
    S.abilityMode={type:'traitWizardPick',pieceId:piece.id};
    S.legal=traitBishopRay(S.board,piece.x,piece.y).filter(square=>square.piece&&square.piece.kind!=='decoy').map(square=>({tx:square.x,ty:square.y}));
    S.statusText='비숍의 대각선 시야에 있는 기물을 선택하세요.';render();return true;
  }
  if(piece.ability==='mount'){
    if(piece.rider){
      const m=pseudo(S.board,piece.x,piece.y).find(move=>move.dismount);
      if(!m){toast('나이트 바로 앞 칸이 비어 있지 않습니다.');return true;}
      if(S.gameMode==='multi'&&S.mode==='roomBattle'){applyRoomMove({fx:piece.x,fy:piece.y,tx:m.tx,ty:m.ty},S.playerColor,true);return true;}
      S.board=applyMove(S.board,m);writeBack(S.board);traitFinishAbilityTurn('기물이 나이트에서 내렸습니다.',piece.color);return true;
    }
    S.abilityMode={type:'traitMountPick',pieceId:piece.id};
    S.legal=S.board.flatMap((row,y)=>row.map((target,x)=>target&&target.color===piece.color&&target.id!==piece.id&&!target.isRoyal&&!target.rider?{tx:x,ty:y}:null).filter(Boolean));
    S.statusText='나이트에 태울 아군 기물을 선택하세요.';render();return true;
  }
  return false;
}
function traitFinishAbilityTurn(message,color) {
  S.abilityMode=null;S.legal=[];S.selected=null;S.pendingExtra=null;S.statusText=message;
  if(S.mode==='sandbox'){S.side=color==='w'?'b':'w';riftEndTurn(S.board,color);writeBack(S.board);render();return;}
  if(S.mode==='roomBattle'){S.side=color==='w'?'b':'w';if(color==='b')S.stageMoves++;if(checkRoomEnd())return;render();return;}
  completePlayerTurn();riftFinishIfEmpressCaptured();
}
function traitApplyLocalAction(action,source,target,place) {
  if(action==='sniper'){
    const next=cloneBoard(S.board),shooter=next[source.y][source.x],victim=next[target.y][target.x];
    if(!shooter||shooter.kind!=='b'||shooter.ability!=='sniper'||source.sniperUsedRound===S.round||!victim||victim.color===source.color||victim.kind==='k'){riftPlayRejectedActionBeep();return;}
    shooter.sniperUsedRound=S.round;next[target.y][target.x]=null;
    if(inCheck(next,source.color)){riftPlayRejectedActionBeep();return;}
    if(victim.kind==='q'&&victim.ability==='empress')S._riftEmpressWinner=source.color;
    S.board=next;
    writeBack(S.board);S.log.push({round:S.round,turn:S.stageMoves+1,move:`저격 ${coord(target.x,target.y)}`,color:source.color,quality:'특수 능력',bad:false,score:staticEval(S.board),regret:0});
    traitFinishAbilityTurn('저격을 사용했습니다.',source.color);return;
  }
  if(action==='wizard'){
    S.board[target.y][target.x]=null;target.x=place.x;target.y=place.y;target.hasMoved=true;S.board[place.y][place.x]=target;writeBack(S.board);
    S.log.push({round:S.round,turn:S.stageMoves+1,move:`마법 ${coord(target.x,target.y)} 이동`,color:source.color,quality:'특수 능력',bad:false,score:staticEval(S.board),regret:0});
    traitFinishAbilityTurn('기물을 이동시켰습니다.',source.color);
  }
}
function traitHandleAbilitySquare(x,y) {
  const mode=S.abilityMode;
  if(mode?.type==='traitSniper'){
    const source=S.board.flat().find(piece=>piece?.id===mode.pieceId),target=S.board[y]?.[x];
    if(!source||source.ability!=='sniper'||source.sniperUsedRound===S.round||!target||target.color===source.color||target.kind==='k'||!S.legal.some(move=>move.tx===x&&move.ty===y))return;
    if(S.gameMode==='multi'&&S.mode==='roomBattle'){roomSend({type:'ability',action:'sniper',x:source.x,y:source.y,targetX:x,targetY:y});S.abilityMode=null;S.legal=[];render();return;}
    traitApplyLocalAction('sniper',source,target);return;
  }
  if(mode?.type==='traitWizardPick'){
    const source=S.board.flat().find(piece=>piece?.id===mode.pieceId),target=S.board[y]?.[x];
    if(!source||!target||!S.legal.some(move=>move.tx===x&&move.ty===y))return;
    S.abilityMode={type:'traitWizardPlace',pieceId:source.id,targetId:target.id,targetX:x,targetY:y};
    const board=cloneBoard(S.board);board[y][x]=null;
    S.legal=traitBishopRay(board,source.x,source.y,true).filter(square=>square.x!==mode.targetX||square.y!==mode.targetY).filter(square=>{
      const next=cloneBoard(board);const moved=copyPiece(target);moved.x=square.x;moved.y=square.y;next[square.y][square.x]=moved;
      return !inCheck(next,source.color)&&!inCheck(next,target.color);
    }).map(square=>({tx:square.x,ty:square.y}));
    S.statusText='비숍 대각선 안의 빈칸을 선택하세요.';render();return;
  }
  if(mode?.type==='traitWizardPlace'){
    if(!S.legal.some(move=>move.tx===x&&move.ty===y))return;
    const source=S.board.flat().find(piece=>piece?.id===mode.pieceId),target=S.board[mode.targetY]?.[mode.targetX];
    if(!source||!target)return;
    if(!riftSanctuaryPathClear(S.board,target.color,{fx:target.x,fy:target.y,tx:x,ty:y})){riftPlayRejectedActionBeep();return;}
    if(S.gameMode==='multi'&&S.mode==='roomBattle'){roomSend({type:'ability',action:'wizard',x:source.x,y:source.y,targetX:mode.targetX,targetY:mode.targetY,toX:x,toY:y});S.abilityMode=null;S.legal=[];render();return;}
    traitApplyLocalAction('wizard',source,target,{x,y});return;
  }
  if(mode?.type==='traitMountPick'){
    const mount=S.board.flat().find(piece=>piece?.id===mode.pieceId),rider=S.board[y]?.[x];
    if(!mount||!rider||rider.color!==mount.color||rider.id===mount.id||rider.rider||rider.isRoyal||!S.legal.some(move=>move.tx===x&&move.ty===y))return;
    if(S.gameMode==='multi'&&S.mode==='roomBattle'){roomSend({type:'ability',action:'mount',x:mount.x,y:mount.y,targetX:x,targetY:y});S.abilityMode=null;S.legal=[];render();return;}
    const next=cloneBoard(S.board),carrier=next[mount.y][mount.x],passenger=next[y][x];next[y][x]=null;carrier.rider=copyPiece(passenger);carrier.rider.x=carrier.x;carrier.rider.y=carrier.y;
    if(inCheck(next,mount.color)){riftPlayRejectedActionBeep();return;}
    S.board=next;writeBack(S.board);traitFinishAbilityTurn('기물이 나이트에 탑승했습니다.',mount.color);
  }
}

const traitBeginAbilityBeforeNewTraits=beginAbility;
beginAbility=function(){
  if(['battle','roomBattle','sandbox'].includes(S.mode)){
    const piece=traitSelectedPiece();
    if(piece&&['sniper','wizard','mount'].includes(piece.ability)&&
      (S.mode==='sandbox'||piece.color===traitActorSide()))return traitStartAbility(piece);
  }
  return traitBeginAbilityBeforeNewTraits();
};
const traitRenderAbilityBeforeNewTraits=renderAbilityAction;
renderAbilityAction=function(){
  if(S.mode==='sandbox'){
    const button=$('abilityActionBtn'),piece=traitSelectedPiece();
    if(piece&&['sniper','wizard','mount'].includes(piece.ability)){button.style.display='inline-block';button.textContent=S.abilityMode?'능력 취소':piece.rider?'탑승 기물 내리기':piece.ability==='sniper'?'저격':piece.ability==='wizard'?'마법':'탑승';button.onclick=S.abilityMode?cancelAbility:beginAbility;}
    else button.style.display='none';return;
  }
  if(['battle','roomBattle'].includes(S.mode)){
    const piece=traitSelectedPiece();
    if(piece&&['sniper','wizard','mount'].includes(piece.ability)&&piece.color===traitActorSide()){
      const button=$('abilityActionBtn');button.style.display='inline-block';button.textContent=S.abilityMode?'능력 취소':piece.rider?'탑승 기물 내리기':piece.ability==='sniper'?'저격':'마법';button.onclick=S.abilityMode?cancelAbility:beginAbility;return;
    }
  }
  return traitRenderAbilityBeforeNewTraits();
};

const traitClickBeforeSandbox=clickSquare;
clickSquare=function(x,y){
  if(S.mode==='sandbox'){
    if(S.abilityMode){traitHandleAbilitySquare(x,y);return;}
    const target=S.board[y]?.[x];
    if(S.traitTool==='erase'){
      if(target){S.board[y][x]=null;const entry=(target.color==='w'?S.white:S.black).find(piece=>piece.id===target.id);if(entry){entry.alive=false;entry.inField=false;entry.hp=0;}writeBack(S.board);render();}return;
    }
    if(S.traitPlacement){
      if(target){S.traitTool='move';S.traitPlacement=null;}
      else{
      const {kind,color,ability,star,unitId}=S.traitPlacement;
      const fieldLimit={p:8,n:2,b:2,r:2,q:1,k:1}[kind]??Infinity;
      const revolutionPawn=kind==='p'&&S.revolutionActive&&(!S.revolutionColor||S.revolutionColor===color);
      const sameKindOnField=S.board.flat().filter(piece=>piece&&piece.color===color&&piece.kind===kind&&!piece.ephemeral&&!piece.summonedByGate).length;
      if(!revolutionPawn&&sameKindOnField>=fieldLimit){toast(`체스판에는 ${NAME[kind]||'기물'}을(를) ${fieldLimit}개까지만 배치할 수 있습니다.`);return;}
      let piece=unitId?(color==='w'?S.white:S.black).find(candidate=>candidate.id===unitId):null;
      if(piece){piece.inField=true;piece.alive=true;piece.hp=piece.maxHp;piece.captureCount=0;piece.madKnightActive=false;piece.x=x;piece.y=y;piece.home={x,y};if(piece.star===3&&!piece.ability)piece.ability=ability||$('traitAbilitySelect')?.value||null;}
      else{const maxHp=star===3&&kind==='k'&&ability==='zombie'?2:1;piece=unit(`lab_${color}_${kind}_${Math.random().toString(36).slice(2,9)}`,color,kind,x,y,{star,hp:maxHp,maxHp,ability:star===3?ability:null,isRoyal:kind==='k',inField:true});(color==='w'?S.white:S.black).push(piece);}
      S.board[y][x]=copyPiece(piece);S.selected=null;
      if(kind==='p'&&star===3&&ability==='revolution')traitTryRevolution(color);
      else if(kind==='p'&&star===2)traitTryRevolution(color);
      render();return;
      }
    }
    if(S.selected){
      const moves=S.legal.filter(move=>move.tx===x&&move.ty===y);
      if(moves.length){const move=moves[0],piece=S.board[move.fy][move.fx],target=move.ep?S.board[move.fy][move.tx]:S.board[move.ty][move.tx],realCapture=!!target&&!target.isRoyal,wasBonus=S.traitSandboxExtraPieceId===piece.id;S.board=applyMove(S.board,move);writeBack(S.board);const extra=!wasBonus&&traitRoomExtra(piece,S.board,target,realCapture,{x:move.fx,y:move.fy},{x:move.tx,y:move.ty});S.traitSandboxExtraPieceId=null;if(extra){const moved=S.board.flat().find(unit=>unit?.id===piece.id);S.side=piece.color;S.traitSandboxExtraPieceId=piece.id;S.selected=moved;S.legal=legalMoves(S.board,piece.color,piece.id);S.statusText='특성 발동 · 한 번 더 움직이세요.';}else{S.side=piece.color==='w'?'b':'w';S.selected=null;S.legal=[];}render();return;}
      if(target?.color===S.selected.color){S.selected=target;S.legal=legalMoves(S.board,target.color).filter(move=>move.fx===x&&move.fy===y);render();return;}
      S.selected=null;S.legal=[];render();return;
    }
    if(target){if(S.traitSandboxPlaying&&target.color!==S.side)return;S.selected=target;S.legal=legalMoves(S.board,target.color).filter(move=>move.fx===x&&move.fy===y);render();}return;
  }
  if(['traitSniper','traitWizardPick','traitWizardPlace','traitMountPick'].includes(S.abilityMode?.type)){traitHandleAbilitySquare(x,y);return;}
  return traitClickBeforeSandbox(x,y);
};

const traitRoomMoveBeforeExtras=applyRoomMove;
applyRoomMove=function(move,side,send,serverExtra=null){
  if(S.mode!=='roomBattle')return traitRoomMoveBeforeExtras(move,side,send);
  if(S.side!==side)return;
  const legal=legalMoves(S.board,side),m=legal.find(candidate=>candidate.fx===move.fx&&candidate.fy===move.fy&&candidate.tx===move.tx&&candidate.ty===move.ty);
  if(!m){toast('상대 수와 보드가 맞지 않습니다.');return;}
  const mover=S.board[m.fy][m.fx],target=m.ep?S.board[m.fy][m.tx]:S.board[m.ty][m.tx],realCapture=!!target&&!target.isRoyal;
  const analysis=classifyRoomMove(m,side),wasExtra=!!S.pendingExtra,result=applyLiveMove(m),queue=Array.isArray(serverExtra)?serverExtra:(S._riftIdolQueue||[]),extra=Array.isArray(serverExtra)?serverExtra.length>0:serverExtra===null?!!S._riftTraitExtraMove||queue.length>0:!!serverExtra;
  S._riftTraitExtraMove=false;
  addLog(result.label,side,analysis.quality,analysis.kind==='bad',staticEval(S.board),analysis.regret);
  if(send&&side===S.playerColor){const [,pay,kind]=qualityFor(analysis.regret);riftRoomRoundEarned+=pay;riftRoomGoodStreak=kind==='good'?riftRoomGoodStreak+1:0;}
  S.side=extra?side:(side==='w'?'b':'w');if(side==='b'&&!extra)S.stageMoves++;
  const extraQueue=Array.isArray(serverExtra)?serverExtra:queue;
  if(extra&&extraQueue.length){const nextId=extraQueue[0],nextPiece=S.board.flat().find(piece=>piece?.id===nextId);S.pendingExtra={id:nextId,type:'idol',ids:extraQueue};S.selected=nextPiece?{x:nextPiece.x,y:nextPiece.y}:null;S.legal=nextPiece?legalMoves(S.board,side,nextId):[];}
  else{S.pendingExtra=extra?{id:result.pieceId,type:'trait'}:null;S.selected=extra?{x:result.to.x,y:result.to.y}:null;S.legal=extra?legalMoves(S.board,side,result.pieceId):[];}
  S.statusText=extra?'특성 발동 · 한 번 더 움직이세요.':S.side===S.playerColor?'내 차례입니다.':'상대 차례입니다.';
  if(!extra){const king=findKing(S.board,side)?.p;if(king?.immobilized>0){king.immobilized--;const roster=(side==='w'?S.white:S.black).find(piece=>piece.id===king.id);if(roster)roster.immobilized=king.immobilized;}}
  S.clockActiveSide=S.side;S.clockTurnStartedAt=Date.now();
  if(send)roomSend({type:'move',move:{fx:m.fx,fy:m.fy,tx:m.tx,ty:m.ty,...(m.promotionKind?{promotion:m.promotionKind}:{})}});
  if(!extra&&checkRoomEnd())return;render();
};

const traitReadyRoomBeforeRevolution=readyRoom;
readyRoom=function(...args){
  if(S.gameMode==='multi'&&riftRoomMaintenance&&S.mode==='roomPrep'&&!S.roomSelfReady){
    traitTryRevolution();
    if(S.pendingAbilityUnits.length){render();return;}
  }
  return traitReadyRoomBeforeRevolution(...args);
};

function traitApplyRemoteAbility(message){
  const {side,action,x,y,targetX,targetY,toX,toY}=message,source=S.board?.[y]?.[x];if(!source)return;
  if(action==='sniper'){
    const target=S.board[targetY]?.[targetX];if(source.kind!=='b'||source.ability!=='sniper'||source.color!==side||source.sniperUsedRound===S.round||!target||target.color===side||target.kind==='k')return;source.sniperUsedRound=S.round;S.board[targetY][targetX]=null;if(target.kind==='q'&&target.ability==='empress')S._riftEmpressWinner=side;writeBack(S.board);
  }else if(action==='wizard'){
    const target=S.board[targetY]?.[targetX];if(!target||S.board[toY]?.[toX])return;S.board[targetY][targetX]=null;target.x=toX;target.y=toY;S.board[toY][toX]=target;writeBack(S.board);
  }else if(action==='mount'){
    const rider=S.board[targetY]?.[targetX];if(!rider)return;S.board[targetY][targetX]=null;source.rider=copyPiece(rider);source.rider.x=x;source.rider.y=y;writeBack(S.board);
  }
  S.side=side==='w'?'b':'w';if(side==='b')S.stageMoves++;S.pendingExtra=null;S.abilityMode=null;S.selected=null;S.legal=[];const kingWon=riftEndTurn(S.board,side);writeBack(S.board);if(message.clocks)resetRoundClocks(message.clocks);recordPosition();S.statusText='상대가 특수 능력을 사용했습니다.';riftFinishIfEmpressCaptured();if(kingWon){riftDeclareTraitWin(side,'진정한 왕이 15턴을 생존했습니다.');return;}if(checkRoomEnd())return;render();
}
const traitRoomMessageBeforeNewTraits=handleRoomMessage;
handleRoomMessage=function(message){
  if(message?.type==='ability'&&['sniper','wizard','mount'].includes(message.action)&&S.mode==='roomBattle'){traitApplyRemoteAbility(message);return;}
  if(message?.type==='move'&&S.mode==='roomBattle'){if(message.clocks)resetRoundClocks(message.clocks);applyRoomMove(message.move,message.side,false,!!message.extra);return;}
  if(message?.type==='round-end'&&S.mode==='roomBattle'){S.white=S.white.filter(piece=>!piece.ephemeral);S.black=S.black.filter(piece=>!piece.ephemeral);}
  return traitRoomMessageBeforeNewTraits(message);
};

const traitPrepPayloadBeforeRevolution=riftPrepPayload;
riftPrepPayload=function(){
  const payload=traitPrepPayloadBeforeRevolution(),mounted=new Set(S.board?.flat().filter(piece=>piece?.rider).map(piece=>piece.rider.id)||[]);
  for(const item of payload.units){const piece=S.white.find(candidate=>`${S.playerColor}_${String(candidate.id).replace(/^(?:[wb]_)+/,'')}`===item.id);if(piece&&mounted.has(piece.id)){item.inField=false;item.mounted=true;}if(piece){for(const key of ['captureCount','madKnightActive','windmillStep','sniperUsedRound','ephemeral','revolutionSpawned','fusionActive'])if(piece[key]!==undefined)item[key]=piece[key];if(piece.rider)item.rider={...copyPiece(piece.rider),id:`${S.playerColor}_${String(piece.rider.id).replace(/^(?:[wb]_)+/,'')}`,color:S.playerColor};}}
  payload.revolutionActive=!!S.revolutionActive;return payload;
};

const TRAIT_PIECE_IMAGE_FILES={
  p:{charge:'squire.webp',claw:'lobster.svg',vanguard:'standard-bearer.webp','little-bishop':'fanatic.svg',bulldozer:'monsignor.svg',revolution:'standard-bearer.webp'},
  n:{unicorn:'unicorn.svg','assassin-knight':'assassin.svg',mount:'chancellor.svg'},
  b:{wizard:'cardinal.svg'},
  r:{fortify:'man.svg',cannon:'@r_cannon.svg',mace:'mace.svg',paladin:'@r_paladin.webp',gate:'@r_gate.svg',magnet:'@r_magnet.svg'},
  q:{assassin:'jester.svg',abduct:'wizard.svg',horse:'amazon.svg',idol:'@q_idol.webp',empress:'@q_empress.svg'},
  k:{zombie:'@k_zombie.webp',schrodinger:'@k_schrodinger.webp',growth:'@k_growth.webp',general:'@k_general.webp',democracy:'@k_democracy.svg'}
};
const TRAIT_SMALL_ART=new Set(['claw','vanguard','little-bishop','bulldozer','charge','unicorn','assassin-knight','mount','wizard','fortify','mace','paladin','gate','magnet','assassin','abduct','empress','schrodinger','growth','democracy']);
function traitPieceImageUrl(piece){
  const entry=TRAIT_PIECE_IMAGE_FILES[piece?.kind]?.[piece?.ability];
  if(!entry)return null;
  return entry.startsWith('@')?`/pieces/${entry.slice(1)}`:`/pieces/${piece.color}_${entry}`;
}
function traitPieceArt(piece){
  const ability=piece?.ability;if(!ability)return '';
  const ink=piece.color==='w'?'#101010':'#fff', paper=piece.color==='w'?'#fff':'#101010', red='#c8202d', vanguardFlag=paper, vanguardOutline=ink, common=`stroke="${ink}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"`;
  const art={
    charge:`<path ${common} fill="${paper}" d="M28 45 50 34 72 45 67 72 50 84 33 72Z"/><path ${common} fill="${paper}" d="M31 33q2-19 19-19t19 19l-6 5H37Z"/><path ${common} fill="${red}" d="M38 54h24v7H38z"/>`,
    claw:`<g ${common} fill="${red}"><ellipse cx="50" cy="57" rx="14" ry="18"/><path fill="${paper}" d="M38 46 27 39 19 25 27 21 37 33 45 36M62 46 73 39 81 25 73 21 63 33 55 36"/><path d="m25 25-8-6 3-8 10 8m45 6 8-6-3-8-10 8"/><path fill="${paper}" d="m42 70-7 10m23-10 7 10"/></g>`,
    vanguard:`<path fill="none" stroke="${vanguardOutline}" stroke-width="5" stroke-linecap="round" d="M28 86 31 9"/><path fill="${vanguardFlag}" stroke="${vanguardOutline}" stroke-width="3.2" stroke-linejoin="round" d="m34 13 40 7-20 17-20-5Z"/><path fill="none" stroke="${vanguardOutline}" stroke-width="3" d="m41 23 19 3"/>`,
    'little-bishop':`<path ${common} fill="${red}" d="M25 48Q39 43 37 31Q34 20 29 15Q43 22 52 4Q58 19 73 13Q66 23 65 32Q64 43 77 48Q53 44 25 48Z"/><path ${common} fill="${paper}" d="M19 49Q49 42 81 49Q75 58 50 55Q27 57 19 49Z"/><path d="M36 38Q48 42 61 37" fill="none" stroke="${ink}" stroke-width="2.5"/>`,
    bulldozer:`<g ${common} fill="${paper}"><path d="M13 67h54l15 12-9 9H20Z"/><path fill="${red}" d="M22 51h35l10 16H19Z"/><path d="M25 47h30V31H25Z"/><path d="m66 65 20 10-9 10H67Z"/><circle cx="31" cy="84" r="5"/><circle cx="61" cy="84" r="5"/></g>`,
    revolution:`<path ${common} stroke-width="4" d="M28 84 31 9"/><path ${common} fill="${red}" d="m33 12 40 7-20 17-19-4Z"/><path d="m52 17 3.2 6.1 6.8 1-4.9 4.8 1.2 6.8-6.3-3.2-6.1 3.2 1.1-6.8-5-4.8 6.9-1Z" fill="${paper}" stroke="${paper}" stroke-width="1.4" stroke-linejoin="round"/>`,
    billiard:`<circle cx="50" cy="50" r="39" fill="${paper}" stroke="${ink}" stroke-width="3"/><circle cx="50" cy="50" r="15" fill="${ink}"/><text x="50" y="57" text-anchor="middle" font-family="Arial,sans-serif" font-size="20" font-weight="700" fill="${paper}">8</text>`,
    windmill:`<g ${common} fill="${paper}" data-blades="plus"><path d="M44 7h12v31H44zM44 62h12v31H44zM7 44h31v12H7zM62 44h31v12H62z"/><circle cx="50" cy="50" r="9" fill="${red}"/></g>`,
    sniper:`<g ${common} fill="${ink}"><path d="m13 73 10-11 39-37 8 8-37 39-13 10Z"/><path d="m59 27 17-18 8 8-18 17M22 63l-12-5-5 9 17 9M42 47l11 10-8 10-11-10"/><path d="m68 25 10-10" stroke="${paper}" stroke-width="2"/></g>`,
    wizard:`<path ${common} fill="${ink}" d="M27 42Q38 39 43 27L34 10Q48 20 53 3Q57 21 75 12L64 30Q66 40 77 43Q51 39 27 42Z"/><path ${common} fill="${red}" d="M20 46Q50 39 80 46Q76 54 51 52Q29 54 20 46Z"/><path d="M38 34Q49 38 61 33" fill="none" stroke="${paper}" stroke-width="2.5"/>`,
    fusion:`<text x="50" y="67" text-anchor="middle" font-family="Georgia,serif" font-size="48" font-weight="700" fill="${red}" stroke="${paper}" stroke-width="1.8" paint-order="stroke">S</text>`,
    unicorn:`<g ${common} fill="${paper}"><path d="M22 77q5-19 3-35l10-22 19 9 13-10 13 13-8 17-14 5-5 23Z"/><path d="m57 25 21-22-10 31-12 4Z" fill="${red}"/><path d="M29 78h45"/></g><path d="m59 29 12-17" stroke="${ink}" stroke-width="2.5"/>`,
    'assassin-knight':`<g ${common}><path fill="${red}" d="M32 27Q47 20 64 27L72 32Q51 37 28 32Z"/><path d="m30 29-9 4 7 4m42-5 8 4-8 3" fill="none" stroke="${ink}" stroke-width="3"/><path d="M39 30q11 3 22 0" fill="none" stroke="${paper}" stroke-width="2"/></g>`,
    mount:`<g ${common}><path d="M24 27 45 12 67 25 64 51 29 49Z" fill="${paper}"/><path d="m24 29 20 5 22-8M29 42l35 1M34 19l1 31m23-26-4 27" fill="none" stroke="${ink}" stroke-width="3.5"/><path d="m45 13 8 3-5 7-8-2Z" fill="${red}"/><path d="M25 51h42" stroke="${red}" stroke-width="4"/></g>`,
    ring:`<g ${common} fill="${paper}"><path d="M24 24h52l-7 12H31Z"/><path d="M34 36h32l-5 40H39Z"/><path d="M27 76h46l8 10H19Z"/><path d="M44 39v34m12-34v34" fill="none"/></g>`,
    fortify:`<g ${common}><path fill="${paper}" d="M17 42 25 29h10l6 10 9-15 9 15 6-10h10l8 13v42H17Z"/><path fill="${red}" d="M28 52h40v29H28Z"/><path d="M36 52v29m24-29v29M17 84h62" fill="none" stroke-width="4"/></g>`,
    mace:`<g ${common} fill="${ink}"><path d="M46 40h9v49h-9z"/><path d="M28 38V19h12V8h22v11h12v19H62v11H40V38Z"/><path d="M24 89h53"/></g>`,
    paladin:`<g ${common}><path fill="${paper}" d="M18 37h39v43H18Z"/><path fill="${paper}" d="M17 19h9v18h12V19h9v18H17Z"/><path fill="${red}" d="M39 29 58 36 55 58Q48 68 39 72 30 68 23 58L20 36Z"/><path d="M39 39v22M30 50h18" stroke="${paper}" stroke-width="5"/><path fill="${ink}" d="m70 14-7 48 8 5 8-5-6-48Z"/><path d="M59 34h26M64 67h16M24 80h28"/></g>`,
    gate:`<g ${common}><path fill="${ink}" d="M20 88V14h60v74h-9V24H29v64Z"/><path fill="${red}" d="M34 77V35h32v42l-8-6-8 7-8-7Z"/><path d="M37 40 63 69M63 40 37 69" stroke="${paper}" stroke-width="3"/></g>`,
    magnet:`<g ${common} fill="${paper}"><path d="M48 8h8v47h-8z"/><path d="M38 53h28l-4 15H42Z"/><path d="M50 68h4v22h-4z"/><path fill="${red}" d="m60 16-14 22h10l-8 15 21-26H58Z"/></g>`,
    horse:`<g ${common} fill="${paper}"><path d="M22 77q5-19 3-35l10-22 19 9 13-10 13 13-8 17-14 5-5 23Z"/><path fill="${red}" d="M35 24 46 8l13 13-8 10Z"/><path d="M29 78h45"/></g>`,
    assassin:`<g ${common}><path fill="${ink}" d="M29 36q1-22 21-22t21 22l-9 7H38Z"/><path fill="${paper}" d="M38 35q12-8 24 0l-4 12H42Z"/><path fill="${red}" d="m67 38 8-5 12 41-7 5Z"/><path d="M30 48h38M22 87h56" fill="none" stroke-width="4"/></g>`,
    abduct:`<g ${common}><path fill="${ink}" d="M15 48q7-22 35-22t35 22q-16 15-35 15T15 48Z"/><path fill="${paper}" d="M36 32q3-13 14-13t14 13Z"/><path fill="${red}" d="m30 61 8 25h24l8-25q-19 8-40 0Z"/><path fill="none" stroke="${paper}" stroke-width="4" d="m43 66 3 13m11-13-3 13"/><path d="M8 49h84" fill="none"/></g>`,
    idol:`<g ${common} fill="${ink}"><path d="M42 11h16v46H42z"/><path d="M35 11q0-17 15-17t15 17Z" fill="${red}"/><path d="M31 57h38v10H31zM46 67h10v21H46z"/><path d="M36 88h30"/></g>`,
    empress:`<g ${common} fill="${paper}"><path d="M50 9 59 22 75 17 70 34q-20 9-40 0l-5-17 16 5Z"/><path fill="${red}" d="M34 36h32l10 44H24Z"/><path d="M42 36 50 49 58 36M50 49v28" fill="none"/></g>`,
    goddess:`<g ${common} fill="${paper}"><path d="M50 17 70 25 66 79 50 91 34 79 30 25Z"/><path fill="${red}" d="M42 22 50 8 58 22 54 32H46Z"/><path d="M34 36 5 9q1 38 29 57M66 36 95 9q-1 38-29 57" fill="none" stroke-width="5"/></g>`,
    growth:`<g ${common} fill="${paper}"><path d="M32 67q2-18 18-18t18 18l-7 7H39Z"/><path d="M24 79h52v10H24Z"/><path d="M42 47q1-12 8-12t8 12" fill="none"/><path d="M46 29h8v8h-8Z" fill="${red}"/></g>`,
    zombie:`<g ${common}><path fill="${paper}" d="M25 53V38q0-27 25-27t25 27v15l-8 7v16H33V60Z"/><path fill="${red}" d="M37 37h9v8h-9zm18 0h9v8h-9z"/><path d="M43 57h14m-12 0v12m10-12v12M33 80h34" fill="none" stroke-width="4"/><path d="m25 33-9-9m59 9 9-9" fill="none" stroke-width="4"/></g>`,
    schrodinger:`<g ${common}><path fill="${paper}" d="M23 43V22l16 10q11-7 22 0l16-10v22q0 27-27 29Q23 68 23 43Z"/><path fill="${ink}" d="m31 40 7 3-7 3zm38 0-7 3 7 3z"/><path d="M45 52q5 5 10 0m-5 16v9m-17 0h34M28 84h44" fill="none" stroke-width="4"/><path fill="${red}" d="M47 17q0-5 6-5t6 5q0 4-6 7v3h-4v-5q4-2 5-5 0-2-2-2t-2 2Z"/></g>`,
    general:`<g ${common} fill="${paper}"><path d="M32 26q2-13 18-13t18 13l-5 6H37Z"/><path d="M40 34q10 7 20 0v12q-10 15-20 0Z" fill="${ink}"/><path d="M25 78h50v10H25Z"/><path d="M43 42v5m14-5v5" stroke="${paper}"/></g>`,
    democracy:`<g ${common} fill="${paper}"><path d="M30 27q3-14 20-14t20 14l-7 6H37Z"/><path fill="${ink}" d="M28 38h44v41H28Z"/><path d="m44 38 6 11 6-11M50 49v29"/><path d="M21 82h58v7H21Z"/></g>`,
    'true-king':`<g ${common} fill="${paper}"><path d="M35 31 28 8l15 13 7-17 7 17L72 8l-7 23q-15 9-30 0Z"/><path d="M26 78h48v10H26Z"/><path d="M36 39h28v32H36Z"/></g>`
  };
  if(ability==='true-king'||ability==='stealth'||ability==='goddess'&&!piece.goddessAwake)return '';
  let detail=art[ability];
  let windmillPlus=false;
  if(ability==='windmill'){
    const diagonal=(piece.windmillStep||0)%2===0;
    windmillPlus=!diagonal;
    detail=`<g ${common} fill="${paper}">${diagonal?'<path d="m24 19 8-8 49 49-8 8zM68 11l8 8-49 49-8-8z"/>':'<path d="M43 7h14v86H43zM7 43h86v14H7z"/>'}<circle cx="50" cy="50" r="9" fill="${red}"/></g>`;
  }
  if(ability==='goddess'&&piece.goddessAwake)detail=art.goddess;
  if(ability==='ring')return `<svg class="trait-piece-art trait-piece-art-pillar" viewBox="0 0 100 100" aria-hidden="true">${detail}</svg>`;
  if(!detail)return '';
  return `<svg class="trait-piece-art${windmillPlus?' trait-piece-art-windmill-plus':''}" viewBox="0 0 100 100" aria-hidden="true">${detail}</svg>`;
}
const traitRenderBoardBeforeArtwork=renderBoard;
renderBoard=function(...args){
  const result=traitRenderBoardBeforeArtwork(...args);
  for(const cell of $('board').children){
    const {x,y}=squareIndex(cell.getAttribute('aria-label')),piece=S.board?.[y]?.[x],glyph=cell.querySelector('.piece');
    if(!piece||!glyph)continue;
    if(S.mode==='sandbox'){if(!glyph.querySelector('img'))glyph.textContent=icon(piece.kind,piece.color);glyph.classList.remove('w','b');glyph.classList.add(piece.color);}
    glyph.querySelector('.trait-piece-art')?.remove();
    glyph.classList.toggle('trait-ring-piece',piece.kind==='n'&&piece.ability==='ring');
    glyph.classList.toggle('trait-art-small',TRAIT_SMALL_ART.has(piece.ability));
    glyph.classList.toggle('trait-art-revolution',piece.kind==='p'&&piece.ability==='revolution');
    glyph.classList.toggle('trait-backstep-piece',piece.kind==='n'&&piece.ability==='backstep');
    glyph.classList.toggle('mad-knight-active',piece.kind==='n'&&piece.ability==='mad-knight'&&(piece.captureCount||0)>=3);
    glyph.classList.toggle('trait-base-hidden',piece.kind==='r'&&piece.ability==='mace'||piece.kind==='n'&&piece.ability==='ring');
    glyph.classList.toggle('trait-revolution-red',piece.kind==='p'&&piece.ability==='revolution');
    const artEntry=TRAIT_PIECE_IMAGE_FILES[piece.kind]?.[piece.ability];glyph.classList.toggle('trait-art-color-shared',!!artEntry?.startsWith('@'));
    let img=glyph.querySelector('img');if(img)img.style.transform=piece.kind==='n'&&piece.ability==='backstep'?'rotate(180deg)':'';
    const traitImage=traitPieceImageUrl(piece);
    if(traitImage){if(!img){img=document.createElement('img');glyph.appendChild(img);}if(img.getAttribute('src')!==traitImage)img.src=traitImage;img.alt=piece.kind==='n'&&piece.ability==='ring'?`${piece.color==='w'?'백':'흑'} 기둥`:`${piece.color==='w'?'백':'흑'} ${NAME[piece.kind]||piece.kind}`;glyph.classList.add('trait-art-replaced');}
    else glyph.classList.remove('trait-art-replaced');
    if(img&&piece.kind==='n'&&piece.ability==='ring')img.alt=`${piece.color==='w'?'백':'흑'} 기둥`;
    if(img&&piece.kind==='r'&&piece.ability==='mace')img.alt=`${piece.color==='w'?'백':'흑'} 철퇴`;
    const art=traitImage?null:traitPieceArt(piece);if(art)glyph.insertAdjacentHTML('beforeend',art);
    if(piece.rider)glyph.classList.add('has-rider');else glyph.classList.remove('has-rider');
  }
  if(S.mode==='sandbox'&&S.selected&&typeof S.selected==='object')$('board').querySelector(`[aria-label="${coord(S.selected.x,S.selected.y)}"]`)?.classList.add('selected');
  if(['sandbox','battle','roomBattle'].includes(S.mode))for(const move of S.legal||[]){const cell=$('board').querySelector(`[aria-label="${coord(move.tx,move.ty)}"]`);if(cell){cell.classList.add('legal');if(S.board[move.ty][move.tx])cell.classList.add('capture');}}
  if(['sandbox','battle','roomBattle'].includes(S.mode)){
    const rings=S.board.flat().filter(piece=>piece?.ability==='ring');
    if(rings.length>=2){for(let i=0;i<rings.length;i++)for(let j=i+1;j<rings.length;j++){const a=rings[i],b=rings[j];if(a.color!==b.color)continue;for(let yy=Math.min(a.y,b.y);yy<=Math.max(a.y,b.y);yy++)for(let xx=Math.min(a.x,b.x);xx<=Math.max(a.x,b.x);xx++)$('board').querySelector(`[aria-label="${coord(xx,yy)}"]`)?.classList.add('ring-zone');}}
  }
  return result;
};

// The free test bench exposes the same hover-only trait descriptions as multiplayer.
document.addEventListener('pointermove',event=>{
  if(S.mode!=='sandbox'||event.buttons||activeDrag){return;}
  const square=event.target.closest('#board .sq');
  if(!square){riftHideAbilityTooltip();return;}
  const pos=squareIndex(square.getAttribute('aria-label')),piece=pos&&S.board?.[pos.y]?.[pos.x];
  if(!piece?.ability){riftHideAbilityTooltip();return;}
  if(riftTooltipUnitId!==piece.id||riftAbilityTooltip.hidden)riftShowAbilityTooltip(piece,event);
  else{const left=Math.min(event.clientX+14,window.innerWidth-riftAbilityTooltip.offsetWidth-12),top=Math.min(event.clientY+14,window.innerHeight-riftAbilityTooltip.offsetHeight-12);riftAbilityTooltip.style.left=`${Math.max(12,left)}px`;riftAbilityTooltip.style.top=`${Math.max(12,top)}px`;}
});

function traitBuildSandbox(){
  if(roomSocket){roomSocket.close();roomSocket=null;}
  S=initialState();S.gameMode='sandbox';S.mode='sandbox';S.round=1;S.playerColor='w';S.board=Array.from({length:8},()=>Array(8).fill(null));S.white=[];S.black=[];S.side='w';S.traitPlacement=null;S.traitTool='place';S.traitSandboxPlaying=false;S.traitSandboxStarted=false;S.revolutionActive=false;S.revolutionColor=null;
  const wk=unit('lab_w_king','w','k',4,0,{isRoyal:true,star:1,hp:1,maxHp:1});const bk=unit('lab_b_king','b','k',4,7,{isRoyal:true,star:1,hp:1,maxHp:1});S.white.push(wk);S.black.push(bk);S.board[0][4]=copyPiece(wk);S.board[7][4]=copyPiece(bk);
  S.statusText='';S.selected=null;S.legal=[];document.body.classList.remove('start-screen');document.body.classList.add('trait-lab');$('modalHost').innerHTML=`<section id="traitLabPanel" class="trait-lab-panel" role="region" aria-label="특성 자유 테스트"><div class="trait-lab-head"><strong>특성 자유 테스트</strong><button type="button" class="btn small ghost" id="traitLabExit">메뉴로</button></div><div class="trait-lab-controls"><label>기물<select id="traitKindSelect"><option value="p">폰</option><option value="n">나이트</option><option value="b">비숍</option><option value="r">룩</option><option value="q">퀸</option><option value="k">킹</option></select></label><label>특성<select id="traitAbilitySelect"></select></label><label>진영<select id="traitColorSelect"><option value="w">백</option><option value="b">흑</option></select></label><label>성급<select id="traitStarSelect"><option value="1">★1</option><option value="2">★2</option><option value="3" selected>★3</option></select></label><button class="btn" id="traitEraseMode">지우개</button><button class="btn warn" id="traitResetBoard">기물판 초기화</button><button class="btn" id="traitTurnButton">차례 넘기기</button><button class="btn primary" id="traitGameToggle">게임 시작</button></div><div id="traitLabBench" class="trait-lab-bench" aria-label="자유 테스트 기물"></div></section>`;
  $('board')?.closest('.board-panel')?.after($('traitLabPanel'));
  $('traitLabExit').onclick=()=>{$('traitLabPanel')?.remove();document.body.classList.remove('trait-lab');S=initialState();S.board=makeBoard();freshOffers();recordPosition();showStartMenu();render();};
  $('traitEraseMode').onclick=()=>{if(S.traitTool==='erase'){traitUpdateSandboxPlacement();render();}else{S.traitTool='erase';S.traitPlacement=null;S.selected=null;S.legal=[];render();}};
  $('traitResetBoard').onclick=traitResetSandboxBoard;
  $('traitTurnButton').onclick=()=>{if(S.traitSandboxPlaying)return;S.side=S.side==='w'?'b':'w';S.traitSandboxExtraPieceId=null;S.selected=null;S.legal=[];render();};
  $('traitGameToggle').onclick=traitToggleSandboxGame;
  $('traitKindSelect').onchange=()=>{traitRefreshSandboxAbilities();traitUpdateSandboxPlacement();};
  $('traitAbilitySelect').onchange=()=>traitUpdateSandboxPlacement();$('traitColorSelect').onchange=traitUpdateSandboxPlacement;$('traitStarSelect').onchange=traitUpdateSandboxPlacement;
  traitRefreshSandboxAbilities();traitUpdateSandboxPlacement();render();
}
function traitRefreshSandboxAbilities(){
  const kind=$('traitKindSelect')?.value,select=$('traitAbilitySelect');if(!select)return;
  select.innerHTML=(ABILITY_OPTIONS[kind]||[]).map(([id,name])=>`<option value="${id}">${name}</option>`).join('');
  if(!select.options.length){const option=document.createElement('option');option.value='';option.textContent='특성 없음';select.append(option);}
}
function traitUpdateSandboxPlacement(){
  if(S.mode!=='sandbox'||S.traitSandboxPlaying)return;
  S.traitTool='place';S.traitPlacement={kind:$('traitKindSelect')?.value||'p',color:$('traitColorSelect')?.value||'w',ability:$('traitAbilitySelect')?.value||null,star:Number($('traitStarSelect')?.value||3)};
  const button=$('traitEraseMode');if(button){button.textContent='지우개';button.classList.toggle('active',S.traitTool==='erase');button.setAttribute('aria-pressed',String(S.traitTool==='erase'));}
}
function traitToggleSandboxGame(){
  if(S.mode!=='sandbox')return;
  const panel=$('traitLabPanel'),button=$('traitGameToggle');
  S.traitSandboxPlaying=!S.traitSandboxPlaying;panel?.classList.toggle('playing',S.traitSandboxPlaying);
  if(S.traitSandboxPlaying){if(!S.traitSandboxStarted){S.side='w';S.traitSandboxStarted=true;}S.traitTool='move';S.traitPlacement=null;button.textContent='일시정지';button.classList.remove('primary');}
  else{S.traitTool='place';button.textContent='게임 시작';button.classList.add('primary');traitUpdateSandboxPlacement();}
  S.selected=null;S.legal=[];
  if(S.traitSandboxPlaying&&S.traitSandboxExtraPieceId){const bonus=S.board.flat().find(piece=>piece?.id===S.traitSandboxExtraPieceId);if(bonus){S.selected=bonus;S.legal=legalMoves(S.board,S.side,bonus.id);}}
  render();
}
function traitResetSandboxBoard(){
  if(S.mode!=='sandbox'||S.traitSandboxPlaying)return;
  S.board=Array.from({length:8},()=>Array(8).fill(null));S.white=[];S.black=[];
  const wk=unit('lab_w_king','w','k',4,0,{isRoyal:true,star:1,hp:1,maxHp:1}),bk=unit('lab_b_king','b','k',4,7,{isRoyal:true,star:1,hp:1,maxHp:1});
  S.white.push(wk);S.black.push(bk);S.board[0][4]=copyPiece(wk);S.board[7][4]=copyPiece(bk);
  S.side='w';S.traitSandboxPlaying=false;S.traitSandboxStarted=false;$('traitLabPanel')?.classList.remove('playing');const toggle=$('traitGameToggle');if(toggle){toggle.textContent='게임 시작';toggle.classList.add('primary');}S.revolutionActive=false;S.revolutionColor=null;S.traitSandboxExtraPieceId=null;S._riftIdolQueue=[];S.pendingPromotion=null;S.abilityMode=null;S.selected=null;S.legal=[];S.lastMove=null;S.log=[];S.traitTool='place';traitUpdateSandboxPlacement();render();
}
function traitRenderSandboxBench(){
  const host=$('traitLabBench');if(!host||S.mode!=='sandbox')return;
  const pieces=[...S.white,...S.black].filter(piece=>piece.alive&&!piece.inField);
  host.replaceChildren();
  if(!pieces.length)return;
  for(const piece of pieces){const button=document.createElement('button');button.type='button';button.className='trait-bench-chip';button.textContent=`${icon(piece.kind,piece.color)} ${NAME[piece.kind]} ★${piece.star}`;button.onclick=()=>{S.traitTool='place';S.traitPlacement={unitId:piece.id,kind:piece.kind,color:piece.color,ability:$('traitAbilitySelect')?.value||piece.ability,star:piece.star};const eraser=$('traitEraseMode');eraser?.classList.remove('active');eraser?.setAttribute('aria-pressed','false');};host.append(button);}
}
const traitStartMenuBeforeLab=showStartMenu;
showStartMenu=function(...args){document.body.classList.remove('trait-lab');const result=traitStartMenuBeforeLab(...args);if(!$('traitLabStartButton')){const button=document.createElement('button');button.className='btn full';button.id='traitLabStartButton';button.textContent='특성 자유 테스트';button.onclick=traitBuildSandbox;$('glossaryModeButton')?.parentElement?.insertBefore(button,$('glossaryModeButton'));}return result;};
if($('glossaryModeButton')&&!$('traitLabStartButton')){const button=document.createElement('button');button.className='btn full';button.id='traitLabStartButton';button.textContent='특성 자유 테스트';button.onclick=traitBuildSandbox;$('glossaryModeButton').parentElement.insertBefore(button,$('glossaryModeButton'));}

const traitRenderBeforeLab=render;
render=function(...args){
  const result=traitRenderBeforeLab(...args);
  riftSyncVolumeControl();
  if(S.mode==='sandbox'){
    document.body.classList.add('trait-lab');
    const actor=S.selected?.kind?S.selected:null;
    $('turnTag').textContent=S.side==='w'?'WHITE TO MOVE':'BLACK TO MOVE';$('statusLine').textContent=S.traitSandboxPlaying?`${S.side==='w'?'백':'흑'} 차례입니다.`:S.abilityMode?'특성의 목표를 선택하세요.':actor?`${NAME[actor.kind]} 선택 · ${actor.ability?ABILITY_OPTIONS[actor.kind]?.find(option=>option[0]===actor.ability)?.[1]||'':''}`:'';
    $('phasePill').textContent=S.traitSandboxPlaying?'자유 대국':'자유 테스트';$('stageLabel').textContent=S.traitSandboxPlaying?'TRAIT MATCH':'TRAIT SANDBOX';$('startBtn').style.display='none';$('roundProgress').hidden=true;
    traitRenderSandboxBench();
  }else document.body.classList.remove('trait-lab');
  return result;
};

// All feedback paths, including the custom invalid-move beep, obey one 0–5 level.
setGameVolume=function(level){
  const next=Number(level);if(!Number.isInteger(next)||next<0||next>5)return;
  riftVolumeLevel=next;try{localStorage.setItem(RIFT_VOLUME_STORAGE_KEY,String(next));}catch{}
  for(const audio of chessComAudioCache.values()){
    audio.volume=riftVolumeRatio();if(next===0){audio.pause();try{audio.currentTime=0;}catch{}}
  }
  riftSyncVolumeControl();
};

// Rook, queen and king traits share these client rules in the engine, sandbox and room board.
const riftBasePseudoAfterCurrentTraits=pseudo;
pseudo=function(board,x,y){
  const piece=board?.[y]?.[x];if(!piece)return[];
  if(piece.kind==='k'&&piece.ability==='true-king')return[];
  if(piece.kind==='k'&&piece.ability==='growth'&&!(piece.growthMoves||[]).length)return[];
  if(piece.kind==='q'&&piece.ability==='horse'&&(piece.horseStep||0)%2===1){
    return KNIGHT_DIRS.map(([dx,dy])=>({fx:x,fy:y,tx:x+dx,ty:y+dy})).filter(move=>inside(move.tx,move.ty)&&(!board[move.ty][move.tx]||board[move.ty][move.tx].color!==piece.color));
  }
  let moves=riftBasePseudoAfterCurrentTraits(board,x,y);
  if(piece.kind==='k'&&piece.ability==='growth')for(const kind of piece.growthMoves||[]){
    const proxy=cloneBoard(board);proxy[y][x].kind=kind;proxy[y][x].ability=null;proxy[y][x].isRoyal=false;
    moves.push(...riftBasePseudoAfterCurrentTraits(proxy,x,y).map(move=>({...move,fx:x,fy:y,growthMove:true})));
  }
  if(piece.kind==='r'&&piece.ability==='mace')moves=moves.filter(move=>Math.max(Math.abs(move.tx-x),Math.abs(move.ty-y))<=3);
  if(piece.kind==='q'&&piece.ability==='goddess')moves=moves.filter(move=>Math.max(Math.abs(move.tx-x),Math.abs(move.ty-y))<=3);
  if(piece.kind==='k'&&piece.ability==='general'&&!inCheck(board,piece.color)){
    const homeY=piece.color==='w'?0:7;
    if(y===homeY&&x===4){for(let tx=5;tx<8;tx++){const partner=board[y][tx];if(partner&&partner.color===piece.color&&[...Array(tx-x-1)].every((_,index)=>!board[y][x+index+1]))moves.push({fx:x,fy:y,tx,ty:y,generalCastle:true});}}
  }
  if(piece.star>=2){const king=board.flat().find(unit=>unit?.kind==='k'&&unit.color===piece.color&&unit.ability==='growth');if(king)moves.push({fx:x,fy:y,tx:king.x,ty:king.y,feed:true});}
  return moves;
};

const riftFortifyPseudoBefore= pseudo;
pseudo=function(board,x,y){
  const piece=board?.[y]?.[x],moves=riftFortifyPseudoBefore(board,x,y);
  if(piece?.kind!=='r'||piece.ability!=='fortify')return moves;
  return moves.map(move=>{
    const target=board[move.ty]?.[move.tx];
    const vertical=(y===0||y===7)&&move.tx===x&&move.ty!==y;
    const horizontal=(x===0||x===7)&&move.ty===y&&move.tx!==x;
    return target&&target.color!==piece.color&&(vertical||horizontal)?{...move,fortify:true}:move;
  });
};

function riftProtectedKingSide(board,color){
  return board.flat().some(piece=>piece?.color===color&&((piece.kind==='k'&&piece.ability==='democracy')||(piece.kind==='q'&&piece.ability==='empress')));
}
function riftInSanctuary(board,color,x,y){return board.flat().some(rook=>rook?.kind==='r'&&rook.ability==='paladin'&&rook.color!==color&&Math.abs(rook.x-x)+Math.abs(rook.y-y)===1);}
const riftBaseLegalAfterCurrentTraits=legalMoves;
legalMoves=function(board,color,onlyId=null){
  let moves=riftBaseLegalAfterCurrentTraits(board,color,onlyId);
  const pieces=board.flat().filter(Boolean);
  moves=moves.filter(move=>{
    const source=board[move.fy][move.fx],target=board[move.ty][move.tx];
    if(target?.kind==='q'&&target.ability==='goddess'&&target.goddessAwake&&source.color!==target.color)return false;
    if(!riftSanctuaryPathClear(board,color,move))return false;
    return true;
  });
  if(riftProtectedKingSide(board,color)&&inCheck(board,color)){
    const pseudoMoves=pieces.filter(piece=>piece.color===color).flatMap(piece=>pseudo(board,piece.x,piece.y));
    moves=pseudoMoves.filter(move=>{const target=board[move.ty][move.tx];return !(target?.kind==='q'&&target.ability==='goddess'&&target.goddessAwake&&target.color!==color)&&riftSanctuaryPathClear(board,color,move);});
  }
  return moves;
};

function riftStrike(board,x,y,color){const target=board[y]?.[x];if(!target||target.color===color||target.fusionProtected||target.isRoyal||target.kind==='r'&&target.ability==='paladin'||target.kind==='q'&&target.ability==='goddess'&&target.goddessAwake)return;if(target.kind==='k'&&target.ability==='zombie'&&target.hp>1){target.hp--;return}board[y][x]=null;}
function riftMagnetStrike(board,color){
  const rooks=board.flat().filter(piece=>piece?.kind==='r'&&piece.ability==='magnet'&&piece.color===color);
  for(let i=0;i<rooks.length;i++)for(let j=i+1;j<rooks.length;j++){
    const a=rooks[i],b=rooks[j];if(a.x!==b.x&&a.y!==b.y)continue;
    const dx=Math.sign(b.x-a.x),dy=Math.sign(b.y-a.y);let x=a.x+dx,y=a.y+dy;
    while(x!==b.x||y!==b.y){riftStrike(board,x,y,color);x+=dx;y+=dy;}
  }
}
const riftApplyBeforeGrandTraits=applyMove;
applyMove=function(board,move){
  if(move.feed){
    const next=cloneBoard(board),feeder=next[move.fy][move.fx],king=next[move.ty][move.tx];
    if(!feeder||feeder.color!==king?.color||feeder.star<2||king.ability!=='growth')return next;
    next[move.fy][move.fx]=null;king.growthMoves=[...new Set([...(king.growthMoves||[]),feeder.kind])];king.growthSize=(king.growthSize||0)+1;king.hasMoved=true;return next;
  }
  if(move.generalCastle){
    const next=cloneBoard(board),king=next[move.fy][move.fx],partner=next[move.ty][move.tx];
    if(king?.ability!=='general'||partner?.color!==king.color)return next;
    next[move.fy][move.fx]=partner;next[move.ty][move.tx]=king;partner.x=move.fx;partner.y=move.fy;king.x=move.tx;king.y=move.ty;king.hasMoved=partner.hasMoved=true;return next;
  }
  const moving=board[move.fy]?.[move.fx],before={x:move.fx,y:move.fy},next=riftApplyBeforeGrandTraits(board,move),piece=next.flat().find(unit=>unit?.id===moving?.id);
  if(piece?.kind==='b'&&piece.ability==='windmill')piece.windmillLastAxis=move.fx===move.tx||move.fy===move.ty?'orthogonal':'diagonal';
  if(piece?.kind==='q'&&piece.ability==='horse')piece.horseStep=((piece.horseStep||0)+1)%2;
  if(piece?.kind==='r'&&piece.ability==='mace'){
    piece.maceMoves=(piece.maceMoves||0)+1;
    if(piece.maceMoves%2===0){const vertical=move.fx===move.tx,targets=vertical?[[move.tx-1,move.ty],[move.tx+1,move.ty]]:[[move.tx,move.ty-1],[move.tx,move.ty+1]];for(const [x,y] of targets)riftStrike(next,x,y,piece.color);}
  }
  return next;
};

function riftEndTurn(board,color){
  let trueKingWins=false;
  for(const piece of board.flat().filter(unit=>unit?.color===color)){
    if(piece.kind==='q'&&piece.ability==='goddess'){
      piece.goddessTurns=(piece.goddessTurns||0)+1;if(piece.goddessTurns>=10)piece.goddessAwake=true;
    }
    if(piece.kind==='k'&&piece.ability==='true-king'){piece.trueKingTurns=(piece.trueKingTurns||0)+1;if(piece.trueKingTurns>=15)trueKingWins=true;}
    if(piece.kind==='r'&&piece.ability==='gate'&&(piece.x===0||piece.x===7)&&(piece.y===0||piece.y===7)){
      piece.gateTurnCount=(piece.gateTurnCount||0)+1;
      const rows=color==='w'?[0,1,2,3]:[4,5,6,7],empty=[];for(const y of rows)for(let x=0;x<8;x++)if(!board[y][x])empty.push({x,y});
      if(empty.length){let seed=piece.id.length*37+piece.gateTurnCount*71+(S.round||1)*13;for(const ch of piece.id)seed=(seed*33+ch.charCodeAt(0))>>>0;const at=empty[seed%empty.length],spawn={id:`${color}_gate_${seed.toString(36)}_${piece.gateTurnCount}`,color,kind:'p',x:at.x,y:at.y,home:{x:at.x,y:at.y},origin:{x:at.x,y:at.y},star:1,hp:1,maxHp:1,ability:null,isRoyal:false,hasMoved:false,alive:true,inField:true,summonedByGate:true};board[at.y][at.x]=spawn;const roster=color==='w'?S.white:S.black;if(!roster.some(unit=>unit.id===spawn.id))roster.push(copyPiece(spawn));}
    }
  }
  riftMagnetStrike(board,color);
  return trueKingWins;
}
function riftDeclareTraitWin(color,reason){if(S.mode==='sandbox')return;const owner=S.playerColor||'w';S.mode='finished';S.finish={outcome:color===owner?'win':'loss',reason};S.selected=null;S.legal=[];showFinal();}
const riftIsCheckmateBeforeGrandTraits=isCheckmate;
isCheckmate=function(board,color){return riftProtectedKingSide(board,color)?false:riftIsCheckmateBeforeGrandTraits(board,color);};
const riftFinishRulesBeforeGrandTraits=finishByRules;
finishByRules=function(...args){if(riftProtectedKingSide(S.board,S.side)&&!legalMoves(S.board,S.side).length)return false;return riftFinishRulesBeforeGrandTraits(...args);};

const riftApplyLiveBeforeGrandTraits=applyLiveMove;
applyLiveMove=function(move){
  const mover=S.board[move.fy][move.fx],target=move.ep?S.board[move.fy][move.tx]:S.board[move.ty][move.tx];
  const empresses=new Map(S.board.flat().filter(piece=>piece?.kind==='q'&&piece.ability==='empress').map(piece=>[piece.id,piece.color]));
  const result=riftApplyLiveBeforeGrandTraits(move);
  if(mover?.kind==='q'&&mover.ability==='idol'){
    const queen=S.board.flat().find(piece=>piece?.id===mover.id);
    const movable=new Set(legalMoves(S.board,queen?.color||mover.color).map(move=>S.board[move.fy][move.fx]?.id));
    S._riftIdolQueue=queen?S.board.flat().filter(piece=>piece?.color===queen.color&&piece.id!==queen.id&&Math.max(Math.abs(piece.x-queen.x),Math.abs(piece.y-queen.y))===1&&movable.has(piece.id)).map(piece=>piece.id):[];
  }else if(S.pendingExtra?.type==='idol')S._riftIdolQueue=(S._riftIdolQueue||[]).filter(id=>id!==mover?.id);
  for(const [id,color] of empresses)if(!S.board.flat().some(piece=>piece?.id===id))S._riftEmpressWinner=mover?.color||color;
  return result;
};

function riftFinishIfEmpressCaptured(){
  const winner=S._riftEmpressWinner;if(!winner)return;S._riftEmpressWinner=null;
  const reason='황후 퀸이 잡혔습니다.';
  if(S.mode==='finished'){const owner=S.gameMode==='multi'?S.playerColor:'w';S.finish={outcome:winner===owner?'win':'loss',reason};showFinal();}
  else riftDeclareTraitWin(winner,reason);
}
const riftMoveBeforeEmpressEnd=moveSelected;
moveSelected=function(...args){const result=riftMoveBeforeEmpressEnd(...args);riftFinishIfEmpressCaptured();return result;};

const riftCompleteBeforeGrandTraits=completePlayerTurn;
completePlayerTurn=function(...args){
  if(S.mode==='battle'&&Array.isArray(S._riftIdolQueue)&&S._riftIdolQueue.length){
    let id=null;while(S._riftIdolQueue.length&&!id){const next=S._riftIdolQueue.shift(),piece=S.board.flat().find(unit=>unit?.id===next);if(piece&&legalMoves(S.board,'w',next).length)id=next;}
    if(id){const piece=S.board.flat().find(unit=>unit?.id===id);S._riftIdolQueue.unshift(id);S.pendingExtra={id,type:'idol'};S.selected={x:piece.x,y:piece.y};S.legal=legalMoves(S.board,'w',id);S.statusText='아이돌 영역 · 아군 기물을 한 번씩 움직이세요.';render();return;}
  }
  const beforeSide=S.side,result=riftCompleteBeforeGrandTraits(...args);
  if(S.mode==='battle'&&beforeSide==='w'&&S.side==='b'){const won=riftEndTurn(S.board,'w');writeBack(S.board);if(won)riftDeclareTraitWin('w','진정한 왕이 15턴을 생존했습니다.');}
  return result;
};

const riftBotTurnBeforeGrandTraits=botTurn;
botTurn=function(...args){
  const result=riftBotTurnBeforeGrandTraits(...args);
  riftFinishIfEmpressCaptured();
  if(S.mode==='battle'&&S.side==='w'&&S._riftIdolQueue?.length){let queue=[...S._riftIdolQueue];S._riftIdolQueue=[];while(queue.length){const id=queue.shift(),piece=S.board.flat().find(unit=>unit?.id===id);if(!piece)continue;const moves=legalMoves(S.board,'b',id);if(!moves.length)continue;const move=chooseBotMove(moves),bonus=applyLiveMove(move);addLog(bonus.label,'b','아이돌 영역',false,staticEval(S.board),null);if(S._riftIdolQueue?.length){queue.push(...S._riftIdolQueue.filter(next=>!queue.includes(next)));S._riftIdolQueue=[];}if(isCheckmate(S.board,'w')){finishCheckmate('w');break;}}}
  if(S.mode==='battle'&&S.side==='w'){const won=riftEndTurn(S.board,'b');writeBack(S.board);if(won)riftDeclareTraitWin('b','상대의 진정한 왕이 15턴을 생존했습니다.');}
  return result;
};

const riftFieldCostBeforeGate=fieldCost;
fieldCost=function(){return riftFieldCostBeforeGate()-S.white.filter(piece=>piece.alive&&piece.inField&&piece.summonedByGate).reduce((sum,piece)=>sum+cost(piece),0);};

const riftRoomMoveBeforeGrandTraits=applyRoomMove;
applyRoomMove=function(move,side,send,serverExtra=null){
  if(S.mode!=='roomBattle')return riftRoomMoveBeforeGrandTraits(move,side,send,serverExtra);
  const mover=S.board?.[move.fy]?.[move.fx],previousIncoming=S.riftIncomingExtra;
  if(S.pendingExtra)S.riftIncomingExtra=true;
  if(mover?.kind==='q'&&mover.ability==='idol'&&serverExtra===null){const preview=applyMove(S.board,move),queen=preview.flat().find(piece=>piece?.id===mover.id),movable=new Set(legalMoves(preview,side).map(candidate=>preview[candidate.fy][candidate.fx]?.id));if(queen&&preview.flat().some(piece=>piece?.color===side&&piece.id!==queen.id&&Math.max(Math.abs(piece.x-queen.x),Math.abs(piece.y-queen.y))===1&&movable.has(piece.id)))S.riftIncomingExtra=true;}
  const result=riftRoomMoveBeforeGrandTraits(move,side,send,serverExtra);S.riftIncomingExtra=previousIncoming;
  riftFinishIfEmpressCaptured();
  const extra=!!S.pendingExtra||S.side===side;
  if(!extra){riftEndTurn(S.board,side);writeBack(S.board);}
  return result;
};

const riftRoomMessageBeforeGrandTraits=handleRoomMessage;
handleRoomMessage=function(message){
  if(message?.type==='move'&&S.mode==='roomBattle'){const previous=S.riftIncomingExtra;S.riftIncomingExtra=!!message.extra;if(message.clocks)resetRoundClocks(message.clocks);try{const result=applyRoomMove(message.move,message.side,false,message.extraIds||!!message.extra);S.clockRound=S.round;S.clockActiveSide=S.side;S.clockTurnStartedAt=Date.now();return result;}finally{S.riftIncomingExtra=previous;}}
  return riftRoomMessageBeforeGrandTraits(message);
};

const riftClickSquareBeforeGrandTraits=clickSquare;
clickSquare=function(x,y){
  const sandbox=S.mode==='sandbox',oldSide=S.side,selected=S.selected&&typeof S.selected==='object'?S.board?.[S.selected.y]?.[S.selected.x]:null,isMove=sandbox&&selected&&S.legal?.some(move=>move.tx===x&&move.ty===y),mover=isMove?selected:null;
  const result=riftClickSquareBeforeGrandTraits(x,y);
  if(sandbox&&mover&&S.side!==oldSide){
    if(mover.kind==='q'&&mover.ability==='idol'){
      const queen=S.board.flat().find(piece=>piece?.id===mover.id),movable=new Set(legalMoves(S.board,oldSide).map(move=>S.board[move.fy][move.fx]?.id));S._riftIdolQueue=queen?S.board.flat().filter(piece=>piece?.color===queen.color&&piece.id!==queen.id&&Math.max(Math.abs(piece.x-queen.x),Math.abs(piece.y-queen.y))===1&&movable.has(piece.id)).map(piece=>piece.id):[];
    }else if(S._riftIdolQueue?.length)S._riftIdolQueue=S._riftIdolQueue.filter(id=>id!==mover.id);
    if(S._riftIdolQueue?.length){let id=null,piece=null;while(S._riftIdolQueue.length&&!id){const next=S._riftIdolQueue.shift(),candidate=S.board.flat().find(unit=>unit?.id===next);if(candidate&&legalMoves(S.board,oldSide,next).length){id=next;piece=candidate;}}if(id){S._riftIdolQueue.unshift(id);S.side=oldSide;S.selected=piece;S.legal=legalMoves(S.board,oldSide,id);render();return result;}}
    S._riftIdolQueue=[];const won=riftEndTurn(S.board,oldSide);writeBack(S.board);if(won)riftDeclareTraitWin(oldSide,'진정한 왕이 15턴을 생존했습니다.');render();
  }
  return result;
};

const riftTraitRenderBeforeFinalArt=renderBoard;
renderBoard=function(...args){
  const result=riftTraitRenderBeforeFinalArt(...args);
  const cells=[...$('board').children].filter(cell=>cell.matches('.sq'));
  for(const cell of cells){cell.classList.remove('idol-zone','sanctuary-zone','magnet-field','trait-zone','zone-edge-top','zone-edge-right','zone-edge-bottom','zone-edge-left','idol-edge-top','idol-edge-right','idol-edge-bottom','idol-edge-left','sanctuary-edge-top','sanctuary-edge-right','sanctuary-edge-bottom','sanctuary-edge-left');cell.style.removeProperty('--trait-zone-fill');cell.style.removeProperty('--trait-zone-outline');}
  for(const cell of cells){const pos=squareIndex(cell.getAttribute('aria-label')),piece=S.board?.[pos.y]?.[pos.x],art=cell.querySelector('.trait-piece-art');if(!piece||!art)continue;
    if(piece.ability==='growth'&&piece.growthSize){art.style.transform=`scale(${Math.min(1.25,0.72+piece.growthSize*0.1)})`;}
  }
  const cellAt=(x,y)=>inside(x,y)?$('board').querySelector(`[aria-label="${coord(x,y)}"]`):null;
  const regionCells=new Map(),addRegion=(name,squares)=>{for(const [x,y] of squares){if(!inside(x,y))continue;const key=`${x},${y}`,cell=cellAt(x,y);if(!cell)continue;let kinds=regionCells.get(key);if(!kinds)regionCells.set(key,kinds=new Set());kinds.add(name);cell.classList.add(`${name}-zone`);}};
  for(const cell of cells)if(cell.classList.contains('ring-zone')){const pos=squareIndex(cell.getAttribute('aria-label'));addRegion('ring',[[pos.x,pos.y]]);}
  for(const piece of S.board.flat().filter(Boolean)){
    if(piece.kind==='q'&&piece.ability==='idol'){const area=[];for(let y=piece.y-1;y<=piece.y+1;y++)for(let x=piece.x-1;x<=piece.x+1;x++)area.push([x,y]);addRegion('idol',area);}
    if(piece.kind==='r'&&piece.ability==='paladin')addRegion('sanctuary',[[piece.x,piece.y],[piece.x+1,piece.y],[piece.x-1,piece.y],[piece.x,piece.y+1],[piece.x,piece.y-1]]);
  }
  const regionColor={ring:[204,145,238],idol:[244,164,212],sanctuary:[244,223,140]},outlineColor={idol:[238,131,190],sanctuary:[230,198,77]},outlineCells=new Set([...regionCells].filter(([,kinds])=>kinds.has('idol')||kinds.has('sanctuary')).map(([key])=>key));
  const blend=(kinds,palette,alpha)=>{const colors=[...kinds].map(kind=>palette[kind]).filter(Boolean);if(!colors.length)return '';const rgb=[0,1,2].map(index=>Math.round(colors.reduce((sum,color)=>sum+color[index],0)/colors.length));return alpha==null?`rgb(${rgb.join(',')})`:`rgba(${rgb.join(',')},${alpha})`;};
  for(const [key,kinds] of regionCells){const [x,y]=key.split(',').map(Number),cell=cellAt(x,y);if(!cell)continue;cell.classList.add('trait-zone');cell.style.setProperty('--trait-zone-fill',blend(kinds,regionColor,Math.min(.42,.20+.09*(kinds.size-1))));const outlined=[...kinds].filter(kind=>outlineColor[kind]);if(outlined.length)cell.style.setProperty('--trait-zone-outline',blend(outlined,outlineColor));}
  for(const key of outlineCells){const [x,y]=key.split(',').map(Number),cell=cellAt(x,y);if(!cell)continue;for(const [edge,dx,dy] of [['top',0,1],['right',1,0],['bottom',0,-1],['left',-1,0]])if(!outlineCells.has(`${x+dx},${y+dy}`))cell.classList.add(`zone-edge-${edge}`);}
  const magnets=S.board.flat().filter(piece=>piece?.kind==='r'&&piece.ability==='magnet'),wires=[];
  for(let i=0;i<magnets.length;i++)for(let j=i+1;j<magnets.length;j++){const a=magnets[i],b=magnets[j];if(a.color!==b.color||(a.x!==b.x&&a.y!==b.y))continue;const horizontal=a.y===b.y,forward=horizontal?Math.sign(b.x-a.x):Math.sign(b.y-a.y),count=Math.abs(horizontal?b.x-a.x:b.y-a.y),points=[];for(let step=0;step<=count;step++){const x=horizontal?a.x+forward*step:a.x,y=horizontal?a.y:a.y+forward*step,jitter=step>0&&step<count?(step%2?8:-8):0;points.push(`${50+x*100+(horizontal?0:jitter)},${50+(7-y)*100+(horizontal?jitter:0)}`);}wires.push({color:a.color==='b'?'#35c765':'#39a8ff',line:`<polyline points="${points.join(' ')}"/>`});}
  const boardElement=$('board');boardElement.querySelector('.magnet-overlay')?.remove();if(wires.length){const border=parseFloat(getComputedStyle(boardElement).borderLeftWidth)||0,overlay=document.createElementNS('http://www.w3.org/2000/svg','svg');overlay.setAttribute('class','magnet-overlay');overlay.setAttribute('viewBox','0 0 800 800');overlay.setAttribute('aria-hidden','true');overlay.style.inset=`${border}px`;overlay.style.width=`calc(100% - ${border*2}px)`;overlay.style.height=`calc(100% - ${border*2}px)`;const colors=[...new Set(wires.map(wire=>wire.color))],groups=colors.map(color=>`<g fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" filter="url(#magnetGlow)">${wires.filter(wire=>wire.color===color).map(wire=>wire.line).join('')}</g>`).join('');overlay.innerHTML=`<defs><filter id="magnetGlow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>${groups}`;boardElement.append(overlay);}
  return result;
};

attacked=function(board,x,y,byColor){
  const targetTeam=byColor==='w'?'b':'w';
  if(riftInSanctuary(board,targetTeam,x,y)&&!board.some((row,sy)=>row.some((piece,sx)=>piece?.color===byColor&&piece.kind==='n'&&KNIGHT_DIRS.some(([dx,dy])=>sx+dx===x&&sy+dy===y))))return false;
  const test=cloneBoard(board);for(const row of test)for(const piece of row)if(piece?.kind==='k'){piece.ability=null;piece.hasMoved=true;}
  test[y][x]={id:'__rift_attack_target__',color:targetTeam,kind:'decoy',x,y,star:1,hp:1,maxHp:1,isRoyal:false,ability:null};
  return test.some((row,sy)=>row.some((piece,sx)=>piece?.color===byColor&&pseudo(test,sx,sy).some(move=>move.tx===x&&move.ty===y&&riftSanctuaryPathClear(test,byColor,move))));
};
playChessComSound=function(name){
  if(riftVolumeLevel===0)return;
  if(name==='checkmate'){playChessComSound('check');window.setTimeout(()=>playChessComSound('end'),260);return;}
  const file=chessComSoundFiles[name];if(!file)return;
  let audio=chessComAudioCache.get(name);if(!audio){audio=new Audio(chessComSoundBase+file);audio.preload='auto';chessComAudioCache.set(name,audio);}
  try{audio.volume=riftVolumeRatio();audio.currentTime=0;const playing=audio.play();if(playing?.catch)playing.catch(()=>{});}catch{}
};
riftPlayRejectedActionBeep=function(){
  if(!riftVolumeLevel)return;
  try{
    const AudioContextClass=window.AudioContext||window.webkitAudioContext;if(!AudioContextClass)return;
    if(!riftRejectedActionAudio)riftRejectedActionAudio=new AudioContextClass();
    const context=riftRejectedActionAudio,resumed=context.resume?.();resumed?.catch?.(()=>{});const start=context.currentTime,scale=riftVolumeLevel/5;
    for(const[offset,frequency]of[[0,740],[.12,520]]){const oscillator=context.createOscillator(),gain=context.createGain(),time=start+offset;oscillator.type='square';oscillator.frequency.setValueAtTime(frequency,time);gain.gain.setValueAtTime(.0001,time);gain.gain.exponentialRampToValueAtTime(.055*scale,time+.012);gain.gain.exponentialRampToValueAtTime(.0001,time+.085);oscillator.connect(gain);gain.connect(context.destination);oscillator.start(time);oscillator.stop(time+.09);}
  }catch{}
};
function traitPositionVolumePanel(){
  const panel=$('volumePanel'),button=$('volumeSettingsButton');if(!panel||panel.hidden||!button)return;
  panel.style.position='fixed';panel.style.width='min(320px, calc(100vw - 24px))';const rect=button.getBoundingClientRect();
  requestAnimationFrame(()=>{const width=panel.offsetWidth,height=panel.offsetHeight,left=Math.max(12,Math.min(rect.right-width,innerWidth-width-12)),top=Math.max(12,Math.min(rect.bottom+8,innerHeight-height-12));panel.style.left=`${left}px`;panel.style.right='auto';panel.style.top=`${top}px`;});
}
const traitToggleVolumeBeforePosition=toggleVolumeSettings;
toggleVolumeSettings=function(){const panel=$('volumePanel');if(!panel)return;panel.hidden=!panel.hidden;if(!panel.hidden)traitPositionVolumePanel();riftSyncVolumeControl();};
const traitVolumeButton=$('volumeSettingsButton');
if(traitVolumeButton){traitVolumeButton.removeEventListener('click',traitToggleVolumeBeforePosition);traitVolumeButton.addEventListener('click',toggleVolumeSettings);}
window.addEventListener('resize',traitPositionVolumePanel);
document.addEventListener('click',event=>{
  const panel=$('volumePanel'),button=$('volumeSettingsButton');
  if(panel&&!panel.hidden&&!panel.contains(event.target)&&!button?.contains(event.target))closeVolumeSettings();
},true);

riftSyncVolumeControl();

/* Requested endgame and royal-capture rules. */
function riftFusionMoves(board,piece,x,y){
  const moves=[],seen=new Set(),add=(tx,ty)=>{if(!inside(tx,ty))return;const target=board[ty][tx];if(target?.color===piece.color||target?.ability==='assassin'&&!piece.isRoyal||target?.kind==='q'&&target.ability==='goddess'&&target.goddessAwake)return;const key=tx+','+ty;if(!seen.has(key)){seen.add(key);moves.push({fx:x,fy:y,tx,ty});}};
  for(const[dx,dy]of [[1,1],[1,-1],[-1,1],[-1,-1]])for(let d=1;d<8;d++){const tx=x+dx*d,ty=y+dy*d;if(!inside(tx,ty))break;const target=board[ty][tx];if(target){if(target.color!==piece.color)add(tx,ty);break;}add(tx,ty);}
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)if(dx||dy)add(x+dx,y+dy);
  return moves;
}
const riftRequestedPseudoBefore=pseudo;
pseudo=function(board,x,y){
  const piece=board?.[y]?.[x];if(!piece)return[];
  if(piece.kind==='b'&&piece.ability==='fusion'&&(piece.fusionActive||board.flat().filter(other=>other?.color===piece.color&&other.kind==='b'&&other.ability==='fusion').length>=2))return riftFusionMoves(board,piece,x,y);
  return riftRequestedPseudoBefore(board,x,y);
};
const riftRequestedLegalBefore=legalMoves;
legalMoves=function(board,color,onlyId=null){
  const allowed=move=>{
    const source=board?.[move.fy]?.[move.fx];
    if(!source||source.kind==='n'||move.kingSwap||move.generalCastle||move.mount||move.dismount||move.feed)return true;
    return riftSanctuaryPathClear(board,color,move);
  };
  const safe=riftRequestedLegalBefore(board,color,onlyId).filter(allowed);
  if(safe.length||!inCheck(board,color))return safe;
  const candidates=board.flat().filter(piece=>piece?.color===color&&(!onlyId||piece.id===onlyId)).flatMap(piece=>pseudo(board,piece.x,piece.y));
  return candidates.filter(move=>allowed(move)&&!(board[move.ty][move.tx]?.kind==='q'&&board[move.ty][move.tx]?.ability==='goddess'&&board[move.ty][move.tx]?.goddessAwake));
};
const riftRequestedAttackBefore=attacked;
attacked=function(board,x,y,byColor){
  const targetColor=byColor==='w'?'b':'w';
  if(riftInSanctuary(board,targetColor,x,y)){
    const knightCanAttack=board.some((row,sy)=>row.some((piece,sx)=>piece?.color===byColor&&piece.kind==='n'&&KNIGHT_DIRS.some(([dx,dy])=>sx+dx===x&&sy+dy===y)));
    if(!knightCanAttack)return false;
  }
  return riftRequestedAttackBefore(board,x,y,byColor);
};
function riftSanctuaryPathClear(board,color,move){
  const piece=board?.[move.fy]?.[move.fx];if(!piece||piece.kind==='n'||move.kingSwap||move.generalCastle||move.mount||move.dismount||move.feed||move.fortify)return true;
  const from=riftInSanctuary(board,color,move.fx,move.fy),dx=move.tx-move.fx,dy=move.ty-move.fy;if(dx&&dy&&Math.abs(dx)!==Math.abs(dy)||!dx&&!dy)return true;
  const to=riftInSanctuary(board,color,move.tx,move.ty),target=board?.[move.ty]?.[move.tx],captures=move.ep||!!target&&target.color!==color;
  if(from&&!to&&!captures)return false;
  const sx=Math.sign(dx),sy=Math.sign(dy),distance=Math.max(Math.abs(dx),Math.abs(dy));let leftSanctuary=!from;
  for(let step=1;step<=distance;step++){if(riftInSanctuary(board,color,move.fx+sx*step,move.fy+sy*step)){if(leftSanctuary)return false;}else leftSanctuary=true;}
  return true;
}
function riftKingProtected(color,board=S.board){
  if(!S.kingProtection)S.kingProtection={w:false,b:false};
  if(board?.flat().some(piece=>piece?.color===color&&piece.kind==='k'&&piece.ability==='democracy'))S.kingProtection[color]=true;
  return !!S.kingProtection[color]||!!board?.flat().some(piece=>piece?.color===color&&piece.kind==='q'&&piece.ability==='empress');
}
function riftKingCanBeAbsent(color){
  const roster=color==='w'?S.white:S.black;
  return riftKingProtected(color,S.board)||!!roster?.some(piece=>piece?.alive&&piece.inField&&piece.kind==='q'&&piece.ability==='empress');
}
const riftRequiredKingCheck=hasFieldKing;
hasFieldKing=function(){return riftRequiredKingCheck()||riftKingCanBeAbsent('w')&&!S.board?.flat().some(piece=>piece?.color==='w'&&piece.kind==='k'&&piece.isRoyal);};
isCheckmate=function(){return false;};
finishCheckmate=function(color){
  S.side=color==='w'?'b':'w';S.selected=null;S.legal=[];S.pendingExtra=null;S.abilityMode=null;
  S.statusText='체크 상태입니다. 킹을 직접 잡아야 승리합니다.';render();
  if(S.mode==='battle'&&S.side==='b')setTimeout(botTurn,180);
};
const riftRequestedFinishRules=finishByRules;
finishByRules=function(...args){
  if(S._directKingEnding)return true;
  const side=S.side,legal=legalMoves(S.board,side);
  if(!legal.length&&inCheck(S.board,side)){
    S.side=side==='w'?'b':'w';S.statusText='체크메이트로 끝나지 않습니다. 상대가 킹을 직접 잡아야 합니다.';
    render();if(S.mode==='battle'&&S.side==='b')setTimeout(botTurn,180);return false;
  }
  if(!S.board?.flat().some(piece=>piece?.color===side&&piece.kind==='k'&&piece.isRoyal)&&riftKingProtected(side,S.board))return false;
  return riftRequestedFinishRules(...args);
};
const riftRequestedLiveMove=applyLiveMove;
applyLiveMove=function(move){
  const before=S.board,target=move.ep?before?.[move.fy]?.[move.tx]:before?.[move.ty]?.[move.tx],targetColor=target?.color;
  const targetWasRoyal=!!target?.isRoyal&&target.kind==='k';
  if(targetWasRoyal&&target.ability==='democracy')riftKingProtected(targetColor,before);
  const protectedByEmpress=targetWasRoyal&&before.flat().some(piece=>piece?.color===targetColor&&piece.kind==='q'&&piece.ability==='empress');if(targetWasRoyal&&protectedByEmpress){if(!S.kingProtection)S.kingProtection={w:false,b:false};S.kingProtection[targetColor]=true;}
  const result=riftRequestedLiveMove(move);
  const kingSurvived=targetWasRoyal&&S.board.flat().some(piece=>piece?.id===target.id);
  if(targetWasRoyal&&!kingSurvived&&S.mode==='battle'){
    if(!S.kingProtection)S.kingProtection={w:false,b:false};
    const protectedKing=!!S.kingProtection[targetColor]||protectedByEmpress;
    if(!protectedKing){
      S._directKingEnding=true;S.mode='finished';S.finish={outcome:targetColor===(S.playerColor||'w')?'loss':'win',reason:'킹이 직접 잡혔습니다.'};
      S.selected=null;S.legal=[];S.pendingExtra=null;S.abilityMode=null;showFinal();
    }
  }
  return result;
};
const riftRequestedCompleteTurn=completePlayerTurn;
completePlayerTurn=function(...args){if(S._directKingEnding)return;return riftRequestedCompleteTurn(...args);};

/* Trait art and action updates requested for this release. */
const riftRequestedRenderBoardBeforeWings=renderBoard;
renderBoard=function(...args){
  const result=riftRequestedRenderBoardBeforeWings(...args);
  for(let y=0;y<8;y++)for(let x=0;x<8;x++){
    const piece=S.board?.[y]?.[x],cell=$('board')?.querySelector('[aria-label="'+coord(x,y)+'"]');if(!piece||!cell)continue;
    if(piece.kind==='q'&&piece.ability==='goddess'&&piece.goddessAwake){
      cell.querySelector('.hp')?.remove();let wings=cell.querySelector('.trait-goddess-wings');
      if(!wings){wings=document.createElement('img');wings.className='trait-goddess-wings '+piece.color;wings.src='/pieces/angelwings.svg';wings.alt='';wings.setAttribute('aria-hidden','true');const glyph=cell.querySelector('.piece');if(glyph)cell.insertBefore(wings,glyph);else cell.append(wings);}
    }else cell.querySelector('.trait-goddess-wings')?.remove();
  }
  return result;
};
const riftRequestedTraitArt=traitPieceArt;
traitPieceArt=function(piece){if(piece?.kind==='q'&&piece.ability==='goddess')return '';return riftRequestedTraitArt(piece);};
const riftRequestedBeginAbduct=beginAbility;
beginAbility=function(){
  if(S.mode!=='battle'||!S.selected||typeof S.selected!=='object')return riftRequestedBeginAbduct();
  const piece=S.board?.[S.selected.y]?.[S.selected.x];
  if(piece?.kind==='q'&&piece.ability==='abduct'){
    S.abilityMode={type:'abductPick',queenId:piece.id};
    S.legal=queenRaySquares(S.board,piece.x,piece.y,false).filter(square=>square.p&&square.p.color!==piece.color&&square.p.kind!=='decoy').map(square=>({tx:square.x,ty:square.y,ability:'abductPick'}));
    S.statusText='퀸의 행마선에 있는 적 기물을 선택하세요.';render();return;
  }
  return riftRequestedBeginAbduct();
};
const riftRequestedAbductSquare=handleAbilitySquare;
handleAbilitySquare=function(x,y){
  const mode=S.abilityMode;
  if(!mode||!['abductPick','abductPlace'].includes(mode.type))return riftRequestedAbductSquare(x,y);
  if(mode.type==='abductPick'){
    const target=S.board?.[y]?.[x],queen=S.board?.flat().find(piece=>piece?.id===mode.queenId);
    if(!target||!queen||target.color===queen.color||target.kind==='decoy'||!S.legal.some(move=>move.tx===x&&move.ty===y))return;
    S.abilityMode={type:'abductPlace',queenId:queen.id,targetId:target.id};
    S.legal=queenSlideSquares(S.board,queen,target).map(square=>({tx:square.x,ty:square.y,slide:square.slide,ability:'abductPlace'}));
    S.statusText='같은 선의 빈칸을 선택해 끌어오거나 밀어내세요.';render();return;
  }
  if(!S.legal.some(move=>move.tx===x&&move.ty===y))return;
  const target=S.board.flat().find(piece=>piece?.id===mode.targetId),queen=S.board.flat().find(piece=>piece?.id===mode.queenId);
  if(!target||!queen)return;
  if(!riftSanctuaryPathClear(S.board,target.color,{fx:target.x,fy:target.y,tx:x,ty:y})){riftPlayRejectedActionBeep();return;}
  const next=cloneBoard(S.board);next[target.y][target.x]=null;next[y][x]=copyPiece(target);next[y][x].x=x;next[y][x].y=y;
  if(inCheck(next,queen.color)||target.isRoyal&&inCheck(next,target.color)){toast('이동 후 킹이 공격받는 위치는 선택할 수 없습니다.');return;}
  const from=coord(target.x,target.y),slide=S.legal.find(move=>move.tx===x&&move.ty===y)?.slide;
  S.board[target.y][target.x]=null;S.board[y][x]=target;target.x=x;target.y=y;writeBack(S.board);
  S.lastMove={fx:queen.x,fy:queen.y,tx:x,ty:y};S.halfmoveClock=0;
  addLog('염동력자 '+from+'→'+coord(x,y)+' ('+(slide==='pull'?'당김':'밀기')+')',queen.color,'특수 능력',false,staticEval(S.board),0);
  completePlayerTurn();
};
const riftRequestedRenderBeforeFusion=render;
render=function(...args){
  return riftRequestedRenderBeforeFusion(...args);
};

/* Trait glossary wording for the newly clarified mechanics. */
for(const[kind,updates]of Object.entries({
  r:{cannon:'같은 행·열에서 포가 아닌 기물 하나를 반드시 넘어야 합니다. 넘은 뒤에는 다음 기물 전까지 여러 칸 이동하거나 적을 잡을 수 있습니다. 넘을 기물이 없거나 다른 포를 넘기려 하면 움직일 수 없습니다.',paladin:'성역에 있는 적 기물은 나이트를 제외하면 들어오거나 통과할 수 없습니다. 갇힌 적은 기물을 잡거나 성기사가 이동해 성역이 사라져야 나갈 수 있습니다. 성기사는 대각선 공격으로만 잡힙니다.'},
  q:{abduct:'행마법에 해당되는 기물을 밀쳐서 염동력자의 행마법에 걸리는 뒤에 있는 기물을 그 방향으로 같이 밀려나게 하거나, 퀸 바로 앞 칸으로 자동으로 당겨옵니다.',goddess:'처음에는 최대 3칸 이동합니다. 10번의 자기 차례를 생존하면 누구에게도 잡히지 않습니다.',idol:'퀸처럼 움직이지만 기물을 잡을 수 없습니다. 콘서트 영역에 있는 기물을 움직이면, 그 기물은 다시 움직이지 못하고 영역 안의 다른 기물 하나를 추가로 움직일 수 있습니다. 추가 행동으로 영역 밖 기물은 움직일 수 없습니다.'},
  b:{fusion:'게임 시작 후 두 퓨전 비숍이 한 칸 이내로 가까워지면 연결됩니다. 연결된 동안 하나를 움직이면 다른 비숍도 같은 방향과 거리만큼 함께 움직입니다. 따라 움직인 비숍은 상대의 다음 차례가 끝날 때까지 공격받지 않습니다.'}
}))for(const option of ABILITY_OPTIONS[kind]||[])if(updates[option[0]])option[2]=updates[option[0]];
const riftRequestedFinalRoomMessage=handleRoomMessage;
handleRoomMessage=function(message){
  const result=riftRequestedFinalRoomMessage(message);
  if(message?.type==='start'){
    S.kingProtection={w:!!message.armies?.w?.democracyActive||!!message.armies?.w?.empressActive,b:!!message.armies?.b?.democracyActive||!!message.armies?.b?.empressActive};
  }
  if((message?.type==='move'||message?.type==='ability')&&message.nextSide&&S.mode==='roomBattle')S.side=message.nextSide;
  return result;
};

/* Latest rules: voluntary Idol follow-ups, paired Fusion Bishops, draw offers. */
function riftFinalFusionPartner(board,piece){
  if(!piece||piece.kind!=='b'||piece.ability!=='fusion')return null;
  const others=board.flat().filter(unit=>unit&&unit.id!==piece.id&&unit.color===piece.color&&unit.kind==='b'&&unit.ability==='fusion');
  const adjacent=others.find(unit=>Math.max(Math.abs(unit.x-piece.x),Math.abs(unit.y-piece.y))===1);
  if(adjacent){piece.fusionActive=true;adjacent.fusionActive=true;return adjacent;}
  return piece.fusionActive?others.find(unit=>unit.fusionActive)||null:null;
}
function riftFinalFusionRayClear(board,fromX,fromY,toX,toY,ignoredIds=new Set()){
  const dx=toX-fromX,dy=toY-fromY;if(!dx||Math.abs(dx)!==Math.abs(dy))return false;
  const sx=Math.sign(dx),sy=Math.sign(dy),distance=Math.abs(dx);
  for(let step=1;step<distance;step++){const blocker=board[fromY+sy*step]?.[fromX+sx*step];if(blocker&&!ignoredIds.has(blocker.id))return false;}
  return true;
}
const riftFinalPseudoBeforeFusion=pseudo;
pseudo=function(board,x,y){
  const piece=board?.[y]?.[x];if(!piece)return[];
  const ordinary=riftRequestedPseudoBefore(board,x,y).filter(move=>!board[move.ty]?.[move.tx]?.fusionProtected);
  if(piece.kind!=='b'||piece.ability!=='fusion')return ordinary;
  const partner=riftFinalFusionPartner(board,piece);if(!partner)return ordinary.filter(move=>move.fx!==move.tx&&Math.abs(move.tx-move.fx)===Math.abs(move.ty-move.fy));
  return ordinary.flatMap(move=>{
    const dx=move.tx-move.fx,dy=move.ty-move.fy;if(!dx||Math.abs(dx)!==Math.abs(dy))return[];
    const partnerTx=partner.x+dx,partnerTy=partner.y+dy;if(!inside(partnerTx,partnerTy))return[];
    const probe=cloneBoard(board),primaryTarget=probe[move.ty][move.tx];probe[move.fy][move.fx]=null;
    if(primaryTarget?.color!==piece.color)probe[move.ty][move.tx]=null;
    if(!riftFinalFusionRayClear(probe,partner.x,partner.y,partnerTx,partnerTy,new Set([piece.id])))return[];
    const followerTarget=probe[partnerTy]?.[partnerTx];if(followerTarget?.color===piece.color||followerTarget?.fusionProtected)return[];
    return[{...move,fusionPartnerId:partner.id,partnerFx:partner.x,partnerFy:partner.y,partnerTx,partnerTy}];
  });
};
const riftFinalApplyBeforeFusion=applyMove;
applyMove=function(board,move){
  if(!move?.fusionPartnerId)return riftFinalApplyBeforeFusion(board,move);
  const plain={...move};for(const key of ['fusionPartnerId','partnerFx','partnerFy','partnerTx','partnerTy'])delete plain[key];
  const first=riftFinalApplyBeforeFusion(board,plain),main=first.flat().find(piece=>piece?.id===board[move.fy][move.fx]?.id);
  if(!main||main.x!==move.tx||main.y!==move.ty)return first;
  const partner=first.flat().find(piece=>piece?.id===move.fusionPartnerId);if(!partner||partner.x!==move.partnerFx||partner.y!==move.partnerFy)return first;
  const second=riftFinalApplyBeforeFusion(first,{fx:partner.x,fy:partner.y,tx:move.partnerTx,ty:move.partnerTy});
  const follower=second.flat().find(piece=>piece?.id===move.fusionPartnerId);
  if(follower){follower.fusionActive=true;follower.fusionProtected=true;follower.fusionProtectionOwner=follower.color;}
  return second;
};
const riftFinalAttackedBeforeFusion=attacked;
attacked=function(board,x,y,byColor){if(board?.[y]?.[x]?.fusionProtected)return false;return riftFinalAttackedBeforeFusion(board,x,y,byColor);};

const riftFinalCompleteTurnBeforeIdol=completePlayerTurn;
completePlayerTurn=function(...args){
  if(S.mode==='battle'&&Array.isArray(S._riftIdolQueue)&&S._riftIdolQueue.length){
    const eligible=S._riftIdolQueue.filter(id=>{const piece=S.board.flat().find(unit=>unit?.id===id);return piece&&legalMoves(S.board,'w',id).length;});
    S._riftIdolQueue=eligible;
    if(eligible.length){const piece=S.board.flat().find(unit=>unit?.id===eligible[0]);S.pendingExtra={id:eligible[0],ids:[...eligible],type:'idol'};S.selected={x:piece.x,y:piece.y};S.legal=legalMoves(S.board,'w',eligible[0]);S.statusText='아이돌 영역 · 주변 아군을 원하는 순서로 한 번씩 움직이세요. 버튼을 누르면 남은 추가 이동을 건너뜁니다.';render();return;}
    S._riftIdolQueue=[];
  }
  return riftFinalCompleteTurnBeforeIdol(...args);
};
const riftFinalClickBeforeIdol=clickSquare;
clickSquare=function(x,y){
  const pending=S.pendingExtra,owner=S.gameMode==='multi'?S.playerColor:'w';
  if(pending?.type==='idol'&&S.side===owner&&['battle','roomBattle'].includes(S.mode)){
    const ids=Array.isArray(pending.ids)?pending.ids:(S._riftIdolQueue||[]),target=S.board?.[y]?.[x],selected=S.selected&&typeof S.selected==='object'?S.board?.[S.selected.y]?.[S.selected.x]:null;
    if(selected&&ids.includes(selected.id)){const move=S.legal.find(candidate=>candidate.tx===x&&candidate.ty===y);if(move){moveSelected(move);return;}}
    if(target&&ids.includes(target.id)){pending.id=target.id;S.selected={x,y};S.legal=legalMoves(S.board,owner,target.id);render();return;}
    return;
  }
  return riftFinalClickBeforeIdol(x,y);
};

function riftRenderLatestActions(){
  const button=$('abilityActionBtn');if(!button)return;
  const roomBattle=S.gameMode==='multi'&&S.mode==='roomBattle',owner=roomBattle?S.playerColor:'w';
  if(S.pendingExtra?.type==='idol'&&S.side===owner){button.style.display='inline-block';button.textContent='아이돌 추가 이동 종료';button.onclick=()=>{if(roomBattle){roomSend({type:'idol-finish'});S.statusText='추가 이동을 마치는 중입니다.';render();}else{S._riftIdolQueue=[];S.pendingExtra=null;S.selected=null;S.legal=[];completePlayerTurn();}};return;}
  const selected=typeof S.selected==='object'&&S.selected?S.board?.[S.selected.y]?.[S.selected.x]:typeof S.selected==='string'?S.board?.flat().find(piece=>piece?.id===S.selected):null;
  if(roomBattle&&S.side===owner&&selected?.kind==='q'&&selected.ability==='abduct'){
    button.style.display='inline-block';button.textContent=S.abilityMode?'능력 취소':'염동력 사용';button.onclick=S.abilityMode?cancelAbility:beginAbility;return;
  }
  if(S.gameMode==='single'&&S.mode==='battle'&&S.side==='w'&&selected?.kind==='q'&&selected.ability==='abduct'){
    button.style.display='inline-block';button.textContent=S.abilityMode?'능력 취소':'염동력 사용';button.onclick=S.abilityMode?cancelAbility:beginAbility;return;
  }
  if(roomBattle&&S.abilityMode?.type?.startsWith('room')){button.style.display='inline-block';button.textContent='능력 취소';button.onclick=cancelAbility;return;}
  if(S.gameMode==='single'&&S.mode==='battle'&&S.abilityMode){button.style.display='inline-block';button.textContent='능력 취소';button.onclick=cancelAbility;return;}
  renderAbilityAction();
}
function riftRenderDrawControls(){
  const offer=$('drawOfferBtn'),accept=$('drawAcceptBtn'),reject=$('drawRejectBtn');if(!offer||!accept||!reject)return;
  if(!S.drawOfferState)S.drawOfferState='none';
  const active=S.gameMode==='multi'&&S.mode==='roomBattle'&&S.roomPeerConnected;
  offer.style.display=active?'inline-block':'none';accept.style.display=active&&S.drawOfferState==='incoming'?'inline-block':'none';reject.style.display=active&&S.drawOfferState==='incoming'?'inline-block':'none';
  offer.disabled=!active||S.drawOfferState==='incoming'||S.drawOfferState==='sent';
  offer.textContent=S.drawOfferState==='sent'?'제안 대기 중':'무승부 제안';
  offer.onclick=()=>{if(!active||S.drawOfferState!=='none')return;roomSend({type:'draw-offer'});S.drawOfferState='sent';offer.disabled=true;offer.textContent='제안 대기 중';};
  accept.onclick=()=>roomSend({type:'draw-response',accept:true});
  reject.onclick=()=>roomSend({type:'draw-response',accept:false});
}
const riftRenderBeforeLatestActions=render;
render=function(...args){const result=riftRenderBeforeLatestActions(...args);riftRenderLatestActions();riftRenderDrawControls();return result;};
const riftRoomMessageBeforeLatestActions=handleRoomMessage;
handleRoomMessage=function(message){
  if(message?.type==='draw-request'){S.drawOfferState='incoming';S.statusText='상대가 무승부를 제안했습니다.';render();return;}
  if(message?.type==='draw-offer-sent'){S.drawOfferState='sent';render();return;}
  if(message?.type==='draw-declined'||message?.type==='draw-response-sent'){S.drawOfferState='none';S.statusText=message.type==='draw-declined'?'상대가 무승부 제안을 거절했습니다.':'무승부 제안을 거절했습니다.';render();return;}
  if(message?.type==='idol-finish'&&S.gameMode==='multi'&&S.mode==='roomBattle'){
    const side=message.side;S.side=message.nextSide|| (side==='w'?'b':'w');if(side==='b')S.stageMoves++;
    S.pendingExtra=null;S._riftIdolQueue=[];S.abilityMode=null;S.selected=null;S.legal=[];
    if(message.clocks)resetRoundClocks(message.clocks);for(const piece of S.board.flat())if(piece?.fusionProtected&&piece.color!==side){piece.fusionProtected=false;delete piece.fusionProtectionOwner;}const won=riftEndTurn(S.board,side);writeBack(S.board);recordPosition();
    if(won){riftDeclareTraitWin(side,'진정한 왕이 15턴을 생존했습니다.');return;}if(checkRoomEnd())return;S.statusText=S.side===S.playerColor?'내 차례입니다.':'상대 차례입니다.';render();return;
  }
  if(message?.type==='end'&&message.outcome==='draw')S.drawOfferState='none';
  const result=riftRoomMessageBeforeLatestActions(message);
  if((message?.type==='move'||message?.type==='ability')&&S.gameMode==='multi'&&S.mode==='roomBattle'&&!S.pendingExtra){for(const piece of S.board.flat())if(piece?.fusionProtected&&piece.color!==message.side){piece.fusionProtected=false;delete piece.fusionProtectionOwner;}writeBack(S.board);}
  return result;
};
const riftFinalApplyRoomBeforeFusionProtection=applyRoomMove;
applyRoomMove=function(move,side,send,serverExtra=null){
  const result=riftFinalApplyRoomBeforeFusionProtection(move,side,send,serverExtra);
  if(S.gameMode==='multi'&&S.mode==='roomBattle'&&!S.pendingExtra&&S.side!==side){for(const piece of S.board.flat())if(piece?.fusionProtected&&piece.color!==side){piece.fusionProtected=false;delete piece.fusionProtectionOwner;}writeBack(S.board);}
  return result;
};
const riftFinalBotBeforeFusionProtection=botTurn;
botTurn=function(...args){
  const wasBotTurn=S.mode==='battle'&&S.side==='b',result=riftFinalBotBeforeFusionProtection(...args);
  if(wasBotTurn&&S.mode==='battle'&&S.side==='w'){for(const piece of S.board.flat())if(piece?.fusionProtected&&piece.color==='w'){piece.fusionProtected=false;delete piece.fusionProtectionOwner;}writeBack(S.board);render();}
  return result;
};
