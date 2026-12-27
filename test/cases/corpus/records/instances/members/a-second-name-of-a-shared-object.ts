type A = { a: int32 }; type B = { b: int32 }; type C = { c: int32 }; type D = { a: int32, c: int32 };
@reference class Cell<U extends ImplicitlyCopyable> { v: U; constructor(v: U) { this.v = v; } }
function f<T extends ImplicitlyCopyable>(x: Cell<T>, s: Cell<T>, y: T): int32 { if (has<A>(x.v)) { s.v = y; return 1; } return 0; }
export function run(): int32 { const c = new Cell<A | B>({ a: 1 }); return f<A | B>(c, c, { b: 1 }); }