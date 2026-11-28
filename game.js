const boardElement = document.querySelector('#board');
const statusTitle = document.querySelector('#status-title');
const statusMessage = document.querySelector('#status-message');
const turnLabel = document.querySelector('#turn-label');
const turnDot = document.querySelector('#turn-dot');
const moveList = document.querySelector('#move-list');
const historyEmpty = document.querySelector('#history-empty');
const moveCount = document.querySelector('#move-count');
const undoButton = document.querySelector('#undo');
const newGameButton = document.querySelector('#new-game');
const promotionModal = document.querySelector('#promotion-modal');
const promotionOptions = document.querySelector('#promotion-options');

const PIECE_SYMBOLS = {
  K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙',
  k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟'
};

const PIECE_NAMES = {
  K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn'
};

const FILES = 'abcdefgh';

const KNIGHT_OFFSETS = [
  { dr: -2, dc: -1 }, { dr: -2, dc: 1 },
  { dr: -1, dc: -2 }, { dr: -1, dc: 2 },
  { dr: 1, dc: -2 }, { dr: 1, dc: 2 },
  { dr: 2, dc: -1 }, { dr: 2, dc: 1 }
];

const ORTHOGONAL_DIRS = [
  { dr: 1, dc: 0 }, { dr: -1, dc: 0 },
  { dr: 0, dc: 1 }, { dr: 0, dc: -1 }
];

const DIAGONAL_DIRS = [
  { dr: 1, dc: 1 }, { dr: 1, dc: -1 },
  { dr: -1, dc: 1 }, { dr: -1, dc: -1 }
];

const ALL_DIRS = [...ORTHOGONAL_DIRS, ...DIAGONAL_DIRS];

let state;

function createInitialBoard() {
  return [
    ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'],
    ['p', 'p', 'p', 'p', 'p', 'p', 'p', 'p'],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    ['P', 'P', 'P', 'P', 'P', 'P', 'P', 'P'],
    ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R']
  ];
}

function resetGame() {
  state = {
    board: createInitialBoard(),
    turn: 'w',
    selected: null,
    legalMoves: [],
    castling: { K: true, Q: true, k: true, q: true },
    enPassant: null,
    history: [],
    moves: [],
    gameOver: false,
    lastMove: null
  };
  render();
}

function createSnapshot() {
  return {
    board: cloneBoard(state.board),
    turn: state.turn,
    castling: { ...state.castling },
    enPassant: state.enPassant ? { ...state.enPassant } : null,
    moves: [...state.moves],
    lastMove: state.lastMove
      ? { from: { ...state.lastMove.from }, to: { ...state.lastMove.to } }
      : null
  };
}

function restoreSnapshot(saved) {
  state.board = cloneBoard(saved.board);
  state.turn = saved.turn;
  state.castling = { ...saved.castling };
  state.enPassant = saved.enPassant ? { ...saved.enPassant } : null;
  state.moves = [...saved.moves];
  state.lastMove = saved.lastMove
    ? { from: { ...saved.lastMove.from }, to: { ...saved.lastMove.to } }
    : null;
  state.selected = null;
  state.legalMoves = [];
  state.gameOver = false;

  checkGameStatus();
  render();
}

function cloneBoard(board) {
  return board.map(row => [...row]);
}

function getPieceColor(piece) {
  if (!piece) return null;
  return piece === piece.toUpperCase() ? 'w' : 'b';
}

function getOppositeColor(color) {
  return color === 'w' ? 'b' : 'w';
}

function isInsideBoard(row, col) {
  return row >= 0 && row < 8 && col >= 0 && col < 8;
}

function getSquareName(row, col) {
  return `${FILES[col]}${8 - row}`;
}

function isSameSquare(sqA, sqB) {
  return Boolean(sqA && sqB && sqA.row === sqB.row && sqA.col === sqB.col);
}

function findKingPosition(board, color) {
  const kingChar = color === 'w' ? 'K' : 'k';
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      if (board[row][col] === kingChar) {
        return { row, col };
      }
    }
  }
  return null;
}

function isSquareAttacked(board, row, col, attackerColor) {
  const enemyPawn = attackerColor === 'w' ? 'P' : 'p';
  const pawnAttackRow = attackerColor === 'w' ? row + 1 : row - 1;
  for (const colOffset of [-1, 1]) {
    const checkCol = col + colOffset;
    if (isInsideBoard(pawnAttackRow, checkCol) && board[pawnAttackRow][checkCol] === enemyPawn) {
      return true;
    }
  }

  const enemyKnight = attackerColor === 'w' ? 'N' : 'n';
  for (const { dr, dc } of KNIGHT_OFFSETS) {
    const checkRow = row + dr;
    const checkCol = col + dc;
    if (isInsideBoard(checkRow, checkCol) && board[checkRow][checkCol] === enemyKnight) {
      return true;
    }
  }

  const enemyKing = attackerColor === 'w' ? 'K' : 'k';
  for (const { dr, dc } of ALL_DIRS) {
    const checkRow = row + dr;
    const checkCol = col + dc;
    if (isInsideBoard(checkRow, checkCol) && board[checkRow][checkCol] === enemyKing) {
      return true;
    }
  }

  const slidingChecks = [
    { dirs: ORTHOGONAL_DIRS, validPieces: ['R', 'Q'] },
    { dirs: DIAGONAL_DIRS, validPieces: ['B', 'Q'] }
  ];

  for (const { dirs, validPieces } of slidingChecks) {
    for (const { dr, dc } of dirs) {
      let checkRow = row + dr;
      let checkCol = col + dc;

      while (isInsideBoard(checkRow, checkCol)) {
        const piece = board[checkRow][checkCol];
        if (piece) {
          if (getPieceColor(piece) === attackerColor && validPieces.includes(piece.toUpperCase())) {
            return true;
          }
          break;
        }
        checkRow += dr;
        checkCol += dc;
      }
    }
  }

  return false;
}

function isKingInCheck(board, color) {
  const kingPos = findKingPosition(board, color);
  if (!kingPos) return true;
  return isSquareAttacked(board, kingPos.row, kingPos.col, getOppositeColor(color));
}

function getPseudoLegalMoves(row, col, board = state.board, includeCastle = true) {
  const piece = board[row][col];
  if (!piece) return [];

  const color = getPieceColor(piece);
  const type = piece.toUpperCase();
  const moves = [];

  const tryAddMove = (toRow, toCol, extra = {}) => {
    if (!isInsideBoard(toRow, toCol)) return false;
    const target = board[toRow][toCol];

    if (!target) {
      moves.push({ from: { row, col }, to: { row: toRow, col: toCol }, ...extra });
      return true;
    }

    if (getPieceColor(target) !== color && target.toUpperCase() !== 'K') {
      moves.push({ from: { row, col }, to: { row: toRow, col: toCol }, ...extra });
    }
    return false;
  };

  if (type === 'P') {
    const dir = color === 'w' ? -1 : 1;
    const startRow = color === 'w' ? 6 : 1;

    if (isInsideBoard(row + dir, col) && !board[row + dir][col]) {
      tryAddMove(row + dir, col);
      if (row === startRow && !board[row + dir * 2][col]) {
        tryAddMove(row + dir * 2, col, { doublePawn: true });
      }
    }

    for (const dCol of [-1, 1]) {
      const targetRow = row + dir;
      const targetCol = col + dCol;
      if (!isInsideBoard(targetRow, targetCol)) continue;

      const targetPiece = board[targetRow][targetCol];
      if (targetPiece && getPieceColor(targetPiece) !== color && targetPiece.toUpperCase() !== 'K') {
        tryAddMove(targetRow, targetCol);
      }

      if (state.enPassant && state.enPassant.row === targetRow && state.enPassant.col === targetCol) {
        tryAddMove(targetRow, targetCol, { enPassant: true });
      }
    }
  } else if (type === 'N') {
    for (const { dr, dc } of KNIGHT_OFFSETS) {
      tryAddMove(row + dr, col + dc);
    }
  } else if (type === 'K') {
    for (const { dr, dc } of ALL_DIRS) {
      tryAddMove(row + dr, col + dc);
    }

    if (includeCastle && !isKingInCheck(board, color)) {
      const homeRow = color === 'w' ? 7 : 0;
      const [kingSideRight, queenSideRight] = color === 'w' ? ['K', 'Q'] : ['k', 'q'];
      const enemy = getOppositeColor(color);

      if (
        state.castling[kingSideRight] &&
        !board[homeRow][5] &&
        !board[homeRow][6] &&
        !isSquareAttacked(board, homeRow, 5, enemy) &&
        !isSquareAttacked(board, homeRow, 6, enemy)
      ) {
        tryAddMove(homeRow, 6, { castle: 'king' });
      }

      if (
        state.castling[queenSideRight] &&
        !board[homeRow][1] &&
        !board[homeRow][2] &&
        !board[homeRow][3] &&
        !isSquareAttacked(board, homeRow, 3, enemy) &&
        !isSquareAttacked(board, homeRow, 2, enemy)
      ) {
        tryAddMove(homeRow, 2, { castle: 'queen' });
      }
    }
  } else {
    const directions = type === 'B' ? DIAGONAL_DIRS : type === 'R' ? ORTHOGONAL_DIRS : ALL_DIRS;
    for (const { dr, dc } of directions) {
      let nextRow = row + dr;
      let nextCol = col + dc;
      while (isInsideBoard(nextRow, nextCol)) {
        if (!tryAddMove(nextRow, nextCol)) break;
        nextRow += dr;
        nextCol += dc;
      }
    }
  }

  return moves;
}

function simulateMove(board, move, promotionType = 'Q') {
  const nextBoard = cloneBoard(board);
  const { row: fromRow, col: fromCol } = move.from;
  const { row: toRow, col: toCol } = move.to;
  const piece = nextBoard[fromRow][fromCol];

  nextBoard[fromRow][fromCol] = null;
  nextBoard[toRow][toCol] = piece;

  if (move.enPassant) {
    const capturedPawnRow = toRow + (getPieceColor(piece) === 'w' ? 1 : -1);
    nextBoard[capturedPawnRow][toCol] = null;
  }

  if (move.castle === 'king') {
    nextBoard[toRow][5] = nextBoard[toRow][7];
    nextBoard[toRow][7] = null;
  } else if (move.castle === 'queen') {
    nextBoard[toRow][3] = nextBoard[toRow][0];
    nextBoard[toRow][0] = null;
  }

  if (piece.toUpperCase() === 'P' && (toRow === 0 || toRow === 7)) {
    nextBoard[toRow][toCol] = getPieceColor(piece) === 'w'
      ? promotionType
      : promotionType.toLowerCase();
  }

  return nextBoard;
}

function getLegalMovesForSquare(row, col) {
  const piece = state.board[row][col];
  if (!piece || getPieceColor(piece) !== state.turn) return [];

  return getPseudoLegalMoves(row, col).filter(move => {
    const resultingBoard = simulateMove(state.board, move);
    return !isKingInCheck(resultingBoard, state.turn);
  });
}

function getAllLegalMoves(color = state.turn) {
const legalMoves = [];
const savedTurn = state.turn;
state.turn = color;
for (let row = 0; row < 8; row++) {
for (let col = 0; col < 8; col++) {
if (state.board[row][col] && getPieceColor(state.board[row][col]) === color) {
legalMoves.push(...getLegalMovesForSquare(row, col));
}
}
}
state.turn = savedTurn;
return legalMoves;
}
function updateCastlingRights(piece, from, to) {
if (piece === 'K') {
state.castling.K = false;
state.castling.Q = false;
}
if (piece === 'k') {
state.castling.k = false;
state.castling.q = false;
}
if (piece === 'R' && from.row === 7 && from.col === 0) state.castling.Q = false;
if (piece === 'R' && from.row === 7 && from.col === 7) state.castling.K = false;
if (piece === 'r' && from.row === 0 && from.col === 0) state.castling.q = false;
if (piece === 'r' && from.row === 0 && from.col === 7) state.castling.k = false;
if (to.row === 7 && to.col === 0) state.castling.Q = false;
if (to.row === 7 && to.col === 7) state.castling.K = false;
if (to.row === 0 && to.col === 0) state.castling.q = false;
if (to.row === 0 && to.col === 7) state.castling.k = false;
}
function formatMoveNotation(move, piece, captured, promotion, givesCheck, givesCheckmate) {
if (move.castle === 'king') {
return givesCheckmate ? 'O-O#' : givesCheck ? 'O-O+' : 'O-O';
}
if (move.castle === 'queen') {
return givesCheckmate ? 'O-O-O#' : givesCheck ? 'O-O-O+' : 'O-O-O';
}
const type = piece.toUpperCase();
const isCapture = Boolean(captured || move.enPassant);
let text = type === 'P' ? (isCapture ? FILES[move.from.col] : '') : type;
if (isCapture) text += 'x';
text += getSquareName(move.to.row, move.to.col);
if (promotion) text += =${promotion};
if (givesCheckmate) text += '#';
else if (givesCheck) text += '+';
return text;
}
function executeMove(move, promotionType = 'Q') {
const { row: fromRow, col: fromCol } = move.from;
const { row: toRow, col: toCol } = move.to;
const piece = state.board[fromRow][fromCol];
const captured = state.board[toRow][toCol];
state.history.push(createSnapshot());
updateCastlingRights(piece, move.from, move.to);
state.board = simulateMove(state.board, move, promotionType);
if (piece.toUpperCase() === 'P' && Math.abs(toRow - fromRow) === 2) {
state.enPassant = { row: (toRow + fromRow) / 2, col: fromCol };
} else {
state.enPassant = null;
}
state.lastMove = { from: { ...move.from }, to: { ...move.to } };
state.turn = getOppositeColor(state.turn);
state.selected = null;
state.legalMoves = [];
const opponentMoves = getAllLegalMoves(state.turn);
const opponentInCheck = isKingInCheck(state.board, state.turn);
const isCheckmate = opponentMoves.length === 0 && opponentInCheck;
const isPromotion = piece.toUpperCase() === 'P' && (toRow === 0 || toRow === 7);
const moveText = formatMoveNotation(
move,
piece,
captured,
isPromotion ? promotionType : null,
opponentInCheck,
isCheckmate
);
state.moves.push(moveText);
checkGameStatus();
render();
}
function checkGameStatus() {
const legalMoves = getAllLegalMoves(state.turn);
const checked = isKingInCheck(state.board, state.turn);
state.gameOver = legalMoves.length === 0;
if (state.gameOver) {
const winner = state.turn === 'w' ? 'Black' : 'White';
statusTitle.textContent = checked
? Checkmate — ${winner} wins
: 'Draw — stalemate';
}
}
function handleSquareClick(row, col) {
if (state.gameOver) return;
const chosenMove = state.legalMoves.find(m => m.to.row === row && m.to.col === col);
if (chosenMove) {
const movingPiece = state.board[chosenMove.from.row][chosenMove.from.col];
if (movingPiece.toUpperCase() === 'P' && (row === 0 || row === 7)) {
openPromotionModal(chosenMove, getPieceColor(movingPiece));
return;
}
executeMove(chosenMove);
return;
}
const clickedPiece = state.board[row][col];
if (clickedPiece && getPieceColor(clickedPiece) === state.turn) {
state.selected = { row, col };
state.legalMoves = getLegalMovesForSquare(row, col);
} else {
state.selected = null;
state.legalMoves = [];
}
render();
}
function render() {
renderBoard();
renderStatus();
renderMoveHistory();
}
function renderBoard() {
boardElement.innerHTML = '';
const checkedKingPos = isKingInCheck(state.board, state.turn)
? findKingPosition(state.board, state.turn)
: null;
for (let row = 0; row < 8; row++) {
for (let col = 0; col < 8; col++) {
const squareBtn = document.createElement('button');
squareBtn.type = 'button';
squareBtn.className = square ${(row + col) % 2 ? 'dark' : 'light'};
squareBtn.setAttribute('role', 'gridcell');
const currentPos = { row, col };
const piece = state.board[row][col];
const pieceDescription = piece
? , ${getPieceColor(piece) === 'w' ? 'white' : 'black'} ${PIECE_NAMES[piece.toUpperCase()]}
: ', empty';
squareBtn.setAttribute('aria-label', ${getSquareName(row, col)}${pieceDescription});
if (state.selected && isSameSquare(state.selected, currentPos)) {
squareBtn.classList.add('selected');
}
if (
state.lastMove &&
(isSameSquare(state.lastMove.from, currentPos) || isSameSquare(state.lastMove.to, currentPos))
) {
squareBtn.classList.add('last-move');
}
if (checkedKingPos && isSameSquare(checkedKingPos, currentPos)) {
squareBtn.classList.add('in-check');
}
const legalMove = state.legalMoves.find(m => m.to.row === row && m.to.col === col);
if (legalMove) {
squareBtn.classList.add('legal-move');
if (piece || legalMove.enPassant) {
squareBtn.classList.add('capture');
}
}
if (piece) {
const pieceSpan = document.createElement('span');
pieceSpan.className = piece ${getPieceColor(piece) === 'w' ? 'white' : 'black'};
pieceSpan.textContent = PIECE_SYMBOLS[piece];
squareBtn.append(pieceSpan);
}
squareBtn.addEventListener('click', () => handleSquareClick(row, col));
boardElement.append(squareBtn);
}
}
}
function renderStatus() {
const checked = isKingInCheck(state.board, state.turn);
const currentSide = state.turn === 'w' ? 'White' : 'Black';
if (!state.gameOver) {
statusTitle.textContent = ${currentSide} to move;
}
if (state.gameOver) {
statusMessage.textContent = checked
? 'The king is in check with no legal moves.'
: 'Neither king is in check, but there are no legal moves.';
} else if (checked) {
statusMessage.textContent = 'Check! The king must escape.';
} else if (state.selected) {
statusMessage.textContent = 'Choose a highlighted square.';
} else {
statusMessage.textContent = 'Select a piece to see its legal moves.';
}
turnLabel.textContent = state.gameOver ? 'Game over' : ${currentSide} to move;
turnDot.className = turn-dot ${state.turn === 'w' ? 'white-dot' : 'black-dot'};
undoButton.disabled = state.history.length === 0;
}
function renderMoveHistory() {
moveCount.textContent = ${state.moves.length} ${state.moves.length === 1 ? 'move' : 'moves'};
historyEmpty.hidden = state.moves.length > 0;
moveList.innerHTML = '';
for (let i = 0; i < state.moves.length; i += 2) {
const row = document.createElement('li');
row.className = 'move-row';
row.innerHTML = <span class="move-number">${i / 2 + 1}.</span> <span>${state.moves[i] || ''}</span> <span>${state.moves[i + 1] || ''}</span>;
moveList.append(row);
}
}
function openPromotionModal(move, color) {
promotionOptions.innerHTML = '';
for (const type of ['Q', 'R', 'B', 'N']) {
const btn = document.createElement('button');
btn.type = 'button';
btn.className = 'promotion-button';
const symbol = PIECE_SYMBOLS[color === 'w' ? type : type.toLowerCase()];
btn.innerHTML = <span class="piece ${color === 'w' ? 'white' : 'black'}">${symbol}</span> <br>${PIECE_NAMES[type]};
btn.addEventListener('click', () => {
promotionModal.hidden = true;
executeMove(move, type);
});
promotionOptions.append(btn);
}
promotionModal.hidden = false;
}
newGameButton.addEventListener('click', resetGame);
undoButton.addEventListener('click', () => {
const previousState = state.history.pop();
if (previousState) restoreSnapshot(previousState);
});
promotionModal.addEventListener('click', event => {
if (event.target === promotionModal) {
promotionModal.hidden = true;
}
});
document.addEventListener('keydown', event => {
if (event.key === 'Escape' && !promotionModal.hidden) {
promotionModal.hidden = true;
}
});
resetGame();
