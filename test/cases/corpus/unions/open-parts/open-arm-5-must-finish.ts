function opt<T>(v: owned<T>): T | null { return move(v); }
class V { n: borrow<int32, n>; constructor(n: int32) { this.n = n; } }
function mk<T>(v: owned<T>, x: int32): origins<V | T, x> { return new V(x); }
export function f(): int32 { const k: int32 = 3; const r = mk(true, k); return opt(int32(3)) ?? 0; }
class Ticket { constructor() {} @finish close(this: owned<Ticket>): void {} }
function request(n: int32, v: owned<Ticket>): origins<V | Ticket, n> { return mk<Ticket>(move(v), n); }
