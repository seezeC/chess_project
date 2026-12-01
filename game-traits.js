/* Extra three-star traits and the free-form trait lab. */
for (const [id, name, description] of [
  ['vanguard','선봉대장','이 폰이 움직일 때마다 후방의 빈칸에 임시 폰을 소환합니다. 임시 폰은 라운드가 끝나면 사라집니다.'],
  ['little-bishop','리틀 비숍','앞 대각선 한 칸으로 이동하며, 빈칸 이동과 잡기를 모두 할 수 있습니다.'],
  ['bulldozer','불도저','이 폰이 수를 마치면 한 칸 전진합니다. 앞에 적이 있으면 자동으로 잡습니다.'],
  ['revolution','혁명','혁명 폰과 필드의 ★2 폰 7개가 있으면 비폰 군대를 정리하고 폰만 배치할 수 있습니다.'],
]) ABILITY_OPTIONS.p.push([id, name, description]);
for (const [id, name, description] of [
  ['windmill','풍차','비숍과 룩의 행마법을 한 번씩 번갈아 사용합니다.'],
  ['sniper','저격수','라운드마다 한 번 턴을 사용해 킹 이외의 적 기물 하나를 원거리 공격합니다.'],
  ['wizard','마법사','비숍의 시야에 있는 기물을 골라 비숍의 시야 내 빈칸으로 보냅니다. 비숍은 움직이지 않고 턴을 넘깁니다.'],
  ['fusion','퓨전','퓨전 비숍 두 개가 필드에 있으면 하나가 사라지고, 생존한 비숍은 룩과 비숍 행마를 모두 얻습니다.'],
]) ABILITY_OPTIONS.b.push([id, name, description]);
for (const [id, name, description] of [
  ['assassin-knight','암살자','기물을 잡으면 원래 위치로 돌아옵니다.'],
  ['mount','업기','아군 기물을 나이트에 태워 함께 움직일 수 있습니다. 탑승 기물은 나이트가 잡히지 않는 한 공격받지 않습니다.'],
  ['mad-knight','광마','누적 3회 포획 뒤 활성화됩니다. 활성화 후 포획하면 한 번 더 움직입니다.'],
  ['ring','링','링 나이트 두 개가 만드는 정사각형 안의 아군(나이트 제외)은 한 번 더 움직입니다.'],
]) ABILITY_OPTIONS.n.push([id, name, description]);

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
      if (inside(tx, ty) && (!target || (target.color !== color && !target.isRoyal))) moves.push({fx:x,fy:y,tx,ty,littleBishop:true});
    }
    return moves;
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
        else { if (target.color!==color&&!target.isRoyal&&target.ability!=='assassin') orthogonal.push({fx:x,fy:y,tx,ty});break; }
      }
      if (piece.ability === 'fusion'&&piece.fusionActive) {
        const diagonals=[];
        for(const [dx,dy] of [[1,1],[1,-1],[-1,1],[-1,-1]])for(let d=1;d<8;d++){
          const tx=x+dx*d,ty=y+dy*d;if(!inside(tx,ty))break;const target=board[ty][tx];
          if(!target)diagonals.push({fx:x,fy:y,tx,ty});
          else{if(target.color!==color&&!target.isRoyal&&target.ability!=='assassin')diagonals.push({fx:x,fy:y,tx,ty});break;}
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
  const realCapture=!!target&&(target.hp||1)<=1&&!target.isRoyal;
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
    if(inside(moved.x,toY)&&(!ahead||ahead.color!==moved.color&&!ahead.isRoyal)){
      if(ahead&&ahead.hp>1)ahead.hp--;
      else{next[moved.y][moved.x]=null;moved.y=toY;if(ahead)next[toY][moved.x]=null;next[toY][moved.x]=moved;next.ep=null;}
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
  const oldExtra=(mover.kind==='b'&&mover.ability==='billiard'&&atEdge(to.x,to.y))||
    (mover.kind==='n'&&mover.ability==='backstep'&&realCapture&&(mover.color==='w'?to.y<from.y:to.y>from.y));
  const moved=board.flat().find(item=>item?.id===mover.id);
  return !!oldExtra||!!(moved&&moved.kind==='n'&&moved.ability==='mad-knight'&&moved.madKnightActive&&realCapture)||traitRingContains(moved,board);
}

const traitApplyLiveBefore = applyLiveMove;
applyLiveMove = function(move) {
  const before=S.board,mover=before?.[move.fy]?.[move.fx],target=move.ep?before?.[move.fy]?.[move.tx]:before?.[move.ty]?.[move.tx];
  const realCapture=!!target&&(target.hp||1)<=1&&!target.isRoyal;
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
  for(const color of ['w','b']){
    const roster=color==='w'?S.white:S.black;
    const pair=roster.filter(piece=>piece.alive&&piece.inField&&piece.kind==='b'&&piece.ability==='fusion');
    if(pair.length<2)continue;
    const survivor=pair[0],consumed=pair[1];
    survivor.fusionActive=true;consumed.alive=false;consumed.inField=false;consumed.hp=0;
    roster.splice(roster.indexOf(consumed),1);
    if(S.board){for(let y=0;y<8;y++)for(let x=0;x<8;x++){if(S.board[y][x]?.id===survivor.id)S.board[y][x].fusionActive=true;if(S.board[y][x]?.id===consumed.id)S.board[y][x]=null;}}
  }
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
  const field=(S.mode==='sandbox'?S.board.flat():roster).filter(piece=>piece?.alive!==false&&piece.inField&&piece.color===color);
  const revolutionary=field.find(piece=>piece.kind==='p'&&piece.ability==='revolution');
  if(!revolutionary||field.filter(piece=>piece.kind==='p'&&piece.star===2).length<7)return false;
  let proceeds=0;
  for(const piece of [...roster])if(piece.alive&&!['p','k'].includes(piece.kind)){
    if(S.mode!=='sandbox')proceeds+=saleValue(piece);roster.splice(roster.indexOf(piece),1);
    if(S.board)for(let y=0;y<8;y++)for(let x=0;x<8;x++)if(S.board[y][x]?.id===piece.id)S.board[y][x]=null;
  }
  S.gold+=proceeds;
  for(const piece of roster.filter(piece=>piece.kind==='p'))if(piece.alive){piece.inField=false;piece.home={x:0,y:color==='w'?1:6};}
  if(S.mode!=='sandbox'){
    for(const piece of [...roster])if(!piece.alive||!['p','k'].includes(piece.kind))roster.splice(roster.indexOf(piece),1);
    S.pendingAbilityUnits=S.pendingAbilityUnits.filter(id=>S.white.some(piece=>piece.id===id));
  }
  for(let i=0;i<7;i++){const piece=unit(`rev3_${color}_${S.round}_${i}_${Math.random().toString(36).slice(2,6)}`,color,'p',i,color==='w'?1:6,{star:3,hp:2,maxHp:2,inField:false,ability:null,revolutionSpawned:true});roster.push(piece);if(S.mode!=='sandbox')S.pendingAbilityUnits.push(piece.id);}
  for(let i=0;i<3;i++)roster.push(unit(`rev2_${color}_${S.round}_${i}_${Math.random().toString(36).slice(2,6)}`,color,'p',i,color==='w'?1:6,{star:2,hp:2,maxHp:2,inField:false,revolutionSpawned:true}));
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
  if(S.mode==='sandbox'){S.side=color==='w'?'b':'w';render();return;}
  if(S.mode==='roomBattle'){S.side=color==='w'?'b':'w';if(color==='b')S.stageMoves++;if(checkRoomEnd())return;render();return;}
  completePlayerTurn();
}
function traitApplyLocalAction(action,source,target,place) {
  if(action==='sniper'){
    const next=cloneBoard(S.board),shooter=next[source.y][source.x],victim=next[target.y][target.x];shooter.sniperUsedRound=S.round;
    if(victim.hp>1)victim.hp--;else next[target.y][target.x]=null;
    if(inCheck(next,source.color)){riftPlayRejectedActionBeep();return;}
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
    if(!source||!target||target.color===source.color||target.kind==='k'||!S.legal.some(move=>move.tx===x&&move.ty===y))return;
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
      if(target)return;
      const {kind,color,ability,star,unitId}=S.traitPlacement;
      let piece=unitId?(color==='w'?S.white:S.black).find(candidate=>candidate.id===unitId):null;
      if(piece){piece.inField=true;piece.alive=true;piece.hp=piece.maxHp;piece.x=x;piece.y=y;piece.home={x,y};if(piece.star===3&&!piece.ability)piece.ability=ability||$('traitAbilitySelect')?.value||null;}
      else{piece=unit(`lab_${color}_${kind}_${Math.random().toString(36).slice(2,9)}`,color,kind,x,y,{star,hp:star===1?1:star,maxHp:star===1?1:star,ability:star===3?ability:null,isRoyal:kind==='k',inField:true});(color==='w'?S.white:S.black).push(piece);}
      S.board[y][x]=copyPiece(piece);S.traitPlacement=null;S.selected=null;
      if(kind==='p'&&star===3&&ability==='revolution')traitTryRevolution(color);
      else if(kind==='p'&&star===2)traitTryRevolution(color);
      render();return;
    }
    if(S.selected){
      const moves=S.legal.filter(move=>move.tx===x&&move.ty===y);
      if(moves.length){const move=moves[0],piece=S.board[move.fy][move.fx],target=move.ep?S.board[move.fy][move.tx]:S.board[move.ty][move.tx],realCapture=!!target&&(target.hp||1)<=1&&!target.isRoyal,wasBonus=S.traitSandboxExtraPieceId===piece.id;S.board=applyMove(S.board,move);writeBack(S.board);const extra=!wasBonus&&traitRoomExtra(piece,S.board,target,realCapture,{x:move.fx,y:move.fy},{x:move.tx,y:move.ty});S.traitSandboxExtraPieceId=null;if(extra){const moved=S.board.flat().find(unit=>unit?.id===piece.id);S.side=piece.color;S.traitSandboxExtraPieceId=piece.id;S.selected=moved;S.legal=legalMoves(S.board,piece.color,piece.id);S.statusText='특성 발동 · 한 번 더 움직이세요.';}else{S.side=piece.color==='w'?'b':'w';S.selected=null;S.legal=[];}render();return;}
      if(target?.color===S.selected.color){S.selected=target;S.legal=legalMoves(S.board,target.color).filter(move=>move.fx===x&&move.fy===y);render();return;}
      S.selected=null;S.legal=[];render();return;
    }
    if(target){S.selected=target;S.legal=legalMoves(S.board,target.color).filter(move=>move.fx===x&&move.fy===y);render();}return;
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
  const mover=S.board[m.fy][m.fx],target=m.ep?S.board[m.fy][m.tx]:S.board[m.ty][m.tx],realCapture=!!target&&(target.hp||1)<=1&&!target.isRoyal;
  const analysis=classifyRoomMove(m,side),result=applyLiveMove(m),extra=serverExtra===null?!!S._riftTraitExtraMove:!!serverExtra;
  S._riftTraitExtraMove=false;
  addLog(result.label,side,analysis.quality,analysis.kind==='bad',staticEval(S.board),analysis.regret);
  if(send&&side===S.playerColor){const [,pay,kind]=qualityFor(analysis.regret);riftRoomRoundEarned+=pay;riftRoomGoodStreak=kind==='good'?riftRoomGoodStreak+1:0;}
  S.side=extra?side:(side==='w'?'b':'w');if(side==='b'&&!extra)S.stageMoves++;
  S.pendingExtra=extra?{id:result.pieceId,type:'trait'}:null;
  S.selected=extra?{x:result.to.x,y:result.to.y}:null;S.legal=extra?legalMoves(S.board,side,result.pieceId):[];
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
    const target=S.board[targetY]?.[targetX];if(!target)return;source.sniperUsedRound=S.round;if(target.hp>1)target.hp--;else S.board[targetY][targetX]=null;writeBack(S.board);
  }else if(action==='wizard'){
    const target=S.board[targetY]?.[targetX];if(!target||S.board[toY]?.[toX])return;S.board[targetY][targetX]=null;target.x=toX;target.y=toY;S.board[toY][toX]=target;writeBack(S.board);
  }else if(action==='mount'){
    const rider=S.board[targetY]?.[targetX];if(!rider)return;S.board[targetY][targetX]=null;source.rider=copyPiece(rider);source.rider.x=x;source.rider.y=y;writeBack(S.board);
  }
  S.side=side==='w'?'b':'w';if(side==='b')S.stageMoves++;S.pendingExtra=null;S.abilityMode=null;S.selected=null;S.legal=[];if(message.clocks)resetRoundClocks(message.clocks);recordPosition();S.statusText='상대가 특수 능력을 사용했습니다.';if(checkRoomEnd())return;render();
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

function traitPieceArt(piece){
  const ability=piece?.ability;
  const art={
    charge:'<path d="M34 27q1-15 16-15t16 15l-5 5H39Z" fill="#c7c5bd" stroke="#34352d" stroke-width="3"/><path d="M36 27h28v5H36z" fill="#d9bd6d" stroke="#34352d" stroke-width="2.5"/><path d="M42 40 56 39 62 63 50 70 38 63Z" fill="#b9c5bd" stroke="#34352d" stroke-width="3"/><path d="M25 46 40 40 53 47 51 65 39 75 27 65Z" fill="#d4c28a" stroke="#34352d" stroke-width="3"/><path d="M39 45v24M29 56h20" stroke="#6b6045" stroke-width="3" stroke-linecap="round"/>',
    claw:'<g fill="#d96e35" stroke="#512d20" stroke-width="2.8" stroke-linejoin="round"><ellipse cx="50" cy="58" rx="12" ry="8"/><path d="M39 57 29 51 24 42 29 39 36 46 43 48M61 57 71 51 76 42 71 39 64 46 57 48"/><path d="m24 42-6-2 2-6 7 3m49 5 6-2-2-6-7 3M43 65l-5 6m19-6 5 6"/></g>',
    vanguard:'<path d="M27 67 30 10" stroke="#5e4631" stroke-width="3.5" stroke-linecap="round"/><path d="M31 12 67 19 51 31 31 27Z" fill="#d7b856" stroke="#493c28" stroke-width="2.5"/><path d="m40 18 8 1" stroke="#f5e5aa" stroke-width="2"/>',
    'little-bishop':'<path d="m28 29 22-27 22 27-7 4H35Z" fill="#65558d" stroke="#30283e" stroke-width="3" stroke-linejoin="round"/><path d="M24 31h52v6H24z" fill="#d4bd79" stroke="#30283e" stroke-width="2.5"/><circle cx="50" cy="17" r="3" fill="#f3e6b1"/>',
    bulldozer:'<g stroke="#343630" stroke-width="3" stroke-linejoin="round"><path d="M13 66h60l13 8-12 10H21Z" fill="#c3933c"/><path d="M13 66h-5v16h12" fill="#d9ba72"/><circle cx="31" cy="81" r="5" fill="#484b46"/><circle cx="61" cy="81" r="5" fill="#484b46"/></g>',
    revolution:'<path d="M27 68 29 9" stroke="#56362e" stroke-width="3.5" stroke-linecap="round"/><path d="M30 11 71 17 51 30 30 26Z" fill="#bd303d" stroke="#551d26" stroke-width="2.7"/><path d="m38 17 7 1" stroke="#f7ddd0" stroke-width="2"/>',
    billiard:'<circle cx="50" cy="21" r="13" fill="#17191a" stroke="#eee8d7" stroke-width="2.5"/><circle cx="50" cy="21" r="6" fill="#f4f0e4"/><text x="50" y="24" text-anchor="middle" font-family="Arial,sans-serif" font-size="8" font-weight="700" fill="#151719">8</text>',
    windmill:'<g fill="#b99c5a" stroke="#473e2d" stroke-width="2.2" stroke-linejoin="round"><path d="M47 25 38 4 49 9 52 24ZM53 25 75 16 69 27 54 30ZM51 29 60 51 49 45 47 30ZM47 28 25 37 31 26 46 23Z"/><circle cx="50" cy="27" r="4" fill="#ead79f"/></g>',
    sniper:'<g fill="#4a4d49" stroke="#1d211f" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"><path d="m26 66 9-11 33-28 5 5-30 33-12 9Z"/><path d="m67 28 10-9 4 4-9 10M31 62l-8-4-6 7 12 8M44 51l6 5-4 6-7-5"/><path d="m52 42 4-4" stroke="#c8c5b9" stroke-width="2"/></g>',
    wizard:'<path d="M27 32 51 1 74 30 69 36H32Z" fill="#536890" stroke="#263147" stroke-width="3" stroke-linejoin="round"/><path d="M24 33h53v7H24z" fill="#d3b95f" stroke="#30302a" stroke-width="2.5"/><path d="m48 15 3 5 5 1-4 4 1 5-5-3-5 3 1-5-4-4 5-1Z" fill="#f0dc9a"/>',
    fusion:'<g stroke="#302e29" stroke-width="2.4" stroke-linejoin="round"><path d="m25 32 12-23 12 22-5 4H29Z" fill="#ddd6bc"/><path d="m51 32 12-23 12 22-5 4H55Z" fill="#ddd6bc"/><path d="M28 35h20M54 35h20" stroke="#a58e59" stroke-width="3"/><path d="M49 23h4" stroke="#342f27" stroke-width="4"/></g>',
    unicorn:'<path d="M58 39 76 8 70 42Z" fill="#e4cb76" stroke="#53462d" stroke-width="2.5" stroke-linejoin="round"/><path d="m65 30 5-8" stroke="#fff0bd" stroke-width="1.8"/>',
    'assassin-knight':'<path d="M29 20Q45 4 71 18L77 37 62 34 54 28 47 39 32 36Z" fill="#41403c" fill-opacity=".94" stroke="#1e211f" stroke-width="3" stroke-linejoin="round"/><path d="m41 29 8-2m9 1 7 2" stroke="#e0c57e" stroke-width="2.5" stroke-linecap="round"/><path d="M38 17q14-9 28 0" fill="none" stroke="#8a877e" stroke-width="2"/>',
    ring:'<g stroke="#34332f" stroke-width="3" stroke-linejoin="round"><path d="M29 21h42l-5 9H34Z" fill="#d5c89f"/><path d="M36 30h28l-4 42H40Z" fill="#c9c2b0"/><path d="M32 72h36l7 9H25Z" fill="#d8cda9"/><path d="M45 33v36m10-36v36" stroke="#817a6d" stroke-width="2"/><path d="M31 18 36 9h28l5 9Z" fill="#e2d8bc"/></g>'
  };
  if(ability==='ring'){
    const svg=`<svg class="trait-piece-art trait-piece-art-pillar" viewBox="0 0 100 100" aria-hidden="true">${art.ring}</svg>`;
    return svg;
  }
  const detail=art[ability];
  if(!detail)return '';
  return `<svg class="trait-piece-art" viewBox="0 0 100 100" aria-hidden="true">${detail}</svg>`;
}
const traitRenderBoardBeforeArtwork=renderBoard;
renderBoard=function(...args){
  const result=traitRenderBoardBeforeArtwork(...args);
  for(const cell of $('board').children){
    const {x,y}=squareIndex(cell.getAttribute('aria-label')),piece=S.board?.[y]?.[x],glyph=cell.querySelector('.piece');
    if(!piece||!glyph)continue;
    glyph.querySelector('.trait-piece-art')?.remove();
    glyph.classList.toggle('trait-ring-piece',piece.kind==='n'&&piece.ability==='ring');
    glyph.classList.toggle('trait-backstep-piece',piece.kind==='n'&&piece.ability==='backstep');
    glyph.classList.toggle('mad-knight-active',piece.kind==='n'&&piece.ability==='mad-knight'&&piece.madKnightActive);
    const img=glyph.querySelector('img');if(img)img.style.transform=piece.kind==='n'&&piece.ability==='backstep'?'rotate(180deg)':'';
    const art=traitPieceArt(piece);if(art)glyph.insertAdjacentHTML('beforeend',art);
    if(piece.rider)glyph.classList.add('has-rider');else glyph.classList.remove('has-rider');
  }
  if(S.mode==='sandbox'&&S.selected&&typeof S.selected==='object')$('board').querySelector(`[aria-label="${coord(S.selected.x,S.selected.y)}"]`)?.classList.add('selected');
  if(['sandbox','battle','roomBattle'].includes(S.mode))for(const move of S.legal||[]){const cell=$('board').querySelector(`[aria-label="${coord(move.tx,move.ty)}"]`);if(cell){cell.classList.add('legal');if(S.board[move.ty][move.tx])cell.classList.add('capture');}}
  if(['sandbox','battle','roomBattle'].includes(S.mode)){
    const rings=S.board.flat().filter(piece=>piece?.ability==='ring');
    if(rings.length>=2){for(let i=0;i<rings.length;i++)for(let j=i+1;j<rings.length;j++){const a=rings[i],b=rings[j];if(a.color!==b.color||Math.abs(a.x-b.x)!==Math.abs(a.y-b.y)||a.x===b.x)continue;for(let yy=Math.min(a.y,b.y);yy<=Math.max(a.y,b.y);yy++)for(let xx=Math.min(a.x,b.x);xx<=Math.max(a.x,b.x);xx++)$('board').querySelector(`[aria-label="${coord(xx,yy)}"]`)?.classList.add('ring-zone');}}
  }
  return result;
};

function traitBuildSandbox(){
  if(roomSocket){roomSocket.close();roomSocket=null;}
  S=initialState();S.gameMode='sandbox';S.mode='sandbox';S.round=1;S.playerColor='w';S.board=Array.from({length:8},()=>Array(8).fill(null));S.white=[];S.black=[];S.side='w';S.traitPlacement=null;S.traitTool='place';S.revolutionActive=false;S.revolutionColor=null;
  const wk=unit('lab_w_king','w','k',4,0,{isRoyal:true,star:1,hp:1,maxHp:1});const bk=unit('lab_b_king','b','k',4,7,{isRoyal:true,star:1,hp:1,maxHp:1});S.white.push(wk);S.black.push(bk);S.board[0][4]=copyPiece(wk);S.board[7][4]=copyPiece(bk);
  S.statusText='';S.selected=null;S.legal=[];document.body.classList.remove('start-screen');document.body.classList.add('trait-lab');$('modalHost').innerHTML=`<section id="traitLabPanel" class="trait-lab-panel" role="region" aria-label="특성 자유 테스트"><div class="trait-lab-head"><strong>특성 자유 테스트</strong><button type="button" class="btn small ghost" id="traitLabExit">메뉴로</button></div><div class="trait-lab-controls"><label>기물<select id="traitKindSelect"><option value="p">폰</option><option value="n">나이트</option><option value="b">비숍</option><option value="r">룩</option><option value="q">퀸</option><option value="k">킹</option></select></label><label>특성<select id="traitAbilitySelect"></select></label><label>진영<select id="traitColorSelect"><option value="w">백</option><option value="b">흑</option></select></label><label>성급<select id="traitStarSelect"><option value="1">★1</option><option value="2">★2</option><option value="3" selected>★3</option></select></label><button class="btn primary" id="traitPlaceMode">보드에 놓기</button><button class="btn" id="traitEraseMode">지우개</button><button class="btn" id="traitTurnButton">차례 넘기기</button></div><div id="traitLabBench" class="trait-lab-bench" aria-label="자유 테스트 기물"></div></section>`;
  $('board')?.closest('.board-panel')?.after($('traitLabPanel'));
  $('traitLabExit').onclick=()=>{$('traitLabPanel')?.remove();document.body.classList.remove('trait-lab');S=initialState();S.board=makeBoard();freshOffers();recordPosition();showStartMenu();render();};
  $('traitPlaceMode').onclick=()=>{S.traitTool='place';S.traitPlacement={kind:$('traitKindSelect').value,color:$('traitColorSelect').value,ability:$('traitAbilitySelect').value||null,star:Number($('traitStarSelect').value)};};
  $('traitEraseMode').onclick=()=>{S.traitTool='erase';S.traitPlacement=null;};
  $('traitTurnButton').onclick=()=>{S.side=S.side==='w'?'b':'w';S.traitSandboxExtraPieceId=null;S.selected=null;S.legal=[];render();};
  $('traitKindSelect').onchange=()=>traitRefreshSandboxAbilities();traitRefreshSandboxAbilities();render();
}
function traitRefreshSandboxAbilities(){
  const kind=$('traitKindSelect')?.value,select=$('traitAbilitySelect');if(!select)return;
  select.innerHTML=(ABILITY_OPTIONS[kind]||[]).map(([id,name])=>`<option value="${id}">${name}</option>`).join('');
  if(!select.options.length){const option=document.createElement('option');option.value='';option.textContent='특성 없음';select.append(option);}
}
function traitRenderSandboxBench(){
  const host=$('traitLabBench');if(!host||S.mode!=='sandbox')return;
  const pieces=[...S.white,...S.black].filter(piece=>piece.alive&&!piece.inField);
  host.replaceChildren();
  if(!pieces.length)return;
  for(const piece of pieces){const button=document.createElement('button');button.type='button';button.className='trait-bench-chip';button.textContent=`${icon(piece.kind,piece.color)} ${NAME[piece.kind]} ★${piece.star}`;button.onclick=()=>{S.traitTool='place';S.traitPlacement={unitId:piece.id,kind:piece.kind,color:piece.color,ability:$('traitAbilitySelect')?.value||piece.ability,star:piece.star};};host.append(button);}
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
    $('turnTag').textContent=S.side==='w'?'WHITE TO MOVE':'BLACK TO MOVE';$('statusLine').textContent=S.abilityMode?'특성의 목표를 선택하세요.':actor?`${NAME[actor.kind]} 선택 · ${actor.ability?ABILITY_OPTIONS[actor.kind]?.find(option=>option[0]===actor.ability)?.[1]||'':''}`:'';
    $('phasePill').textContent='자유 테스트';$('stageLabel').textContent='TRAIT SANDBOX';$('startBtn').style.display='none';$('roundProgress').hidden=true;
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

