@reference class M<T> { t: T; constructor(t: owned<T>) { this.t = move(t); } }
function f<T>(t: owned<T>): int32 { const m = new M<T>(move(t)); return 1; }
export function g(n: int32): int32 { return f(n); }