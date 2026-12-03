'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const net = require('node:net');

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 4174);
const MAX_FRAME_BYTES = 64 * 1024;
const MAX_CONNECTIONS = 250;
const MAX_CONNECTIONS_PER_IP = 12;
const MAX_ROOMS = 200;
const ROOM_IDLE_MS = 60 * 60 * 1000;
const rooms = new Map();
const peers = new Set();
const actionBuckets = new Map();
const globalBuckets = new Map();
const ipConnections = new Map();
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const staticFiles = new Map([['/', 'index.html'], ['/index.html', 'index.html'], ['/game.js', 'game.js'], ['/game-overrides.js', 'game-overrides.js'], ['/game-traits.js', 'game-traits.js'], ['/game-trait-fixes.js', 'game-trait-fixes.js'], ['/game-review-limits.js', 'game-review-limits.js'], ['/game-economy-fixes.js', 'game-economy-fixes.js']]);
const securityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://upload.wikimedia.org; media-src 'self' https://images.chesscomfiles.com; connect-src 'self' ws: wss:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
};

function sendHttp(res, status, body, headers = {}) {
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    ...securityHeaders,
    'Cache-Control': 'no-store',
    ...headers
  });
  res.end(body);
}

const server = http.createServer((req, res) => {
  if (!['GET', 'HEAD'].includes(req.method)) return sendHttp(res, 405, 'Method not allowed', { Allow: 'GET, HEAD' });
  let pathname;
  try { pathname = new URL(req.url || '/', 'http://localhost').pathname; }
  catch { return sendHttp(res, 400, 'Bad request'); }
  const fileName = staticFiles.get(pathname);
  const pieceAsset = /^\/pieces\/[a-z0-9_-]+\.(?:svg|webp)$/i.test(pathname);
  if (!fileName && !pieceAsset) return sendHttp(res, 404, 'Not found');
  const file = path.join(ROOT, fileName || pathname.slice(1));
  fs.readFile(file, (error, data) => {
    if (error) return sendHttp(res, 404, 'Not found');
    const assetHeaders = pieceAsset ? { 'Content-Security-Policy': "default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox" } : {};
    res.writeHead(200, {
      'Content-Type': mime[path.extname(file)] || 'application/octet-stream',
      ...securityHeaders,
      ...assetHeaders,
      'Cache-Control': 'no-store'
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  });
});

function wsFrame(payload, opcode = 1) {
  const body = Buffer.isBuffer(payload) ? payload : Buffer.from(payload);
  let header;
  if (body.length < 126) header = Buffer.from([0x80 | opcode, body.length]);
  else if (body.length < 65536) {
    header = Buffer.alloc(4); header[0] = 0x80 | opcode; header[1] = 126; header.writeUInt16BE(body.length, 2);
  } else {
    header = Buffer.alloc(10); header[0] = 0x80 | opcode; header[1] = 127; header.writeBigUInt64BE(BigInt(body.length), 2);
  }
  return Buffer.concat([header, body]);
}

function send(peer, data) {
  if (!peer.closed && !peer.socket.destroyed) {
    const payload = JSON.stringify(data);
    if (Buffer.byteLength(payload) <= MAX_FRAME_BYTES) peer.socket.write(wsFrame(payload));
  }
}

function sendRoom(room, data, except = null) {
  for (const peer of room.players.values()) if (peer !== except) send(peer, data);
}

function allowWindow(map, key, limit, windowMs) {
  const now = Date.now();
  let bucket = map.get(key);
  if (!bucket || now - bucket.start >= windowMs) { bucket = { start: now, count: 0 }; map.set(key, bucket); }
  bucket.count++;
  return bucket.count <= limit;
}

function requestIp(req) {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',').map(value => value.trim()).filter(Boolean);
  for (let i = forwarded.length - 1; i >= 0; i--) if (net.isIP(forwarded[i])) return forwarded[i];
  return req.socket.remoteAddress || 'unknown';
}

function roomCode() {
  let code;
  do { code = String(crypto.randomInt(100000, 1000000)); } while (rooms.has(code));
  return code;
}

function initialBoard() {
  const board = Array.from({ length: 8 }, () => Array(8).fill(null));
  const back = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  for (let x = 0; x < 8; x++) {
    board[0][x] = { kind: back[x], color: 'w', hasMoved: false, isRoyal: back[x] === 'k' };
    board[1][x] = { kind: 'p', color: 'w', hasMoved: false, isRoyal: false };
    board[6][x] = { kind: 'p', color: 'b', hasMoved: false, isRoyal: false };
    board[7][x] = { kind: back[x], color: 'b', hasMoved: false, isRoyal: back[x] === 'k' };
  }
  return board;
}

function cloneBoard(board) { return board.map(row => row.map(piece => piece ? { ...piece, rider: piece.rider ? { ...piece.rider, home: piece.rider.home ? { ...piece.rider.home } : undefined, origin: piece.rider.origin ? { ...piece.rider.origin } : undefined } : undefined } : null)); }
function roomBoardPieces(board) { return (board || []).flat().filter(Boolean).flatMap(piece => piece.rider ? [piece, piece.rider] : [piece]); }
function inside(x, y) { return x >= 0 && x < 8 && y >= 0 && y < 8; }
function opposite(color) { return color === 'w' ? 'b' : 'w'; }

function findKing(board, color) {
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const piece = board[y][x];
    if (piece?.color === color && piece.kind === 'k' && piece.isRoyal) return { x, y };
  }
  return null;
}

function squareAttacked(board, x, y, byColor) {
  if (board[y]?.[x]?.fusionProtected) return false;
  const pawnSourceY = y - (byColor === 'w' ? 1 : -1);
  for (const pawnSourceX of [x - 1, x + 1]) {
    const piece = board[pawnSourceY]?.[pawnSourceX];
    if (piece?.color === byColor && piece.kind === 'p') return true;
  }
  const knightSteps = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  for (const [dx, dy] of knightSteps) {
    const piece = board[y - dy]?.[x - dx];
    if (piece?.color === byColor && piece.kind === 'n') return true;
  }
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    if (!dx && !dy) continue;
    const piece = board[y + dy]?.[x + dx];
    if (piece?.color === byColor && piece.kind === 'k') return true;
  }
  const rays = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  for (const [dx, dy] of rays) {
    for (let distance = 1; distance < 8; distance++) {
      const xx = x + dx * distance, yy = y + dy * distance;
      if (!inside(xx, yy)) break;
      const piece = board[yy][xx];
      if (!piece) continue;
      if (piece.color === byColor) {
        const orthogonal = dx === 0 || dy === 0;
        if (piece.kind === 'q' || (orthogonal && piece.kind === 'r') || (!orthogonal && piece.kind === 'b')) return true;
      }
      break;
    }
  }
  return false;
}

squareAttacked=function(board,x,y,byColor){
  const targetColor=opposite(byColor),blocked=board.flat().some(rook=>rook?.kind==='r'&&rook.ability==='paladin'&&rook.color===byColor&&Math.abs(rook.x-x)+Math.abs(rook.y-y)===1);
  const paladinCanStrike=board.flat().some(rook=>rook?.color===byColor&&rook.kind==='r'&&rook.ability==='paladin'&&Math.abs(rook.x-x)+Math.abs(rook.y-y)===1);
  if(blocked&&!paladinCanStrike&&!board.flat().some(piece=>piece?.color===byColor&&piece.kind==='n'&&[[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]].some(([dx,dy])=>piece.x+dx===x&&piece.y+dy===y)))return false;
  const test=cloneBoard(board);for(const row of test)for(const piece of row)if(piece?.kind==='k'){piece.ability=null;piece.hasMoved=true;}
  test[y][x]={id:'__room_attack_target__',color:targetColor,kind:'decoy',x,y,star:1,hp:1,maxHp:1,isRoyal:false,ability:null};
  return pseudoMoves({board:test,ep:board.ep||null},byColor).some(move=>move.tx===x&&move.ty===y);
};

function inCheck(board, color) {
  const king = findKing(board, color);
  return !!king && squareAttacked(board, king.x, king.y, opposite(color));
}

function pseudoMoves(state, color) {
  const { board } = state, moves = [];
  const add = (piece, fx, fy, tx, ty, extra = {}) => {
    if (!inside(tx, ty)) return;
    const target = board[ty][tx];
    if (target?.color === color) return;
    if (target?.kind === 'q' && target.ability === 'goddess' && target.goddessAwake) return;
    if (target?.fusionProtected) return;
    if (target?.ability === 'assassin' && !piece.isRoyal) return;
    if (piece.ability === 'assassin' && target && !(target.kind === 'k' && target.isRoyal)) return;
    if (piece.kind === 'r' && piece.ability === 'fortify' && target && ((fy === 0 || fy === 7) && tx === fx || (fx === 0 || fx === 7) && ty === fy)) extra = { ...extra, fortify: true };
    moves.push({ fx, fy, tx, ty, ...extra });
  };
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const piece = board[y][x];
    if (!piece || piece.color !== color) continue;
    const growthKing=piece.star>=2?findKing(board,color):null;
    if(growthKing?.p.ability==='growth'&&piece.id!==growthKing.p.id)moves.push({fx:x,fy:y,tx:growthKing.x,ty:growthKing.y,feed:true});
    if (piece.kind === 'p') {
      const direction = color === 'w' ? 1 : -1, one = y + direction, start = color === 'w' ? 1 : 6;
      if (piece.ability === 'little-bishop') {
        for (const dx of [-1, 1]) { const tx=x+dx,ty=y+direction;if(inside(tx,ty)&&(!board[ty][tx]||board[ty][tx].color!==color))add(piece,x,y,tx,ty,{littleBishop:true}); }
        continue;
      }
      if (inside(x, one) && !board[one][x]) {
        add(piece, x, y, x, one);
        const two = y + direction * 2;
        if ((y === start || piece.ability === 'charge') && inside(x, two) && !board[two][x]) add(piece, x, y, x, two, { double: true });
      } else if (piece.ability === 'claw' && board[one]?.[x]?.color === opposite(color) ) {
        add(piece, x, y, x, one, { claw: true });
      }
      for (const dx of [-1, 1]) {
        const tx = x + dx, ty = y + direction;
        if (!inside(tx, ty)) continue;
        const target = board[ty][tx];
        if (target && target.color !== color) add(piece, x, y, tx, ty);
        else if (state.ep && state.ep.x === tx && state.ep.y === y && board[y][tx]?.kind === 'p' && board[y][tx]?.color === opposite(color)) add(piece, x, y, tx, ty, { ep: true });
      }
      continue;
    }
    if (piece.kind === 'n') {
      for (const [dx, dy] of [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]) add(piece, x, y, x + dx, y + dy);
      if (piece.ability === 'unicorn') {
        const king = findKing(board, color);
        if (king && king.kind === 'k' && king.immobilized <= 0) moves.push({ fx: x, fy: y, tx: king.x, ty: king.y, kingSwap: true });
      }
      if (piece.ability === 'mount' && piece.rider) { const ty=y+direction;if(inside(x,ty)&&!board[ty][x])moves.push({fx:x,fy:y,tx:x,ty,dismount:true}); }
      continue;
    }
    if(piece.kind==='q'&&piece.ability==='horse'&&(piece.horseStep||0)%2===1){
      for(const [dx,dy] of [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]])add(piece,x,y,x+dx,y+dy);
      continue;
    }
    if (piece.kind === 'b' || piece.kind === 'r' || piece.kind === 'q') {
      if(piece.kind==='b'&&piece.ability==='billiard'){
        const emitted=new Set();
        for(const [startDx,startDy] of [[1,1],[1,-1],[-1,1],[-1,-1]]){
          let cx=x,cy=y,dx=startDx,dy=startDy;const seenStates=new Set();
          while(true){
            const state=`${cx},${cy},${dx},${dy}`;if(seenStates.has(state))break;seenStates.add(state);
            const tx=cx+dx,ty=cy+dy;
            if(!inside(tx,ty)){if(!inside(tx,cy))dx=-dx;if(!inside(cx,ty))dy=-dy;continue;}
            const target=board[ty][tx],key=`${tx},${ty}`;
            if(target){if(target.color!==color&&!emitted.has(key)){add(piece,x,y,tx,ty);emitted.add(key);}break;}
            if(!emitted.has(key)){add(piece,x,y,tx,ty);emitted.add(key);}
            cx=tx;cy=ty;
          }
        }
        continue;
      }
      const rookDirs=[[1,0],[-1,0],[0,1],[0,-1]],bishopDirs=[[1,1],[1,-1],[-1,1],[-1,-1]],allDirs=rookDirs.concat(bishopDirs);
      const dirs = piece.kind === 'r' ? piece.ability==='cannon' ? [] : rookDirs : piece.kind === 'b' ? piece.ability==='fusion'&&piece.fusionActive ? bishopDirs : piece.ability==='windmill'&&(piece.windmillStep||0)%2===1 ? rookDirs : bishopDirs : allDirs;
      const rangeLimit=piece.kind==='r'&&piece.ability==='mace'?3:piece.kind==='q'&&piece.ability==='goddess'?3:7;
      for (const [dx, dy] of dirs) for (let distance = 1; distance <= rangeLimit; distance++) {
        const tx = x + dx * distance, ty = y + dy * distance;
        if (!inside(tx, ty)) break;
        const target = board[ty][tx];
        if (!target) add(piece, x, y, tx, ty);
        else { if (target.color !== color) add(piece, x, y, tx, ty); break; }
      }
      if(piece.kind==='b'&&piece.ability==='fusion'&&piece.fusionActive)for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)if(dx||dy)add(piece,x,y,x+dx,y+dy);
      if (piece.kind === 'r' && piece.ability === 'cannon') for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        let screen = false;
        for (let distance = 1; distance < 8; distance++) {
          const tx = x + dx * distance, ty = y + dy * distance;
          if (!inside(tx, ty)) break;
          const target = board[ty][tx];
          if (!target) { if (screen) add(piece, x, y, tx, ty, { cannon: true }); continue; }
          if (!screen) { if(target.kind==='r'&&target.ability==='cannon')break;screen = true;continue; }
          if (target.color !== color&&!(target.kind==='r'&&target.ability==='cannon')) add(piece, x, y, tx, ty, { cannon: true });
          break;
        }
      }
      continue;
    }
    if (piece.kind === 'k') {
      if ((piece.immobilized || 0) > 0 || piece.ability==='true-king' || piece.ability==='growth'&&!(piece.growthMoves||[]).length) continue;
      if(piece.ability==='growth')for(const learned of piece.growthMoves||[]){
        if(learned==='n')for(const [dx,dy] of [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]])add(piece,x,y,x+dx,y+dy,{growthMove:true});
        else if(learned==='p'){
          const direction=color==='w'?1:-1,one=y+direction;if(inside(x,one)&&!board[one][x])add(piece,x,y,x,one,{growthMove:true});
          for(const dx of [-1,1]){const target=board[y+direction]?.[x+dx];if(target&&target.color!==color)add(piece,x,y,x+dx,y+direction,{growthMove:true});}
        }else if(['r','b','q'].includes(learned)){
          const directions=learned==='r'?[[1,0],[-1,0],[0,1],[0,-1]]:learned==='b'?[[1,1],[1,-1],[-1,1],[-1,-1]]:[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
          for(const [dx,dy] of directions)for(let distance=1;distance<8;distance++){const tx=x+dx*distance,ty=y+dy*distance;if(!inside(tx,ty))break;const target=board[ty][tx];if(!target)add(piece,x,y,tx,ty,{growthMove:true});else{if(target.color!==color)add(piece,x,y,tx,ty,{growthMove:true});break;}}
        }
      }
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (dx || dy) add(piece, x, y, x + dx, y + dy);
      const homeY = color === 'w' ? 0 : 7;
      if ((!piece.hasMoved||piece.ability==='general') && x === 4 && y === homeY && !inCheck(board, color)) {
        for (const side of (piece.ability==='general'?['k']:['k', 'q'])) {
          const rookX = side === 'k' ? 7 : 0, rook = board[y][rookX];
          const emptyFiles = side === 'k' ? [5, 6] : [1, 2, 3];
          const safeFiles = side === 'k' ? [5, 6] : [3, 2];
          if (rook?.kind !== 'r' || rook.color !== color || rook.hasMoved || !emptyFiles.every(file => !board[y][file])) continue;
          if (!safeFiles.every(file => !squareAttacked(board, file, y, opposite(color)))) continue;
          moves.push({ fx: x, fy: y, tx: side === 'k' ? 6 : 2, ty: y, castle: side });
        }
        if(piece.ability==='general')for(let tx=x+1;tx<8;tx++){
          const partner=board[y][tx];if(!partner||partner.color!==color)continue;
          let clear=true;for(let file=x+1;file<tx;file++)if(board[y][file]){clear=false;break;}
          if(clear)moves.push({fx:x,fy:y,tx,ty:y,generalCastle:true});
        }
      }
    }
  }
  return moves.filter(move=>!(board[move.fy]?.[move.fx]?.kind==='q'&&board[move.fy][move.fx]?.ability==='idol'&&board[move.ty]?.[move.tx]&&board[move.ty][move.tx].color!==color));
}

function roomStrike(board,x,y,color){const target=board[y]?.[x];if(!target||target.color===color||target.fusionProtected||target.isRoyal||target.kind==='r'&&target.ability==='paladin'||target.kind==='q'&&target.ability==='goddess'&&target.goddessAwake)return;board[y][x]=null;}
function roomMagnetStrike(board,color){
  const rooks=board.flat().filter(piece=>piece?.kind==='r'&&piece.ability==='magnet'&&piece.color===color),pairs=[],active=new Map(rooks.map(piece=>[piece.id,new Set()]));
  for(let i=0;i<rooks.length;i++)for(let j=i+1;j<rooks.length;j++){const a=rooks[i],b=rooks[j];if(a.x!==b.x&&a.y!==b.y)continue;pairs.push([a,b]);active.get(a.id).add(b.id);active.get(b.id).add(a.id);}
  for(const rook of rooks)rook.magnetLinks=(Array.isArray(rook.magnetLinks)?rook.magnetLinks:[]).filter(id=>active.get(rook.id)?.has(id));
  for(const [a,b] of pairs){const linked=a.magnetLinks.includes(b.id)&&b.magnetLinks.includes(a.id);if(!linked){const dx=Math.sign(b.x-a.x),dy=Math.sign(b.y-a.y);let x=a.x+dx,y=a.y+dy;while(x!==b.x||y!==b.y){roomStrike(board,x,y,color);x+=dx;y+=dy;}}
    if(!a.magnetLinks.includes(b.id))a.magnetLinks=[...a.magnetLinks,b.id];if(!b.magnetLinks.includes(a.id))b.magnetLinks=[...b.magnetLinks,a.id];
  }
}
function roomUpdateMovedPiece(board,piece,move){
  if(piece.kind==='b'&&piece.ability==='windmill')piece.windmillLastAxis=move.fx===move.tx||move.fy===move.ty?'orthogonal':'diagonal';
  if(piece.kind==='q'&&piece.ability==='horse')piece.horseStep=((piece.horseStep||0)+1)%2;
  if(piece.kind==='r'&&piece.ability==='mace'){
    piece.maceMoves=(piece.maceMoves||0)+1;
    if(piece.maceMoves%2===0){const dx=Math.sign(move.tx-move.fx),dy=Math.sign(move.ty-move.fy);roomStrike(board,move.tx+dx,move.ty+dy,piece.color);roomStrike(board,move.tx-dx,move.ty-dy,piece.color);}
  }
  roomMagnetStrike(board,piece.color);
}
function roomDamageHighHpTarget(board, attacker, target, fromX, fromY) {
  target.hp = Math.max(1, (target.hp || 1) - 1);
  if ((attacker.hp || 1) > 1) attacker.hp--;
  else board[fromY][fromX] = null;
  attacker.hasMoved = true;
}
function applyChessMove(state, move) {
  const board = cloneBoard(state.board), piece = board[move.fy][move.fx], target = board[move.ty][move.tx];
  if(move.feed){if(!piece||target?.kind!=='k'||target.ability!=='growth'||piece.color!==target.color||piece.star<2)return{board,ep:null,capture:false,pawnMove:false};board[move.fy][move.fx]=null;target.growthMoves=[...new Set([...(target.growthMoves||[]),piece.kind])];target.growthSize=(target.growthSize||0)+1;target.hasMoved=true;return{board,ep:null,capture:true,pawnMove:false};}
  if(move.generalCastle){if(piece?.kind!=='k'||piece.ability!=='general'||target?.color!==piece.color)return{board,ep:null,capture:false,pawnMove:false};board[move.fy][move.fx]=target;board[move.ty][move.tx]=piece;target.x=move.fx;target.y=move.fy;piece.x=move.tx;piece.y=move.ty;target.hasMoved=piece.hasMoved=true;return{board,ep:null,capture:false,pawnMove:false};}
  if (move.dismount) {
    if(!piece?.rider||board[move.ty][move.tx])return{board,ep:null,capture:false,pawnMove:false};
    const rider={...piece.rider,x:move.tx,y:move.ty,hasMoved:true};piece.rider=null;piece.hasMoved=true;board[move.ty][move.tx]=rider;
    return{board,ep:null,capture:false,pawnMove:false};
  }
  const capture = !!target || !!move.ep, pawnMove = piece.kind === 'p';
  if (move.kingSwap) {
    if (!target?.isRoyal || target.color !== piece.color) return { board, ep: null, capture: false, pawnMove: false };
    board[move.fy][move.fx] = target;board[move.ty][move.tx] = piece;
    target.x = move.fx;target.y = move.fy;target.hasMoved = true;piece.x = move.tx;piece.y = move.ty;piece.hasMoved = true;
    return { board, ep: null, capture: false, pawnMove: false };
  }
  if (move.fortify) {
    if (target && (target.hp || 1) > 1) {
      roomDamageHighHpTarget(board, piece, target, move.fx, move.fy);
      return { board, ep: null, capture: true, pawnMove: false };
    }
    board[move.ty][move.tx] = null;
    piece.hasMoved = true;
    return { board, ep: null, capture: true, pawnMove: false };
  }
  const capturedPiece = move.ep ? board[move.fy][move.tx] : target;
  if (capturedPiece && (capturedPiece.hp || 1) > 1) {
    roomDamageHighHpTarget(board, piece, capturedPiece, move.fx, move.fy);
    return { board, ep: null, capture: true, pawnMove };
  }
  const realCapture=!!capturedPiece&&!capturedPiece.isRoyal;
  let ep = null;
  if (capturedPiece?.kind === 'decoy') {
    const king = board.flat().find(candidate => candidate?.color === capturedPiece.color && candidate.kind === 'k' && candidate.isRoyal);
    if (king?.ability === 'schrodinger') king.immobilized = Math.max(king.immobilized || 0, 2);
  }
  if (move.ep) board[move.fy][move.tx] = null;
  board[move.fy][move.fx] = null;
  if (move.castle) {
    const rookX = move.castle === 'k' ? 7 : 0, rookToX = move.castle === 'k' ? 5 : 3, rook = board[move.fy][rookX];
    board[move.fy][rookX] = null;rook.x = rookToX;rook.y = move.fy;rook.hasMoved = true;board[move.fy][rookToX] = rook;
  }
  piece.x = move.tx;piece.y = move.ty;piece.hasMoved = true;
  if(piece.kind==='b'&&piece.ability==='windmill')piece.windmillStep=(piece.windmillStep||0)+1;
  if(realCapture&&piece.kind==='n'){
    piece.captureCount=(piece.captureCount||0)+1;
    if(piece.ability==='mad-knight'&&piece.captureCount>=3)piece.madKnightActive=true;
    if(piece.ability==='assassin-knight'){board[move.ty][move.tx]=null;piece.x=move.fx;piece.y=move.fy;piece.hasMoved=true;board[move.fy][move.fx]=piece;return{board,ep:null,capture:true,pawnMove};}
  }
  if (piece.kind === 'p' && (move.ty === 0 || move.ty === 7)) piece.kind = move.promotionKind || 'q';
  board[move.ty][move.tx] = piece;
  let bulldozerAdvanced=false;
  if(piece.kind==='p'&&piece.ability==='bulldozer'){
    const y=piece.y+(piece.color==='w'?1:-1),ahead=board[y]?.[piece.x];
    if(inside(piece.x,y)&&(!ahead||ahead.color!==piece.color&&!(ahead.kind==='q'&&ahead.ability==='goddess'&&ahead.goddessAwake))){
      board[piece.y][piece.x]=null;if(ahead)board[y][piece.x]=null;piece.y=y;board[y][piece.x]=piece;bulldozerAdvanced=true;
    }
  }
  if(piece.kind==='p'&&piece.ability==='vanguard'){
    const y=piece.y+(piece.color==='w'?-1:1);
    if(inside(piece.x,y)&&!board[y][piece.x])board[y][piece.x]={id:`vg_${crypto.randomBytes(7).toString('hex')}`,color:piece.color,kind:'p',x:piece.x,y,star:1,hp:1,maxHp:1,ability:null,ephemeral:true,isRoyal:false,hasMoved:false};
  }
  if (move.double&&!bulldozerAdvanced) ep = { x: piece.x, y: piece.y };
  roomUpdateMovedPiece(board,piece,move);
  return { board, ep, capture, pawnMove };
}

function roomInSanctuary(board,color,x,y){return board.flat().some(rook=>rook?.kind==='r'&&rook.ability==='paladin'&&rook.color!==color&&Math.abs(rook.x-x)+Math.abs(rook.y-y)===1);}
function roomInIdolArea(board,piece,color=piece?.color){return !!piece&&board.flat().some(idol=>idol?.kind==='q'&&idol.ability==='idol'&&idol.color===color&&Math.max(Math.abs(idol.x-piece.x),Math.abs(idol.y-piece.y))<=1);}
function roomSanctuaryPathClear(board,color,move){
  const piece=board[move.fy]?.[move.fx];if(!piece||piece.kind==='n'||move.kingSwap||move.generalCastle||move.mount||move.dismount||move.feed||move.fortify)return true;
  const target=board[move.ty]?.[move.tx];if(piece.kind==='r'&&piece.ability==='paladin'&&target&&target.color!==color&&Math.abs(move.tx-move.fx)+Math.abs(move.ty-move.fy)===1)return true;
  const from=roomInSanctuary(board,color,move.fx,move.fy),dx=move.tx-move.fx,dy=move.ty-move.fy;if(dx&&dy&&Math.abs(dx)!==Math.abs(dy)||!dx&&!dy)return true;
  const to=roomInSanctuary(board,color,move.tx,move.ty),captures=move.ep||!!target&&target.color!==color;
  if(from&&captures)return true;
  if(from&&!to&&!captures)return false;
  const sx=Math.sign(dx),sy=Math.sign(dy),distance=Math.max(Math.abs(dx),Math.abs(dy));let leftSanctuary=!from;
  for(let step=1;step<=distance;step++){if(roomInSanctuary(board,color,move.fx+sx*step,move.fy+sy*step)){if(leftSanctuary)return false;}else leftSanctuary=true;}
  return true;
}
function legalMoves(state, color) {
  const board=state.board,protectedSide=!!state.democracyActive?.[color]||board.flat().some(piece=>piece?.color===color&&(piece.kind==='q'&&piece.ability==='empress'||piece.kind==='k'&&piece.ability==='democracy'));
  const candidates=pseudoMoves(state,color),allowed=move=>{
    const source=board[move.fy]?.[move.fx],target=board[move.ty][move.tx];
    if(source?.kind==='q'&&source.ability==='idol'&&target&&target.color!==source.color)return false;
    if(!roomSanctuaryPathClear(board,color,move))return false;
    return true;
  };
  const safe=candidates.filter(move=>allowed(move)&&(protectedSide||!inCheck(applyChessMove(state,move).board,color)));
  if(safe.length||!inCheck(board,color))return safe;
  // Checkmate is not a loss condition in this game: if no move can clear check,
  // allow a piece-legal move so play can continue until the King is captured.
  return candidates.filter(allowed);
}
function createGame() {
  const game = { board: initialBoard(), side: 'w', ep: null, halfmoveClock: 0, repetitions: new Map(), finished: false, clocks: { w: 300000, b: 300000 }, turnStartedAt: Date.now(), stageMoves: 0, pendingExtra: null };
  game.repetitions.set(positionKey(game), 1);
  return game;
}

function positionKey(game) {
  let rows = '';
  for (let y = 7; y >= 0; y--) for (let x = 0; x < 8; x++) {
    const piece = game.board[y][x],rider=piece?.rider?`${piece.rider.kind}:${piece.rider.id}:${piece.rider.ability||'-'}`:'-';rows += piece ? `${piece.color}${piece.kind}${piece.star || 1}:${piece.hp || 1}:${piece.ability || '-'}:${piece.immobilized || 0}:${piece.captureCount||0}:${piece.windmillStep||0}:${piece.windmillLastAxis||'-'}:${piece.maceMoves||0}:${piece.horseStep||0}:${piece.goddessTurns||0}:${piece.goddessAwake?1:0}:${piece.gateTurnCount||0}:${piece.magnetUsed?1:0}:${(piece.magnetLinks||[]).slice().sort().join('.')}:${piece.trueKingTurns||0}:${(piece.growthMoves||[]).join('.')}:${piece.growthSize||0}:${piece.madKnightActive?1:0}:${piece.fusionActive?1:0}:${piece.fusionProtected?1:0}:${rider},` : '__,';
  }
  let castling = '';
  for (const color of ['w', 'b']) {
    const rank = color === 'w' ? 0 : 7, king = game.board[rank][4];
    if (king?.color !== color || king.kind !== 'k' || king.hasMoved) continue;
    for (const [file, flag] of [[7, color === 'w' ? 'K' : 'k'], [0, color === 'w' ? 'Q' : 'q']]) {
      const rook = game.board[rank][file];
      if (rook?.color === color && rook.kind === 'r' && !rook.hasMoved) castling += flag;
    }
  }
  return `${rows}|${game.side}|${castling || '-'}|${game.ep ? `${game.ep.x},${game.ep.y}` : '-'}`;
}

function insufficientMaterial(board) {
  const pieces = board.flat().filter(piece => piece && piece.kind !== 'k');
  if (pieces.length === 0) return true;
  if (pieces.some(piece => ['p', 'r', 'q'].includes(piece.kind))) return false;
  if (pieces.length === 1) return true;
  if (pieces.every(piece => piece.kind === 'b')) {
    const colors = new Set();
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (board[y][x]?.kind === 'b') colors.add((x + y) % 2);
    return colors.size <= 1;
  }
  return false;
}

function gameResult(game, checkDrawRules = true) {
  for(const color of ['w','b']){
    const royal=game.board.flat().some(piece=>piece?.color===color&&piece.kind==='k'&&piece.isRoyal);
    const protectedKing=!!game.democracyActive?.[color]||!!game.empressActive?.[color]||game.board.flat().some(piece=>piece?.color===color&&piece.kind==='q'&&piece.ability==='empress');
    if(!royal&&!protectedKing)return{outcome:opposite(color),reason:'킹이 직접 잡혔습니다.'};
  }
  const aliveBySide={w:game.board.flat().filter(piece=>piece?.color==='w').length,b:game.board.flat().filter(piece=>piece?.color==='b').length};
  if(!aliveBySide[game.side])return{outcome:opposite(game.side),reason:'모든 기물을 잃었습니다.'};
  if(!aliveBySide[opposite(game.side)])return{outcome:game.side,reason:'상대 기물을 모두 잡았습니다.'};
  const moves=legalMoves(game,game.side);
  if(!moves.length){if(inCheck(game.board,game.side))return null;return{outcome:'draw',reason:'스테일메이트'};}
  if(checkDrawRules){
    if(game.halfmoveClock>=100)return{outcome:'draw',reason:'50수 규칙 무승부'};
    if(insufficientMaterial(game.board))return{outcome:'draw',reason:'기물 부족 무승부'};
    if((game.repetitions.get(positionKey(game))||0)>=3)return{outcome:'draw',reason:'동일 포지션 3회 반복 무승부'};
  }
  return null;
}
function createRoom() {
  return { code: roomCode(), players: new Map(), owner: null, ready: { w: false, b: false }, started: false, game: null, round: 1, phase: 'lobby', preps: null, revolution: { w: false, b: false }, democracyActive: { w: false, b: false }, empressActive: { w: false, b: false }, drawOffer: null, lastActivity: Date.now() };
}

function startRoom(room) {
  if (room.started || room.players.size !== 2) return false;
  if (room.round === 1) {
    room.game = createGame();
    sendRoom(room, { type: 'start', round: 1, formations: { w: 'standard', b: 'standard' }, clocks: { ...room.game.clocks } });
  } else {
    const board = Array.from({ length: 8 }, () => Array(8).fill(null));
    for (const side of ['w', 'b']) {
      const prep = room.preps?.[side];
      if (!prep) return false;
      for (const saved of prep.units) {
        if (!saved.inField) continue;
        const x = saved.x, y = side === 'w' ? saved.y : 7 - saved.y;
        if (board[y][x]) return false;
        board[y][x] = { ...saved, color: side, x, y, home: { x, y }, hasMoved: false, alive: true };
      }
    }
    const now = Date.now();
    room.game = { board, side: 'w', ep: null, halfmoveClock: 0, repetitions: new Map(), finished: false, clocks: { w: 300000, b: 300000 }, turnStartedAt: now, stageMoves: 0, pendingExtra: null, democracyActive: {...(room.democracyActive||{w:false,b:false})}, empressActive: {...(room.empressActive||{w:false,b:false})} };
    room.game.repetitions.set(positionKey(room.game), 1);
    sendRoom(room, { type: 'start', round: room.round, board, armies: room.preps, clocks: { ...room.game.clocks } });
    room.preps = null;
  }
  if(room.game)room.game.round=room.round;
  room.started = true;room.phase = 'battle';room.drawOffer=null;room.lastActivity = Date.now();
  return true;
}

const ROOM_KIND_COST = { p: 1, n: 3, b: 3, r: 5, q: 7, k: 4 };
const ROOM_FIELD_CAP_BY_LEVEL = { 1: 41, 2: 44, 3: 48, 4: 55, 5: 65, 6: 80 };
const ROOM_ABILITY_COST = { p: 2, n: 4, b: 4, r: 5, q: 7, k: 5 };
const ROOM_ABILITIES = { p: ['charge', 'claw', 'vanguard', 'little-bishop', 'bulldozer', 'revolution'], n: ['backstep', 'unicorn', 'assassin-knight', 'mount', 'mad-knight', 'ring'], b: ['billiard', 'stealth', 'windmill', 'sniper', 'wizard', 'fusion'], r: ['fortify', 'cannon', 'mace', 'paladin', 'gate', 'magnet'], q: ['assassin', 'abduct', 'horse', 'idol', 'empress', 'goddess'], k: ['zombie', 'schrodinger', 'growth', 'general', 'democracy', 'true-king'] };
function validateRoomPrep(raw, room, side) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.revolutionActive!==undefined&&typeof raw.revolutionActive!=='boolean' || !Number.isInteger(raw.level) || raw.level < 1 || raw.level > 6 || !Number.isInteger(raw.gold) || raw.gold < 0 || raw.gold > 999 || !Number.isInteger(raw.leadMovesUsed) || raw.leadMovesUsed < 0 || raw.leadMovesUsed > raw.level || !Array.isArray(raw.units) || raw.units.length > 96) return null;
  const previousBoard=room?.game?.board||[],priorRevolution=room?.revolution?.[side]===true;
  const previousPieces=previousBoard.flat().filter(piece=>piece?.color===side&&!piece.ephemeral);
  const previousState=new Map(previousPieces.map(piece=>[piece.id,piece]));
  const revolutionTrigger=previousPieces.some(piece=>piece.kind==='p'&&piece.ability==='revolution')&&previousPieces.filter(piece=>piece.kind==='p'&&piece.star===2).length>=7;
  const revolutionActive=raw.revolutionActive===true;
  if((revolutionActive&&!priorRevolution&&!revolutionTrigger)||(priorRevolution&&!revolutionActive))return null;
  const revolutionJustActivated=revolutionActive&&!priorRevolution;
  const spawned3=raw.units.filter(unit=>unit?.revolutionSpawned===true&&unit.kind==='p'&&unit.star===3);
  const spawned2=raw.units.filter(unit=>unit?.revolutionSpawned===true&&unit.kind==='p'&&unit.star===2);
  if(revolutionJustActivated&&(spawned3.length!==15||spawned2.length!==0||raw.units.some(unit=>unit?.kind!=='k'&&!(unit?.revolutionSpawned===true&&unit?.kind==='p'&&unit?.star===3))))return null;
  const maxCost = ROOM_FIELD_CAP_BY_LEVEL[raw.level];
  const previousFusionIds=new Set(previousPieces.filter(piece=>piece.kind==='b'&&piece.ability==='fusion'&&piece.fusionActive).map(piece=>piece.id));
  let cost = 0, kings = 0, fieldKings = 0;const ids = new Set(), squares = new Set(), pawnFiles = new Set(), fieldCounts = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 }, units = [];
  for (const unit of raw.units) {
    if (!unit || typeof unit !== 'object' || Array.isArray(unit)) return null;
    const { id, kind, star, hp, maxHp, ability, isRoyal, isCore, inField, x, y } = unit;
    const generatedPawn=unit.revolutionSpawned===true;
    const zombieKing=kind==='k'&&ability==='zombie';
    const hpLimit=zombieKing?2:kind==='q'&&ability==='goddess'&&previousState.get(id)?.goddessAwake===true?2000:1;
    if (typeof id !== 'string' || !/^[wb]_[A-Za-z0-9_-]{1,48}$/.test(id) || ids.has(id) || !Object.hasOwn(ROOM_KIND_COST, kind) || !Number.isInteger(star) || star < 1 || star > 3 || !Number.isInteger(hp) || hp < 1 || hp > hpLimit || !Number.isInteger(maxHp) || maxHp < hp || maxHp > hpLimit || (star === 3 && ability == null && !(revolutionActive&&generatedPawn&&kind==='p'&&!inField)) || (ability != null && (star !== 3 || !ROOM_ABILITIES[kind].includes(ability))) || typeof isRoyal !== 'boolean' || typeof isCore !== 'boolean' || typeof inField !== 'boolean') return null;
    if(generatedPawn&&(!revolutionActive||kind!=='p'||![2,3].includes(star)))return null;
    if (!Number.isInteger(x) || x < 0 || x > 7 || !Number.isInteger(y) || y < 0 || y > 3) return null;
    // Deployment rows are limited by level when a piece is first placed.
    // Legal maintenance moves may advance an already placed piece as far as
    // the fourth rank, so validate the owned half-board above rather than
    // rejecting valid d4/e4 and queen development positions here.
    if (kind === 'k' && isRoyal) { kings++; if (inField) fieldKings++; }
    if (isRoyal && kind !== 'k') return null;
    ids.add(id);
    const prior=previousState.get(id)||{};
    const pieceCost = ROOM_KIND_COST[kind] * star + (ability ? ROOM_ABILITY_COST[kind] : 0);
    if (revolutionActive && !['p','k'].includes(kind)) return null;
    if (unit.mounted === true && kind==='k') return null;
    if (inField) {
      const square = `${x},${y}`;
      if (squares.has(square)) return null;
      squares.add(square);
      // Field caps are checked by the server as well as the client. Gate
      // summons are generated during battle and do not consume deployment slots.
      if (!prior.summonedByGate) fieldCounts[kind]++;
      if (kind === 'p'&&!revolutionActive) { if (pawnFiles.has(x)) return null;pawnFiles.add(x); }
    }
    if((inField||unit.mounted===true)&&!prior.summonedByGate)cost+=pieceCost;
    const captureCount=Number.isInteger(unit.captureCount)&&unit.captureCount>=0&&unit.captureCount<=64?unit.captureCount:0;
    const windmillStep=Number.isInteger(unit.windmillStep)&&unit.windmillStep>=0&&unit.windmillStep<=64?unit.windmillStep:0;
    const sniperUsedRound=Number.isInteger(unit.sniperUsedRound)&&unit.sniperUsedRound>=1&&unit.sniperUsedRound<=4?unit.sniperUsedRound:0;
    const saved={ id, kind, star, hp:zombieKing?(maxHp===2?hp:2):1, maxHp:zombieKing?2:1, ability: ability || null, isRoyal, isCore, inField:unit.mounted===true?false:inField, x, y, hasMoved: false, alive: true, immobilized: 0, captureCount, windmillStep, windmillLastAxis:prior.windmillLastAxis==='diagonal'?'diagonal':'orthogonal', sniperUsedRound, madKnightActive:unit.madKnightActive===true||captureCount>=3&&ability==='mad-knight', fusionActive:previousFusionIds.has(id), ephemeral:unit.ephemeral===true, revolutionSpawned:generatedPawn, summonedByGate:prior.summonedByGate===true, maceMoves:prior.maceMoves||0, horseStep:prior.horseStep||0, goddessTurns:prior.goddessTurns||0, goddessAwake:prior.goddessAwake===true, gateTurnCount:prior.gateTurnCount||0, magnetUsed:false, magnetLinks:[], trueKingTurns:prior.trueKingTurns||0, growthMoves:Array.isArray(prior.growthMoves)?prior.growthMoves.filter(kind=>Object.hasOwn(ROOM_KIND_COST,kind)&&kind!=='k'):[], growthSize:prior.growthSize||0 };
    if(unit.rider&&typeof unit.rider==='object'&&!Array.isArray(unit.rider)){
      const rider=unit.rider;if(typeof rider.id!=='string'||!/^[A-Za-z0-9_-]{1,48}$/.test(rider.id)||!Object.hasOwn(ROOM_KIND_COST,rider.kind)||rider.kind==='k'||rider.isRoyal||rider.rider||rider.color&&rider.color!==(id.startsWith('w_')?'w':'b')||!Number.isInteger(rider.star)||rider.star<1||rider.star>3||!Number.isInteger(rider.hp)||rider.hp<1||rider.hp>3||!Number.isInteger(rider.maxHp)||rider.maxHp<rider.hp||rider.maxHp>3||(rider.star===3&&(!rider.ability||!ROOM_ABILITIES[rider.kind].includes(rider.ability)))||(rider.ability&&(rider.star!==3||!ROOM_ABILITIES[rider.kind].includes(rider.ability))))return null;
      saved.rider={id:rider.id,kind:rider.kind,color:id.startsWith('w_')?'w':'b',star:Number.isInteger(rider.star)&&rider.star>=1&&rider.star<=3?rider.star:1,hp:1,maxHp:1,ability:typeof rider.ability==='string'?rider.ability:null,isRoyal:false,hasMoved:true,captureCount:Number.isInteger(rider.captureCount)?Math.max(0,Math.min(64,rider.captureCount)):0};
    }
    units.push(saved);
  }
  const hasEmpress=units.some(piece=>piece.kind==='q'&&piece.ability==='empress');
  const canContinueWithoutKing=!!room?.democracyActive?.[side]||hasEmpress;
  if (fieldCounts.k > 1 || fieldCounts.q > 1 || fieldCounts.b > 2 || fieldCounts.r > 2 || fieldCounts.n > 2 || (!revolutionActive && fieldCounts.p > 8)) return null;
  if((kings!==1&&!(kings===0&&canContinueWithoutKing))||(fieldKings!==1&&!(fieldKings===0&&canContinueWithoutKing))||cost>maxCost)return null;
  if(units.some(piece=>piece.inField&&piece.kind==='k'&&piece.ability==='democracy')){room.democracyActive ||= {w:false,b:false};room.democracyActive[side]=true;}
  room.empressActive ||= {w:false,b:false};room.empressActive[side]=hasEmpress;
  return { level: raw.level, gold: raw.gold, leadMovesUsed: raw.leadMovesUsed, revolutionActive, democracyActive:!!room?.democracyActive?.[side]||units.some(piece=>piece.inField&&piece.kind==='k'&&piece.ability==='democracy'), empressActive:hasEmpress, units };
}

function finishRoomStage(room, outcome, reason) {
  if (!room.game || room.game.finished) return;
  room.drawOffer = null;
  const survivorBonus = Object.fromEntries(['w','b'].map(color => {
    const count = room.game.board.flat().reduce((sum, piece) => {
      if (!piece || piece.color !== color || piece.star !== 2 || piece.kind === 'decoy' || piece.ephemeral) return sum;
      return sum + 2 + (piece.rider?.star === 2 ? 2 : 0);
    }, 0);
    return [color, count];
  }));
  for(const row of room.game.board)for(let x=0;x<8;x++)if(row[x]?.ephemeral)row[x]=null;
  room.game.finished = true;room.started = false;room.lastActivity = Date.now();
  if (room.round < 4) {
    room.phase = 'prep';room.ready = { w: false, b: false };room.preps = {};
    sendRoom(room, { type: 'round-end', round: room.round, outcome, reason, survivorBonus, clocks: { ...room.game.clocks } });
  } else {
    room.phase = 'finished';
    sendRoom(room, { type: 'end', outcome, reason, clocks: { ...room.game.clocks } });
  }
}

function finishRoomCampaign(room, outcome, reason) {
  if (!room.game || room.game.finished) return;
  room.drawOffer = null;
  room.game.finished = true;room.started = false;room.phase = 'finished';room.lastActivity = Date.now();
  sendRoom(room, { type: 'end', outcome, reason, clocks: { ...room.game.clocks } });
}

function roomEndSideTurn(game,color){
  let trueKingWins=false;
  for(const piece of game.board.flat().filter(unit=>unit?.color===color)){
    if(piece.kind==='q'&&piece.ability==='goddess'){piece.goddessTurns=(piece.goddessTurns||0)+1;if(piece.goddessTurns>=10)piece.goddessAwake=true;}
    if(piece.kind==='k'&&piece.ability==='true-king'){piece.trueKingTurns=(piece.trueKingTurns||0)+1;if(piece.trueKingTurns>=15)trueKingWins=true;}
    if(piece.kind==='r'&&piece.ability==='gate'&&(piece.x===0||piece.x===7)&&(piece.y===0||piece.y===7)){
      piece.gateTurnCount=(piece.gateTurnCount||0)+1;
      const rows=color==='w'?[0,1,2,3]:[4,5,6,7],empty=[];for(const y of rows)for(let x=0;x<8;x++)if(!game.board[y][x])empty.push({x,y});
      if(empty.length){let seed=piece.id.length*37+piece.gateTurnCount*71+(game.round||1)*13;for(const ch of piece.id)seed=(seed*33+ch.charCodeAt(0))>>>0;const at=empty[seed%empty.length];game.board[at.y][at.x]={id:`${color}_gate_${seed.toString(36)}_${piece.gateTurnCount}`,color,kind:'p',x:at.x,y:at.y,star:1,hp:1,maxHp:1,ability:null,isRoyal:false,hasMoved:false,alive:true,inField:true,summonedByGate:true};}
    }
  }
  return trueKingWins?color:null;
}

function detachPeer(peer) {
  if (peer.closed) return;
  peer.closed = true;peers.delete(peer);
  const count = (ipConnections.get(peer.ip) || 1) - 1;
  if (count > 0) ipConnections.set(peer.ip, count); else ipConnections.delete(peer.ip);
  const room = peer.room;
  if (!room) return;
  const leavingSide = peer.side,wasOwner = room.owner === peer;
  const matchInProgress = room.phase === 'battle' || room.phase === 'prep';
  const abandonedLobby = room.phase === 'lobby' && wasOwner;
  peer.room = null;
  if (room.players.get(leavingSide) === peer) room.players.delete(leavingSide);
  peer.side = null;
  room.lastActivity = Date.now();
  if (matchInProgress) {
    if (room.game) room.game.finished = true;
    room.started = false;room.phase = 'finished';room.ready = { w: false, b: false };room.preps = null;
    sendRoom(room, { type: 'end', outcome: opposite(leavingSide), reason: '상대 기권승', ...(room.game ? { clocks: { ...room.game.clocks } } : {}) });
    rooms.delete(room.code);
  } else if (abandonedLobby) {
    room.phase = 'closed';room.owner = null;
    sendRoom(room, { type: 'room-closed' });
    rooms.delete(room.code);
  } else {
    room.ready = { w: false, b: false };room.started = false;room.game = null;room.round = 1;room.phase = 'lobby';room.preps = null;
    sendRoom(room, { type: 'peer-left' });
  }
  if (room.players.size === 0) rooms.delete(room.code);
  else if (wasOwner && !matchInProgress && !abandonedLobby) room.owner = null;
}

function sendError(peer, message) { send(peer, { type: 'error', message }); }

function attachPeerToRoom(peer, room, side) {
  peer.room = room;peer.side = side;room.players.set(side, peer);room.lastActivity = Date.now();
  if (!room.owner && side === 'w') room.owner = peer;
}

function ringBonusActive(piece, board) {
  if(!piece||piece.kind==='n')return false;
  const rings=board.flat().filter(unit=>unit?.color===piece.color&&unit.kind==='n'&&unit.ability==='ring');
  for(let i=0;i<rings.length;i++)for(let j=i+1;j<rings.length;j++){
    const a=rings[i],b=rings[j],dx=Math.abs(a.x-b.x),dy=Math.abs(a.y-b.y);
    if(dx&&dx===dy&&piece.x>=Math.min(a.x,b.x)&&piece.x<=Math.max(a.x,b.x)&&piece.y>=Math.min(a.y,b.y)&&piece.y<=Math.max(a.y,b.y))return true;
  }
  return false;
}

function applyPawnAfterMove(game, original, move, round) {
  const piece=game.board.flat().find(unit=>unit?.id===original?.id);
  if(!piece||piece.kind!=='p')return;
  if(piece.ability==='vanguard'){
    const y=piece.y+(piece.color==='w'?-1:1);
    if(inside(piece.x,y)&&!game.board[y][piece.x])game.board[y][piece.x]={id:`vg_${round}_${game.stageMoves}_${move.fx}${move.fy}${move.tx}${move.ty}_${piece.color}`,color:piece.color,kind:'p',x:piece.x,y,star:1,hp:1,maxHp:1,ability:null,ephemeral:true,isRoyal:false,hasMoved:false};
  }
  if(piece.ability==='bulldozer'){
    const y=piece.y+(piece.color==='w'?1:-1),target=game.board[y]?.[piece.x];
    if(inside(piece.x,y)&&(!target||target.color!==piece.color&&!(target.kind==='q'&&target.ability==='goddess'&&target.goddessAwake))){
      game.board[piece.y][piece.x]=null;if(target)game.board[y][piece.x]=null;piece.y=y;game.board[y][piece.x]=piece;
    }
  }
}

function handleMove(peer, room, rawMove) {
  const game = room.game;
  if (!room.started || !game || game.finished) return sendError(peer, '대국이 진행 중이 아닙니다.');
  const pendingExtra = game.pendingExtra || null;
  if (peer.side !== game.side && pendingExtra?.side !== peer.side) return sendError(peer, '상대 차례입니다.');
  if (!rawMove || typeof rawMove !== 'object' || Array.isArray(rawMove)) return sendError(peer, '수 형식이 올바르지 않습니다.');
  const keys = Object.keys(rawMove);
  if (keys.length < 4 || keys.length > 5 || keys.some(key => !['fx', 'fy', 'tx', 'ty', 'promotion'].includes(key))) return sendError(peer, '수 형식이 올바르지 않습니다.');
  const { fx, fy, tx, ty } = rawMove;
  if (![fx, fy, tx, ty].every(Number.isInteger) || ![fx, fy, tx, ty].every(value => value >= 0 && value < 8) || (fx === tx && fy === ty)) return sendError(peer, '칸 좌표가 올바르지 않습니다.');
  if (!['q', 'r', 'n', 'b'].includes(rawMove.promotion) && Object.hasOwn(rawMove, 'promotion')) return sendError(peer, '승급 기물을 선택해 주세요.');
  const movingPiece = game.board[fy][fx], promotes = movingPiece?.kind === 'p' && (ty === 0 || ty === 7),moverWasInIdolArea=roomInIdolArea(game.board,movingPiece,peer.side);
  const extraAllowed=pendingExtra?.extraIds?.length?pendingExtra.extraIds:[pendingExtra?.pieceId].filter(Boolean);
  if (pendingExtra && !extraAllowed.includes(movingPiece?.id)) return sendError(peer, '추가 이동은 지정된 기물로 해야 합니다.');
  if (promotes !== Object.hasOwn(rawMove, 'promotion')) return sendError(peer, '폰 승급 선택이 올바르지 않습니다.');
  const move = legalMoves(game, peer.side).find(candidate => candidate.fx === fx && candidate.fy === fy && candidate.tx === tx && candidate.ty === ty);
  if (!move) return sendError(peer, '현재 보드에서 둘 수 없는 수입니다.');
  if (promotes) move.promotionKind = rawMove.promotion;
  const now = Date.now(), elapsed = Math.max(0, now - game.turnStartedAt);
  game.clocks[game.side] = Math.max(0, game.clocks[game.side] - elapsed);
  if (game.clocks[game.side] <= 0) return finishRoomOnTimeout(room, game.side);
  const captured = move.ep ? game.board[fy][tx] : game.board[ty][tx]; if(captured?.isRoyal&&captured.ability==='democracy'){room.democracyActive ||= {w:false,b:false};room.democracyActive[captured.color]=true;game.democracyActive ||= {w:false,b:false};game.democracyActive[captured.color]=true;}
  const empressIdsBefore=new Set(game.board.flat().filter(piece=>piece?.kind==='q'&&piece.ability==='empress').map(piece=>piece.id));
  const actualCapture = !!captured && captured.color!==peer.side && !captured.isRoyal;
  const captureCandidatesBefore = roomBoardPieces(game.board).filter(piece => piece.kind !== 'decoy' && !piece.ephemeral).map(piece => ({ id: piece.id, color: piece.color }));
  const wasExtra = !!pendingExtra,moverId = movingPiece.id;
  const result = applyChessMove(game, move);
  game.board = result.board;game.ep = result.ep;game.halfmoveClock = result.pawnMove || result.capture ? 0 : game.halfmoveClock + 1;game.turnStartedAt = now;room.lastActivity = Date.now();
  let extra = false;
  const movedPiece = game.board.flat().find(piece => piece?.id === moverId);
  const empressCaptured=[...empressIdsBefore].some(id=>!game.board.flat().some(piece=>piece?.id===id));
  let extraIds=[];
  if (!wasExtra && movedPiece) {
    const backstep = movingPiece.kind === 'n' && movingPiece.ability === 'backstep' && actualCapture && (peer.side === 'w' ? ty < fy : ty > fy);
    const madKnight = movingPiece.kind==='n'&&movingPiece.ability==='mad-knight'&&movingPiece.madKnightActive&&actualCapture;
    const ring = ringBonusActive(movedPiece,game.board);
    if(moverWasInIdolArea)extraIds=game.board.flat().filter(piece=>piece?.color===peer.side&&piece.id!==movedPiece.id&&roomInIdolArea(game.board,piece,peer.side)).filter(piece=>legalMoves({...game,side:peer.side},peer.side).some(next=>game.board[next.fy][next.fx]?.id===piece.id)).map(piece=>piece.id);
    if (backstep || madKnight || ring) extra = legalMoves({ ...game, side: peer.side }, peer.side).some(next => game.board[next.fy][next.fx]?.id === moverId);
  }
  extra=extraIds.length>0||extra;
  game.pendingExtra = extra ? { side: peer.side, pieceId: extraIds[0]||moverId, ...(extraIds.length?{type:'idol',extraIds}: {}) } : null;
  game.side = extra ? peer.side : opposite(peer.side); if(!extra&&inCheck(game.board,game.side)&&legalMoves(game,game.side).length===0){game.side=peer.side;game.turnStartedAt=now;}
  if (!extra) {
    const king = game.board.flat().find(piece => piece?.color === peer.side && piece.kind === 'k' && piece.isRoyal);
    if (king?.immobilized > 0) king.immobilized--;
    for(const piece of game.board.flat())if(piece?.fusionProtected&&piece.color!==peer.side){piece.fusionProtected=false;delete piece.fusionProtectionOwner;}
  }
  if (peer.side === 'b' && !extra) game.stageMoves = (game.stageMoves || 0) + 1;
  if (!extra) { const key = positionKey(game);game.repetitions.set(key, (game.repetitions.get(key) || 0) + 1); }
  let traitWinner=null;
  if(!extra)traitWinner=roomEndSideTurn(game,peer.side);
  const remainingPieceIds = new Set(roomBoardPieces(game.board).map(piece => piece.id));
  const captureRewards = { w: 0, b: 0 }, captureCounts = { w: 0, b: 0 }, lostCounts = { w: 0, b: 0 };
  for (const victim of captureCandidatesBefore) {
    if (remainingPieceIds.has(victim.id)) continue;
    const capturingSide = opposite(victim.color);
    captureRewards[capturingSide] += 1;
    captureRewards[victim.color] += 2;
    captureCounts[capturingSide] += 1;
    lostCounts[victim.color] += 1;
  }
  const movePayload = { fx, fy, tx, ty, ...(promotes ? { promotion: rawMove.promotion } : {}) };
  sendRoom(room, { type: 'move', side: peer.side, move: movePayload, extra, nextSide: game.side, ...(extraIds.length?{extraIds}:{}), clocks: { ...game.clocks } }, peer);
  if (captureCounts.w || captureCounts.b) sendRoom(room, { type: 'capture-gold', rewards: captureRewards, captures: captureCounts, losses: lostCounts });
  send(peer, { type: 'clock-sync', clocks: { ...game.clocks }, side: game.side });
  if(empressCaptured){finishRoomCampaign(room,peer.side,'황후 퀸이 잡혔습니다.');return;}
  if (extra) return;
  if(traitWinner){finishRoomCampaign(room,traitWinner,'진정한 왕이 15턴을 생존했습니다.');return;}
  const ending = gameResult(game, room.round >= 4);
  if (ending) {
    if (ending.reason === '킹이 직접 잡혔습니다.') finishRoomCampaign(room, ending.outcome, ending.reason);
    else finishRoomStage(room, ending.outcome, ending.reason);
    return;
  }
  const stageLimit = ({ 1: 8, 2: 14, 3: 20 })[room.round];
  if (stageLimit && game.stageMoves >= stageLimit) finishRoomStage(room, 'draw', `${stageLimit}수 종료 · 정비 단계로 이동합니다.`);
}

function queenRayClear(board, fromX, fromY, toX, toY) {
  const dx = toX - fromX, dy = toY - fromY;
  if ((!dx && !dy) || (dx && dy && Math.abs(dx) !== Math.abs(dy))) return false;
  if (dx && dy && Math.abs(dx) !== Math.abs(dy)) return false;
  const sx = Math.sign(dx), sy = Math.sign(dy), distance = Math.max(Math.abs(dx), Math.abs(dy));
  for (let step = 1; step < distance; step++) if (board[fromY + sy * step][fromX + sx * step]) return false;
  return true;
}

function bishopRayClear(board, fromX, fromY, toX, toY) {
  const dx=toX-fromX,dy=toY-fromY;if(!dx||Math.abs(dx)!==Math.abs(dy))return false;
  const sx=Math.sign(dx),sy=Math.sign(dy),distance=Math.abs(dx);
  for(let step=1;step<distance;step++)if(board[fromY+sy*step]?.[fromX+sx*step])return false;
  return true;
}

function queenSlideDestinations(board,qx,qy,targetX,targetY){
  if(!queenRayClear(board,qx,qy,targetX,targetY))return[];
  const dx=targetX-qx,dy=targetY-qy,sx=Math.sign(dx),sy=Math.sign(dy),out=[];
  const pullX=qx+sx,pullY=qy+sy;
  if(inside(pullX,pullY)&&!board[pullY][pullX])out.push({x:pullX,y:pullY,slide:'pull'});
  const pushed=cloneBoard(board),piece=pushed[targetY]?.[targetX];
  if(roomPushTelekinesisToEnd(pushed,piece,sx,sy))out.push({x:piece.x,y:piece.y,slide:'push'});
  return out;
}
function roomPushTelekinesisOne(board,x,y,dx,dy){
  if(!inside(x,y))return false;
  const piece=board[y]?.[x];if(!piece)return true;
  if(piece.kind==='decoy'||piece.fusionProtected)return false;
  const nextX=x+dx,nextY=y+dy;if(!roomPushTelekinesisOne(board,nextX,nextY,dx,dy))return false;
  board[y][x]=null;piece.x=nextX;piece.y=nextY;piece.hasMoved=true;board[nextY][nextX]=piece;return true;
}
function roomPushTelekinesisToEnd(board,target,dx,dy){
  if(!target||(!dx&&!dy))return false;let moved=false;
  while(inside(target.x+dx,target.y+dy)){
    if(!roomPushTelekinesisOne(board,target.x+dx,target.y+dy,dx,dy))break;
    board[target.y][target.x]=null;target.x+=dx;target.y+=dy;target.hasMoved=true;board[target.y][target.x]=target;moved=true;
  }
  return moved;
}
function applyRoomTelekinesis(board,qx,qy,targetX,targetY,toX,toY,slide){
  const target=board[targetY]?.[targetX];if(!target)return false;
  if(slide==='pull'){
    const dx=Math.sign(targetX-qx),dy=Math.sign(targetY-qy);
    if((!dx&&!dy)||(dx&&dy&&Math.abs(targetX-qx)!==Math.abs(targetY-qy))||toX!==qx+dx||toY!==qy+dy||board[toY]?.[toX])return false;
    board[targetY][targetX]=null;target.x=toX;target.y=toY;target.hasMoved=true;board[toY][toX]=target;return true;
  }
  const dx=Math.sign(toX-targetX),dy=Math.sign(toY-targetY);
  if((!dx&&!dy)||(dx&&dy&&Math.abs(toX-targetX)!==Math.abs(toY-targetY)))return false;
  const next=cloneBoard(board),movedTarget=next[targetY]?.[targetX];
  if(!movedTarget||!roomPushTelekinesisToEnd(next,movedTarget,dx,dy)||movedTarget.x!==toX||movedTarget.y!==toY)return false;
  for(let row=0;row<8;row++)board[row]=next[row];return true;
}
function handleRoomAbility(peer, room, message) {
  const game = room.game;
  if (!room.started || !game || game.finished || peer.side !== game.side || game.pendingExtra) return sendError(peer, '지금은 특수 능력을 사용할 수 없습니다.');
  const { action, x, y, targetX, targetY, toX, toY } = message;
  if (Object.keys(message).some(key => !['type', 'action', 'x', 'y', 'targetX', 'targetY', 'toX', 'toY'].includes(key))) return sendError(peer, '능력 요청 형식이 올바르지 않습니다.');
  if (![x, y].every(Number.isInteger) || !inside(x, y)) return sendError(peer, '능력 위치가 올바르지 않습니다.');
  const now = Date.now(), elapsed = Math.max(0, now - game.turnStartedAt);
  game.clocks[game.side] = Math.max(0, game.clocks[game.side] - elapsed);
  if (game.clocks[game.side] <= 0) return finishRoomOnTimeout(room, game.side);
  const board = cloneBoard(game.board), unit = board[y][x], empressIdsBefore=new Set(board.flat().filter(piece=>piece?.kind==='q'&&piece.ability==='empress').map(piece=>piece.id));
  let decoyId = null;
  if (!unit || unit.color !== peer.side) return sendError(peer, '내 기물을 선택해 주세요.');
  const captureCandidatesBefore = roomBoardPieces(board).filter(piece => piece.kind !== 'decoy' && !piece.ephemeral).map(piece => ({ id: piece.id, color: piece.color }));
  if (action === 'summon') {
    if (unit.kind !== 'k' || unit.ability !== 'schrodinger' || inCheck(board, peer.side)) return sendError(peer, '지금은 분신을 소환할 수 없습니다.');
    if (![targetX, targetY].every(Number.isInteger) || !inside(targetX, targetY) || Math.max(Math.abs(targetX - x), Math.abs(targetY - y)) !== 1) return sendError(peer, '분신은 킹 주변 한 칸에만 소환할 수 있습니다.');
    for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) if (board[row][col]?.color === peer.side && board[row][col]?.kind === 'decoy') board[row][col] = null;
    if (board[targetY][targetX]) return sendError(peer, '분신을 놓을 칸이 비어 있지 않습니다.');
    decoyId = `decoy_${crypto.randomBytes(6).toString('hex')}`;
    board[targetY][targetX] = { id: decoyId, color: peer.side, kind: 'decoy', star: 1, hp: 1, maxHp: 1, isRoyal: false, hasMoved: true, ability: null };
  } else if (action === 'abduct') {
    if (unit.kind !== 'q' || unit.ability !== 'abduct' || ![targetX, targetY, toX, toY].every(Number.isInteger) || ![targetX, targetY, toX, toY].every(value => value >= 0 && value < 8)) return sendError(peer, '염동력자 능력 요청이 올바르지 않습니다.');
    const target = board[targetY][targetX];
    if (!target || target.color === peer.side || target.kind === 'k' || target.kind === 'decoy' || target.fusionProtected) return sendError(peer, '퀸 행마법에 해당하는 적 기물을 선택해 주세요.');
    const destinations=queenSlideDestinations(board,x,y,targetX,targetY);
    const destination=destinations.find(square=>square.x===toX&&square.y===toY);
    if(!destination)return sendError(peer,'기물을 퀸 행마법 방향으로 당기거나 끝까지 밀쳐야 합니다.');
    const pathBoard=cloneBoard(board);pathBoard[toY][toX]=null;
    if(!roomSanctuaryPathClear(pathBoard,target.color,{fx:targetX,fy:targetY,tx:toX,ty:toY}))return sendError(peer,'성기사 성역에 갇힌 기물은 잡지 않고 밖으로 이동할 수 없습니다.');
    if(!applyRoomTelekinesis(board,x,y,targetX,targetY,toX,toY,destination.slide))return sendError(peer,'당기기는 자동 지정 칸으로, 밀치기는 가능한 끝 지점으로만 이동할 수 있습니다.');
    if(inCheck(board,peer.side))return sendError(peer,'능력 사용 후 내 킹이 공격받는 위치는 선택할 수 없습니다.');
  } else if (action === 'sniper') {
    if(unit.kind!=='b'||unit.ability!=='sniper'||unit.sniperUsedRound===room.round||![targetX,targetY].every(Number.isInteger)||!inside(targetX,targetY))return sendError(peer,'저격수 능력을 사용할 수 없습니다.');
    const target=board[targetY][targetX];if(!target||target.color===peer.side||target.kind==='k'||target.fusionProtected)return sendError(peer,'킹을 제외한 이동 가능한 적 기물을 선택해 주세요.');
    unit.sniperUsedRound=room.round;board[targetY][targetX]=null;
  } else if (action === 'wizard') {
    if(unit.kind!=='b'||unit.ability!=='wizard'||![targetX,targetY,toX,toY].every(Number.isInteger)||![targetX,targetY,toX,toY].every(value=>value>=0&&value<8))return sendError(peer,'마법사 능력 요청이 올바르지 않습니다.');
    const target=board[targetY][targetX];if(!target||target.kind==='decoy'||target.fusionProtected||!bishopRayClear(board,x,y,targetX,targetY))return sendError(peer,'비숍 대각선 시야에 있는 이동 가능한 기물을 선택해 주세요.');
    if(!roomSanctuaryPathClear(board,target.color,{fx:targetX,fy:targetY,tx:toX,ty:toY}))return sendError(peer,'성기사의 성역은 나이트 이외의 적 기물이 통과할 수 없습니다.');
    board[targetY][targetX]=null;
    if(board[toY][toX]||!bishopRayClear(board,x,y,toX,toY))return sendError(peer,'비숍 대각선 안 빈칸으로 이동해야 합니다.');
    board[toY][toX]=target;target.x=toX;target.y=toY;target.hasMoved=true;
  } else if (action === 'mount') {
    if(unit.kind!=='n'||unit.ability!=='mount'||unit.rider||![targetX,targetY].every(Number.isInteger)||!inside(targetX,targetY))return sendError(peer,'지게꾼 능력을 사용할 수 없습니다.');
    const rider=board[targetY][targetX];if(!rider||rider.color!==peer.side||rider.isRoyal||rider.rider||(targetX===x&&targetY===y))return sendError(peer,'킹을 제외한 아군 기물을 태울 수 있습니다.');
    board[targetY][targetX]=null;unit.rider={...rider,x,y,hasMoved:true};unit.hasMoved=true;
  } else return sendError(peer, '지원하지 않는 특수 능력입니다.');
  if (inCheck(board, peer.side)) return sendError(peer, '능력 사용 후 킹이 공격받습니다.');
  if(action==='wizard'&&inCheck(board,board[toY][toX]?.color||peer.side))return sendError(peer,'기물의 킹이 공격받는 위치로 보낼 수 없습니다.');
  game.board = board;game.ep = null;game.halfmoveClock = 0;game.turnStartedAt = now;room.lastActivity = now;
  const traitWinner=roomEndSideTurn(game,peer.side),empressCaptured=[...empressIdsBefore].some(id=>!game.board.flat().some(piece=>piece?.id===id));
  const king = game.board.flat().find(piece => piece?.color === peer.side && piece.kind === 'k' && piece.isRoyal);
  if (king?.immobilized > 0) king.immobilized--;
  game.side = opposite(peer.side); if(inCheck(game.board,game.side)&&legalMoves(game,game.side).length===0){game.side=peer.side;game.turnStartedAt=now;} game.stageMoves = (game.stageMoves || 0) + (peer.side === 'b' ? 1 : 0);
  for(const piece of game.board.flat())if(piece?.fusionProtected&&piece.color!==peer.side){piece.fusionProtected=false;delete piece.fusionProtectionOwner;}
  const key = positionKey(game);game.repetitions.set(key, (game.repetitions.get(key) || 0) + 1);
  const remainingAbilityIds = new Set(roomBoardPieces(game.board).map(piece => piece.id));
  const abilityCaptureRewards = { w: 0, b: 0 }, abilityCaptureCounts = { w: 0, b: 0 }, abilityLostCounts = { w: 0, b: 0 };
  for (const victim of captureCandidatesBefore) {
    if (remainingAbilityIds.has(victim.id)) continue;
    const capturingSide = opposite(victim.color);
    abilityCaptureRewards[capturingSide] += 1;
    abilityCaptureRewards[victim.color] += 2;
    abilityCaptureCounts[capturingSide] += 1;
    abilityLostCounts[victim.color] += 1;
  }
  sendRoom(room, { type: 'ability', side: peer.side, action, x, y, targetX, targetY, toX, toY, decoyId, nextSide: game.side, clocks: { ...game.clocks } });
  if (abilityCaptureCounts.w || abilityCaptureCounts.b) sendRoom(room, { type: 'capture-gold', rewards: abilityCaptureRewards, captures: abilityCaptureCounts, losses: abilityLostCounts });
  if(empressCaptured){finishRoomCampaign(room,peer.side,'황후 퀸이 잡혔습니다.');return;}
  if(traitWinner){finishRoomCampaign(room,traitWinner,'진정한 왕이 15턴을 생존했습니다.');return;}
  const ending = gameResult(game, room.round >= 4);
  if (ending) {
    if (ending.reason === '킹이 직접 잡혔습니다.') finishRoomCampaign(room, ending.outcome, ending.reason);
    else finishRoomStage(room, ending.outcome, ending.reason);
    return;
  }
  const stageLimit = ({ 1: 8, 2: 14, 3: 20 })[room.round];
  if (stageLimit && game.stageMoves >= stageLimit) finishRoomStage(room, 'draw', `${stageLimit}수 종료 · 정비 단계로 이동합니다.`);
}

function finishRoomOnTimeout(room, losingSide) {
  const game = room.game;
  if (!game || game.finished) return;
  game.clocks[losingSide] = 0;
  finishRoomCampaign(room, opposite(losingSide), '시간 초과');
}

function checkRoomTimeouts(now = Date.now()) {
  for (const room of rooms.values()) {
    const game = room.game;
    if (!room.started || !game || game.finished) continue;
    if (now - game.turnStartedAt >= game.clocks[game.side]) finishRoomOnTimeout(room, game.side);
  }
}

function handle(peer, message) {
  if (peer.closed || !message || typeof message !== 'object' || Array.isArray(message) || typeof message.type !== 'string') return;
  if (!allowWindow(peer.messages, 'all', 100, 10000)) return closePeer(peer, 1008);
  const ip = peer.ip;
  if (message.type === 'create') {
    if (!allowWindow(globalBuckets, 'create', 40, 60000)) return sendError(peer, '방 생성 요청이 많습니다. 잠시 후 다시 시도해 주세요.');
    if (!allowWindow(actionBuckets, `create:${ip}`, 5, 60000)) return sendError(peer, '방 생성 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.');
    if (peer.room) return sendError(peer, '이미 방에 참여 중입니다.');
    if (rooms.size >= MAX_ROOMS) return sendError(peer, '현재 생성할 수 있는 방이 가득 찼습니다.');
    const room = createRoom();attachPeerToRoom(peer, room, 'w');rooms.set(room.code, room);
    send(peer, { type: 'created', code: room.code, side: 'w' });return;
  }
  if (message.type === 'join') {
    if (!allowWindow(globalBuckets, 'join', 240, 60000)) return sendError(peer, '방 참가 요청이 많습니다. 잠시 후 다시 시도해 주세요.');
    if (!allowWindow(actionBuckets, `join:${ip}`, 10, 60000)) return sendError(peer, '방 번호 입력이 너무 많습니다. 잠시 후 다시 시도해 주세요.');
    if (peer.room) return sendError(peer, '이미 방에 참여 중입니다.');
    const code = typeof message.code === 'string' ? message.code : '';
    if (!/^\d{6}$/.test(code)) return sendError(peer, '6자리 방 번호를 입력해 주세요.');
    const room = rooms.get(code);
    if (!room || room.started || room.players.size >= 2) return sendError(peer, '방에 참가할 수 없습니다. 방 번호를 확인해 주세요.');
    const side = room.players.has('w') ? 'b' : 'w';attachPeerToRoom(peer, room, side);
    if (!room.owner && side === 'w') room.owner = peer;
    send(peer, { type: 'joined', code, side });sendRoom(room, { type: 'peer-joined' }, peer);return;
  }
  const room = peer.room;
  if (!room || room.players.get(peer.side) !== peer) return sendError(peer, '먼저 방을 만들거나 입장하세요.');
  room.lastActivity = Date.now();
  if (message.type === 'draw-offer') {
    if (Object.keys(message).some(key => key !== 'type') || room.phase !== 'battle' || !room.game || room.game.finished || room.game.pendingExtra) return sendError(peer, '지금은 무승부를 제안할 수 없습니다.');
    if (room.drawOffer) return sendError(peer, '이미 무승부 요청이 진행 중입니다.');
    room.drawOffer = { from: peer.side, at: Date.now() };
    send(peer, { type: 'draw-offer-sent' });
    send(room.players.get(opposite(peer.side)), { type: 'draw-request', from: peer.side });
    return;
  }
  if (message.type === 'draw-response') {
    if (Object.keys(message).some(key => !['type','accept'].includes(key)) || typeof message.accept !== 'boolean' || !room.drawOffer || room.drawOffer.from === peer.side || room.phase !== 'battle') return sendError(peer, '응답할 무승부 요청이 없습니다.');
    const offerer=room.players.get(room.drawOffer.from);room.drawOffer=null;
    if(message.accept){finishRoomCampaign(room,'draw','무승부 합의');return;}
    send(offerer,{type:'draw-declined'});send(peer,{type:'draw-response-sent',accept:false});return;
  }
  if (message.type === 'idol-finish') {
    const game=room.game;
    if (Object.keys(message).some(key=>key!=='type') || room.phase!=='battle' || !game || game.finished || peer.side!==game.side || game.pendingExtra?.side!==peer.side || !game.pendingExtra?.extraIds?.length) return sendError(peer,'마칠 아이돌 추가 이동이 없습니다.');
    const now=Date.now(),elapsed=Math.max(0,now-game.turnStartedAt);game.clocks[peer.side]=Math.max(0,game.clocks[peer.side]-elapsed);
    if(game.clocks[peer.side]<=0)return finishRoomOnTimeout(room,peer.side);
    game.pendingExtra=null;game.side=opposite(peer.side);game.turnStartedAt=now;
    if(peer.side==='b')game.stageMoves=(game.stageMoves||0)+1;
    for(const piece of game.board.flat())if(piece?.fusionProtected&&piece.color!==peer.side){piece.fusionProtected=false;delete piece.fusionProtectionOwner;}
    const traitWinner=roomEndSideTurn(game,peer.side),key=positionKey(game);game.repetitions.set(key,(game.repetitions.get(key)||0)+1);
    sendRoom(room,{type:'idol-finish',side:peer.side,nextSide:game.side,clocks:{...game.clocks}});
    if(traitWinner){finishRoomCampaign(room,traitWinner,'진정한 왕이 15턴을 생존했습니다.');return;}
    const ending=gameResult(game,room.round>=4);if(ending){if(ending.reason==='킹이 직접 잡혔습니다.')finishRoomCampaign(room,ending.outcome,ending.reason);else finishRoomStage(room,ending.outcome,ending.reason);return;}
    const stageLimit=({1:8,2:14,3:20})[room.round];if(stageLimit&&game.stageMoves>=stageLimit)finishRoomStage(room,'draw',`${stageLimit}수 종료 · 정비 단계로 이동합니다.`);
    return;
  }
  if (message.type === 'begin') {
    if (peer !== room.owner) return sendError(peer, '방 생성자만 게임을 시작할 수 있습니다.');
    if (room.phase !== 'lobby' || room.round !== 1) return sendError(peer, '새 방의 첫 대국에서만 시작할 수 있습니다.');
    if (room.players.size !== 2) return sendError(peer, '참가자 2명이 모두 입장해야 시작할 수 있습니다.');
    if (!startRoom(room)) return sendError(peer, '게임을 시작할 수 없습니다.');
    return;
  }
  if (message.type === 'ready') {
    if (room.players.size !== 2) return sendError(peer, '상대가 입장할 때까지 기다려 주세요.');
    if (room.phase !== 'prep' || room.round >= 4) return sendError(peer, '정비 단계가 아닙니다.');
    if (room.ready[peer.side]) return sendError(peer, '이미 정비를 제출했습니다. 상대가 준비를 마칠 때까지 기다려 주세요.');
    const prep = validateRoomPrep(message.setup,room,peer.side);
    if (!prep) return sendError(peer, '배치, 킹, 레벨 또는 필드 코스트가 올바르지 않습니다.');
    room.revolution[peer.side]=prep.revolutionActive;
    room.preps ||= {};
    room.preps[peer.side] = prep;
    room.ready[peer.side] = true;
    send(room.players.get(opposite(peer.side)), { type: 'peer-ready' });
    if (room.ready.w && room.ready.b) {
      room.round++;
      if (!startRoom(room)) { room.round--;room.ready = { w: false, b: false };room.preps = {};sendRoom(room, { type: 'prep-error', message: '두 진영의 배치를 합칠 수 없습니다. 다시 정비해 주세요.' }); }
    }
    return;
  }
  if (message.type === 'unready') {
    if (room.started || room.phase !== 'lobby' || peer !== room.owner) return;
    room.ready = { w: false, b: false };sendRoom(room, { type: 'peer-waiting' });return;
  }
  if (message.type === 'select') return;
  if (message.type === 'move') { handleMove(peer, room, message.move);return; }
  if (message.type === 'ability') { handleRoomAbility(peer, room, message);return; }
  if (message.type === 'leave') return closePeer(peer, 1000);
  sendError(peer, '지원하지 않는 요청입니다.');
}

function closePeer(peer, code = 1002) {
  if (peer.closed) return;
  detachPeer(peer);
  if (!peer.socket.destroyed) {
    const payload = Buffer.alloc(2);payload.writeUInt16BE(code);
    peer.socket.end(wsFrame(payload, 8));
  }
}

function originAllowed(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    const host = String(req.headers.host || '').trim().toLowerCase();
    return ['http:', 'https:'].includes(parsed.protocol) && parsed.host.toLowerCase() === host;
  } catch { return false; }
}

server.on('upgrade', (req, socket) => {
  if (req.url !== '/ws' || !originAllowed(req) || !/^websocket$/i.test(req.headers.upgrade || '') || !String(req.headers.connection || '').toLowerCase().split(',').map(x => x.trim()).includes('upgrade') || req.headers['sec-websocket-version'] !== '13') {
    socket.destroy();return;
  }
  const key = req.headers['sec-websocket-key'];
  const ip = requestIp(req), liveForIp = ipConnections.get(ip) || 0;
  if (typeof key !== 'string' || !/^[A-Za-z0-9+/]{22}==$/.test(key) || Buffer.from(key, 'base64').length !== 16 || peers.size >= MAX_CONNECTIONS || liveForIp >= MAX_CONNECTIONS_PER_IP) { socket.destroy();return; }
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  socket.setNoDelay(true);
  const peer = { socket, buffer: Buffer.alloc(0), room: null, side: null, closed: false, ip, messages: new Map(), lastSeen: Date.now(), lastPing: Date.now() };
  ipConnections.set(ip, liveForIp + 1);
  peers.add(peer);
  socket.on('data', chunk => {
    if (peer.closed) return;
    peer.lastSeen = Date.now();peer.buffer = Buffer.concat([peer.buffer, chunk]);
    if (peer.buffer.length > MAX_FRAME_BYTES + 14) return closePeer(peer, 1009);
    while (peer.buffer.length >= 2) {
      const first = peer.buffer[0], second = peer.buffer[1], fin = !!(first & 0x80), rsv = first & 0x70, opcode = first & 0x0f, masked = !!(second & 0x80);
      let length = second & 0x7f, offset = 2;
      if (!fin || rsv || !masked || ![1, 8, 9, 10].includes(opcode)) return closePeer(peer, 1002);
      if (length === 126) { if (peer.buffer.length < 4) return;length = peer.buffer.readUInt16BE(2);offset = 4; }
      else if (length === 127) { if (peer.buffer.length < 10) return;const big = peer.buffer.readBigUInt64BE(2);if (big > BigInt(MAX_FRAME_BYTES)) return closePeer(peer, 1009);length = Number(big);offset = 10; }
      if (length > MAX_FRAME_BYTES || ([8, 9, 10].includes(opcode) && length > 125)) return closePeer(peer, 1009);
      if (peer.buffer.length < offset + 4 + length) return;
      const mask = peer.buffer.subarray(offset, offset + 4);offset += 4;
      const payload = Buffer.from(peer.buffer.subarray(offset, offset + length));
      for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
      peer.buffer = peer.buffer.subarray(offset + length);
      if (opcode === 8) return closePeer(peer, 1000);
      if (opcode === 9) { peer.socket.write(wsFrame(payload, 10));continue; }
      if (opcode === 10) continue;
      try {
        const text = new TextDecoder('utf-8', { fatal: true }).decode(payload);
        handle(peer, JSON.parse(text));
      } catch { sendError(peer, '요청을 읽을 수 없습니다.'); }
      if (peer.closed) return;
    }
  });
  socket.on('close', () => detachPeer(peer));
  socket.on('error', () => detachPeer(peer));
});

const roomClockTicker = setInterval(checkRoomTimeouts, 250);
roomClockTicker.unref();

const sweeper = setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) if (now - room.lastActivity > ROOM_IDLE_MS) {
    sendRoom(room, { type: 'peer-left' });
    for (const peer of room.players.values()) { peer.room = null;peer.side = null; }
    room.players.clear();rooms.delete(code);
  }
  for (const [key, bucket] of actionBuckets) if (now - bucket.start > 10 * 60 * 1000) actionBuckets.delete(key);
  for (const [key, bucket] of globalBuckets) if (now - bucket.start > 10 * 60 * 1000) globalBuckets.delete(key);
}, 60 * 1000);
sweeper.unref();

const heartbeat = setInterval(() => {
  const now = Date.now();
  for (const peer of peers) {
    if (now - peer.lastSeen > 90 * 1000) { closePeer(peer, 1001);continue; }
    if (now - peer.lastPing > 25 * 1000 && !peer.socket.destroyed) {
      peer.lastPing = now;peer.socket.write(wsFrame(Buffer.alloc(0), 9));
    }
  }
}, 25 * 1000);
heartbeat.unref();

server.listen(PORT, '0.0.0.0', () => console.log(`Chess room server listening on port ${PORT}`));

// Fusion bishops activate when their pair first comes within one square after
// a game starts. Their moves are generated and applied as one server-checked
// action; the follower is protected until the opponent finishes a move.
function roomFusionPair(board,piece){
  if(!piece||piece.kind!=='b'||piece.ability!=='fusion')return null;
  const others=board.flat().filter(unit=>unit&&unit.id!==piece.id&&unit.color===piece.color&&unit.kind==='b'&&unit.ability==='fusion');
  const adjacent=others.find(unit=>Math.max(Math.abs(unit.x-piece.x),Math.abs(unit.y-piece.y))===1);
  if(adjacent){piece.fusionActive=true;adjacent.fusionActive=true;return adjacent;}
  if(piece.fusionActive)return others.find(unit=>unit.fusionActive)||null;
  return null;
}
function roomFusionLineClear(board,fromX,fromY,toX,toY,ignoredIds=new Set()){
  const dx=toX-fromX,dy=toY-fromY;if(!dx||Math.abs(dx)!==Math.abs(dy))return false;
  const sx=Math.sign(dx),sy=Math.sign(dy),distance=Math.abs(dx);
  for(let step=1;step<distance;step++){const blocker=board[fromY+sy*step]?.[fromX+sx*step];if(blocker&&!ignoredIds.has(blocker.id))return false;}
  return true;
}
const roomPseudoMovesBeforeFusion= pseudoMoves;
pseudoMoves=function(state,color){
  const board=state.board,units=board.flat().filter(Boolean);
  for(const piece of units.filter(unit=>unit.kind==='b'&&unit.ability==='fusion'))roomFusionPair(board,piece);
  const generated=roomPseudoMovesBeforeFusion(state,color);
  return generated.flatMap(move=>{
    const piece=board[move.fy]?.[move.fx];if(piece?.kind!=='b'||piece.ability!=='fusion')return[move];
    const partner=roomFusionPair(board,piece);if(!partner)return move.fx!==move.tx&&Math.abs(move.tx-move.fx)===Math.abs(move.ty-move.fy)?[move]:[];
    const dx=move.tx-move.fx,dy=move.ty-move.fy;
    if(!dx||Math.abs(dx)!==Math.abs(dy))return[];
    const partnerTx=partner.x+dx,partnerTy=partner.y+dy;
    if(!inside(partnerTx,partnerTy))return[];
    const probe=cloneBoard(board),mainTarget=probe[move.ty][move.tx];probe[move.fy][move.fx]=null;
    if(mainTarget?.color!==piece.color)probe[move.ty][move.tx]=null;
    if(!roomFusionLineClear(probe,partner.x,partner.y,partnerTx,partnerTy,new Set([piece.id])))return[];
    const followerTarget=probe[partnerTy][partnerTx];if(followerTarget?.color===piece.color||followerTarget?.fusionProtected)return[];
    return[{...move,fusionPartnerId:partner.id,partnerFx:partner.x,partnerFy:partner.y,partnerTx,partnerTy}];
  });
};
const roomApplyChessMoveBeforeFusion=applyChessMove;
applyChessMove=function(state,move){
  const plain={...move};for(const key of ['fusionPartnerId','partnerFx','partnerFy','partnerTx','partnerTy'])delete plain[key];
  const primary=roomApplyChessMoveBeforeFusion(state,plain);if(!move.fusionPartnerId)return primary;
  const partner=primary.board.flat().find(unit=>unit?.id===move.fusionPartnerId);if(!partner)return primary;
  if(partner.x!==move.partnerFx||partner.y!==move.partnerFy)return primary;
  const follower=roomApplyChessMoveBeforeFusion({...state,board:primary.board,ep:primary.ep},{fx:partner.x,fy:partner.y,tx:move.partnerTx,ty:move.partnerTy});
  const surviving= follower.board.flat().find(unit=>unit?.id===move.fusionPartnerId);
  if(surviving){surviving.fusionActive=true;surviving.fusionProtected=true;surviving.fusionProtectionOwner=surviving.color;}
  return{...follower,capture:!!primary.capture||!!follower.capture,pawnMove:!!primary.pawnMove||!!follower.pawnMove};
};
