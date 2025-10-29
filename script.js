(() => {
  const boardEl = document.getElementById('chessboard');
  const statusEl = document.getElementById('status');
  const resetBtn = document.getElementById('resetBtn');
  const UNICODE = {
    p: { w: '\u2659', b: '\u265F' },
    r: { w: '\u2656', b: '\u265C' },
    n: { w: '\u2658', b: '\u265E' },
    b: { w: '\u2657', b: '\u265D' },
    q: { w: '\u2655', b: '\u265B' },
    k: { w: '\u2654', b: '\u265A' }
  };
  let board = createEmptyBoard(); 
  let turn = 'w'; 
  let selected = null; 
  let legalMovesCache = []; 
  let lastMove = null; 
  let enPassantTarget = null; 
  let halfmoveClock = 0; 
  let fullmoveNumber = 1;
  let castling = {
    w: { kingMoved: false, rookA: false, rookH: false },
    b: { kingMoved: false, rookA: false, rookH: false }
  };
  let squares = []; 
  function createEmptyBoard() {
    return Array.from({length:8}, () => Array(8).fill(null));
  }
  function coordToAlgebraic(r,c){
    const file = String.fromCharCode('a'.charCodeAt(0) + c);
    const rank = 8 - r;
    return file + rank;
  }
  function isInBoard(r,c){ return r>=0 && r<8 && c>=0 && c<8; }

  function piece(type, color){
    return { type, color, hasMoved: false };
  }
  function resetGame(){
    board = createEmptyBoard();
    board[0] = [
      piece('r','b'), piece('n','b'), piece('b','b'), piece('q','b'),
      piece('k','b'), piece('b','b'), piece('n','b'), piece('r','b')
    ];
    for(let c=0;c<8;c++) board[1][c] = piece('p','b');
    for(let r=2;r<=5;r++) for(let c=0;c<8;c++) board[r][c] = null;
    for(let c=0;c<8;c++) board[6][c] = piece('p','w');
    board[7] = [
      piece('r','w'), piece('n','w'), piece('b','w'), piece('q','w'),
      piece('k','w'), piece('b','w'), piece('n','w'), piece('r','w')
    ];
    turn = 'w';
    selected = null;
    legalMovesCache = [];
    lastMove = null;
    enPassantTarget = null;
    halfmoveClock = 0;
    fullmoveNumber = 1;
    castling = {
      w: { kingMoved: false, rookA: false, rookH: false },
      b: { kingMoved: false, rookA: false, rookH: false }
    };
    render();
    updateStatus();
  }
  function buildBoardDom(){
    boardEl.innerHTML = '';
    squares = [];
    for(let r=0;r<8;r++){
      for(let c=0;c<8;c++){
        const sq = document.createElement('div');
        sq.classList.add('square');
        sq.dataset.r = r;
        sq.dataset.c = c;
        if ((r + c) % 2 === 0) sq.classList.add('black'); else sq.classList.add('white');
        const coord = document.createElement('span');
        coord.classList.add('coord');
        coord.textContent = coordToAlgebraic(r,c);
        sq.appendChild(coord);
        sq.addEventListener('click', () => onSquareClick(r,c));
        boardEl.appendChild(sq);
        squares.push(sq);
      }
    }
  }
  function render(){
    for(let r=0;r<8;r++){
      for(let c=0;c<8;c++){
        const sq = squares[r*8 + c];
        sq.classList.remove('selected','legal','last-move','check-king');
        const prevPiece = sq.querySelector('.piece');
        if(prevPiece) prevPiece.remove();
        const p = board[r][c];
        if(p){
          const pspan = document.createElement('div');
          pspan.className = 'piece';
          pspan.style.pointerEvents = 'none';
          pspan.textContent = UNICODE[p.type][p.color];
          sq.insertBefore(pspan, sq.firstChild);
        }
      }
    }
    if(lastMove){
      const fromSq = squares[lastMove.from.r*8 + lastMove.from.c];
      const toSq = squares[lastMove.to.r*8 + lastMove.to.c];
      fromSq.classList.add('last-move');
      toSq.classList.add('last-move');
    }
    const inCheckColor = checkColorInCheck();
    if(inCheckColor){
      const kingPos = findKing(inCheckColor);
      if(kingPos) squares[kingPos.r*8 + kingPos.c].classList.add('check-king');
    }
  }
  function updateStatus(msg){
    if(msg){
      statusEl.textContent = msg;
      return;
    }
    const player = turn === 'w' ? 'White' : 'Black';
    const inCheckColor = checkColorInCheck();
    if(inCheckColor === turn){
      statusEl.textContent = `${player} to move — you are in check`;
    } else {
      statusEl.textContent = `${player} to move`;
    }
  }
  function findKing(color){
    for(let r=0;r<8;r++) for(let c=0;c<8;c++){
      const p = board[r][c];
      if(p && p.type === 'k' && p.color === color) return {r,c};
    }
    return null;
  }
  function onSquareClick(r,c){
    const p = board[r][c];
    if(!selected){
      if(p && p.color === turn){
        selectSquare(r,c);
      } else {
      }
    } else {
      if(selected.r === r && selected.c === c){
        clearSelection();
        return;
      }
      const isLegal = legalMovesCache.some(m => m.r === r && m.c === c);
      if(isLegal){
        doMove(selected, {r,c});
        clearSelection();
      } else {
        if(p && p.color === turn){
          selectSquare(r,c);
        } else {
        }
      }
    }
  }
  function clearSelection(){
    selected = null;
    legalMovesCache = [];
    squares.forEach(sq => { sq.classList.remove('selected','legal'); });
  }
  function selectSquare(r,c){
    clearSelection();
    selected = {r,c};
    const sq = squares[r*8 + c];
    sq.classList.add('selected');
    legalMovesCache = computeLegalMoves(r,c);
    legalMovesCache.forEach(m => {
      squares[m.r*8 + m.c].classList.add('legal');
    });
  }
  function doMove(from, to){
    const moving = board[from.r][from.c];
    if(!moving) return;
    const backup = {
      boardFrom: board[from.r][from.c],
      boardTo: board[to.r][to.c],
      enPassantTarget: enPassantTarget ? {...enPassantTarget} : null,
      castling: JSON.parse(JSON.stringify(castling)),
      lastMove: lastMove ? {...lastMove} : null,
      halfmoveClock, fullmoveNumber
    };
    let captured = null;
    if(moving.type === 'p' && enPassantTarget && to.r === enPassantTarget.r && to.c === enPassantTarget.c){
      const capRow = (moving.color === 'w') ? to.r + 1 : to.r - 1;
      captured = board[capRow][to.c];
      board[capRow][to.c] = null;
    } else {
      captured = board[to.r][to.c];
    }
    board[to.r][to.c] = moving;
    board[from.r][from.c] = null;
    if(!moving.hasMoved) moving.hasMoved = true;
    if(moving.type === 'k'){
      castling[moving.color].kingMoved = true;
      if(Math.abs(to.c - from.c) === 2){
        if(to.c === 6){ 
          const rookFromC = 7, rookToC = 5;
          const rr = from.r;
          board[rr][rookToC] = board[rr][rookFromC];
          board[rr][rookFromC] = null;
          if(board[rr][rookToC]) board[rr][rookToC].hasMoved = true;
        } else if(to.c === 2){ 
          const rookFromC = 0, rookToC = 3;
          const rr = from.r;
          board[rr][rookToC] = board[rr][rookFromC];
          board[rr][rookFromC] = null;
          if(board[rr][rookToC]) board[rr][rookToC].hasMoved = true;
        }
      }
    }
    if(moving.type === 'r'){
      if(moving.color === 'w'){
        if(from.r === 7 && from.c === 0) castling.w.rookA = true;
        if(from.r === 7 && from.c === 7) castling.w.rookH = true;
      } else {
        if(from.r === 0 && from.c === 0) castling.b.rookA = true;
        if(from.r === 0 && from.c === 7) castling.b.rookH = true;
      }
    }
    if(captured && captured.type === 'r'){
      if(captured.color === 'w'){
        if(to.r === 7 && to.c === 0) castling.w.rookA = true;
        if(to.r === 7 && to.c === 7) castling.w.rookH = true;
      } else {
        if(to.r === 0 && to.c === 0) castling.b.rookA = true;
        if(to.r === 0 && to.c === 7) castling.b.rookH = true;
      }
    }
    if(moving.type === 'p' && Math.abs(to.r - from.r) === 2){
      const passedR = (from.r + to.r) / 2;
      enPassantTarget = { r: passedR, c: from.c };
    } else {
      enPassantTarget = null;
    }
    if(moving.type === 'p' && (to.r === 0 || to.r === 7)){
      let choice = prompt("Pawn promotion! Enter 'q' for queen, 'r' rook, 'b' bishop, 'n' knight. Default: q", "q");
      if(!choice) choice = 'q';
      choice = choice.toLowerCase();
      if(!['q','r','b','n'].includes(choice)) choice = 'q';
      moving.type = choice;
    }
    lastMove = { from: {...from}, to: {...to}, piece: moving, captured };
    if(moving.type === 'p' || captured) halfmoveClock = 0; else halfmoveClock++;
    if(turn === 'b') fullmoveNumber++;
    if(isColorInCheck(moving.color)){
      board[from.r][from.c] = backup.boardFrom;
      board[to.r][to.c] = backup.boardTo;
      enPassantTarget = backup.enPassantTarget;
      castling = backup.castling;
      lastMove = backup.lastMove;
      halfmoveClock = backup.halfmoveClock;
      fullmoveNumber = backup.fullmoveNumber;
      alert('Illegal move: cannot leave your king in check.');
      render();
      return;
    }
    turn = (turn === 'w') ? 'b' : 'w';
    const opponent = turn;
    const opponentHasMoves = anyLegalMoves(opponent);
    if(!opponentHasMoves){
      if(isColorInCheck(opponent)){
        updateStatus();
        render();
        setTimeout(() => alert((opponent === 'w' ? 'White' : 'Black') + ' is checkmated. ' + (moving.color === 'w' ? 'White' : 'Black') + ' wins!'), 50);
        updateStatus((turn === 'w' ? 'White' : 'Black') + ' is checkmated');
        return;
      } else {
        updateStatus('Stalemate — draw');
        render();
        setTimeout(() => alert('Stalemate — draw'), 50);
        return;
      }
    }
    render();
    updateStatus();
  }
  function computeLegalMoves(r,c){
    const p = board[r][c];
    if(!p) return [];
    const raw = generateMoves(r,c,p);
    const legal = [];
    for(const mv of raw){
      const copy = deepCopyBoard(board);
      const moving = copy[r][c];
      let capturedSquare = null;
      if(moving.type === 'p' && enPassantTarget && mv.r === enPassantTarget.r && mv.c === enPassantTarget.c && !copy[mv.r][mv.c]){
        const capRow = (moving.color === 'w') ? mv.r + 1 : mv.r - 1;
        capturedSquare = {r:capRow, c:mv.c, piece: copy[capRow][mv.c]};
        copy[capRow][mv.c] = null;
      } else {
        capturedSquare = {r:mv.r, c:mv.c, piece: copy[mv.r][mv.c]};
      }
      copy[mv.r][mv.c] = moving;
      copy[r][c] = null;
      if(moving.type === 'k' && Math.abs(mv.c - c) === 2){
        if(mv.c === 6){
          copy[r][5] = copy[r][7];
          copy[r][7] = null;
        } else if(mv.c === 2){
          copy[r][3] = copy[r][0];
          copy[r][0] = null;
        }
      }
      let savedType = moving.type;
      if(moving.type === 'p' && (mv.r === 0 || mv.r === 7)){
        moving.type = 'q';
      }
      const inCheck = isColorInCheckOnBoard(copy, p.color);
      moving.type = savedType;
      if(!inCheck) legal.push(mv);
    }
    return legal;
  }
  function generateMoves(r,c,p){
    const moves = [];
    const color = p.color;
    const dir = (color === 'w') ? -1 : 1;
    if(p.type === 'p'){
      const r1 = r + dir;
      if(isInBoard(r1,c) && !board[r1][c]){
        moves.push({r:r1,c});
        const startRow = (color==='w') ? 6 : 1;
        const r2 = r + 2*dir;
        if(r === startRow && !board[r2][c]) moves.push({r:r2,c});
      }
      for(const dc of [-1,1]){
        const rc = r + dir, cc = c + dc;
        if(isInBoard(rc,cc)){
          const target = board[rc][cc];
          if(target && target.color !== color) moves.push({r:rc,c:cc});
        }
      }
      if(enPassantTarget){
        if(Math.abs(enPassantTarget.c - c) === 1 && enPassantTarget.r === r + dir){
          moves.push({r: enPassantTarget.r, c: enPassantTarget.c});
        }
      }
    }
    if(p.type === 'n'){
      const steps = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
      for(const s of steps){
        const rr = r + s[0], cc = c + s[1];
        if(!isInBoard(rr,cc)) continue;
        const t = board[rr][cc];
        if(!t || t.color !== color) moves.push({r:rr,c:cc});
      }
    }
    if(p.type === 'b' || p.type === 'q' || p.type === 'r'){
      const directions = [];
      if(p.type === 'b' || p.type === 'q'){
        directions.push([-1,-1],[-1,1],[1,-1],[1,1]);
      }
      if(p.type === 'r' || p.type === 'q'){
        directions.push([-1,0],[1,0],[0,-1],[0,1]);
      }
      for(const d of directions){
        let rr = r + d[0], cc = c + d[1];
        while(isInBoard(rr,cc)){
          const t = board[rr][cc];
          if(!t) {
            moves.push({r:rr,c:cc});
          } else {
            if(t.color !== color) moves.push({r:rr,c:cc});
            break;
          }
          rr += d[0]; cc += d[1];
        }
      }
    }

    if(p.type === 'k'){
      for(let dr=-1;dr<=1;dr++) for(let dc=-1;dc<=1;dc++){
        if(dr===0 && dc===0) continue;
        const rr = r+dr, cc = c+dc;
        if(isInBoard(rr,cc)){
          const t = board[rr][cc];
          if(!t || t.color !== color) moves.push({r:rr,c:cc});
        }
      }
      if(!p.hasMoved && !isColorInCheck(color)){
        const row = r;
        if(board[row][c+1] === null && board[row][c+2] === null){
          const rook = board[row][7];
          if(rook && rook.type === 'r' && rook.color === color && !rook.hasMoved){
            const pass1 = {r:row, c:c+1}, pass2 = {r:row, c:c+2};
            if(!isSquareAttacked(pass1.r,pass1.c, color) && !isSquareAttacked(pass2.r,pass2.c, color)){
              moves.push({r:row,c:c+2});
            }
          }
        }
        if(board[row][c-1] === null && board[row][c-2] === null && board[row][c-3] === null){
          const rook = board[row][0];
          if(rook && rook.type === 'r' && rook.color === color && !rook.hasMoved){
            const pass1 = {r:row, c:c-1}, pass2 = {r:row, c:c-2};
            if(!isSquareAttacked(pass1.r,pass1.c, color) && !isSquareAttacked(pass2.r,pass2.c, color)){
              moves.push({r:row,c:c-2});
            }
          }
        }
      }
    }
    return moves;
  }
  function deepCopyBoard(b){
    const nb = Array.from({length:8}, () => Array(8).fill(null));
    for(let r=0;r<8;r++) for(let c=0;c<8;c++){
      const p = b[r][c];
      if(p) nb[r][c] = { type: p.type, color: p.color, hasMoved: p.hasMoved };
    }
    return nb;
  }
  function isColorInCheck(color){
    return isColorInCheckOnBoard(board, color);
  }
  function isColorInCheckOnBoard(bd, color){
    const kingPos = (() => {
      for(let r=0;r<8;r++) for(let c=0;c<8;c++){
        const p = bd[r][c];
        if(p && p.type === 'k' && p.color === color) return {r,c};
      }
      return null;
    })();
    if(!kingPos) return false; 
    return isSquareAttackedOnBoard(bd, kingPos.r, kingPos.c, color);
  }
  function checkColorInCheck(){
    if(isColorInCheck('w')) return 'w';
    if(isColorInCheck('b')) return 'b';
    return null;
  }
  function isSquareAttacked(r,c,color){
    return isSquareAttackedOnBoard(board, r, c, color);
  }
  function isSquareAttackedOnBoard(bd, r, c, color){
    const enemy = (color === 'w') ? 'b' : 'w';
    const pawnDir = (enemy === 'w') ? -1 : 1;
    for(const dc of [-1,1]){
      const rr = r + pawnDir, cc = c + dc;
      if(isInBoard(rr,cc)){
        const p = bd[rr][cc];
        if(p && p.type === 'p' && p.color === enemy) return true;
      }
    }
    const knightMoves = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
    for(const m of knightMoves){
      const rr = r + m[0], cc = c + m[1];
      if(isInBoard(rr,cc)){
        const p = bd[rr][cc];
        if(p && p.type === 'n' && p.color === enemy) return true;
      }
    }
    const diagDirs = [[-1,-1],[-1,1],[1,-1],[1,1]];
    for(const d of diagDirs){
      let rr = r + d[0], cc = c + d[1];
      while(isInBoard(rr,cc)){
        const p = bd[rr][cc];
        if(p){
          if(p.color === enemy && (p.type === 'b' || p.type === 'q')) return true;
          break;
        }
        rr += d[0]; cc += d[1];
      }
    }
    const orthoDirs = [[-1,0],[1,0],[0,-1],[0,1]];
    for(const d of orthoDirs){
      let rr = r + d[0], cc = c + d[1];
      while(isInBoard(rr,cc)){
        const p = bd[rr][cc];
        if(p){
          if(p.color === enemy && (p.type === 'r' || p.type === 'q')) return true;
          break;
        }
        rr += d[0]; cc += d[1];
      }
    }
    for(let dr=-1;dr<=1;dr++) for(let dc=-1;dc<=1;dc++){
      if(dr===0 && dc===0) continue;
      const rr = r+dr, cc = c+dc;
      if(isInBoard(rr,cc)){
        const p = bd[rr][cc];
        if(p && p.type === 'k' && p.color === enemy) return true;
      }
    }
    return false;
  }
  function anyLegalMoves(color){
    for(let r=0;r<8;r++) for(let c=0;c<8;c++){
      const p = board[r][c];
      if(p && p.color === color){
        const moves = computeLegalMoves(r,c);
        if(moves.length > 0) return true;
      }
    }
    return false;
  }
  buildBoardDom();
  resetGame();
  resetBtn.addEventListener('click', ()=> {
    if(confirm('Reset board to starting position?')) resetGame();
  });
  window.chess = {
    board, resetGame, computeLegalMoves, doMove, findKing
  };
})();
