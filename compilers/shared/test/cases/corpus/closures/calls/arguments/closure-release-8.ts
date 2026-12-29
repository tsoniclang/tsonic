class Cell { n: int32; constructor(n: int32) { this.n = n; } }
class Own { p: Cell; q: Cell; constructor(p: owned<Cell>, q: owned<Cell>) { this.p = move(p); this.q = move(q); } }
function both(o: Own): int32 { return o.p.n * 10 + o.q.n; }
function make(o: owned<Own>): () => int32 { const left = move((): int32 => both(o)); return move(left); }
export function f(a: int32): int32 { const k = make(new Own(new Cell(a), new Cell(4))); return k() + k(); }