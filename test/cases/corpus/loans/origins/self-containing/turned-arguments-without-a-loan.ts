class Turn<T, U, V> { value: T | null; next: Turn<U, V, T>[]; constructor() { this.value = null; this.next = []; } }
class W { all: Turn<int32, string, boolean>[]; constructor() { this.all = []; } }
function pick(a: owned<W>, b: owned<W>, first: boolean): W { if (first) return move(a); return move(b); }
export function run(n: int32): int32 { let a = new W(); let t = new Turn<int32, string, boolean>(); t.value = n; a.all.push(move(t)); return pick(move(a), new W(), true).all[0].value ?? 0; }