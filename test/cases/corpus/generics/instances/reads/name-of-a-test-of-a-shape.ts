type A = { a: int32 };
type B = { b: int32 };
function f<T extends ImplicitlyCopyable>(x: T, y: T): int32 { let p = x; const known = has<A>(p); p = y; let n: int32 = 0; if (known) n += 1; if (has<A>(p)) n += 10; return n; }
export function run(): int32 { const a: A | B = { a: 1 }; const b: A | B = { b: 1 }; return f(a, b); }
export function other(): int32 { const a: A | B = { a: 1 }; const b: A | B = { b: 1 }; return f(b, a); }
export function one(): int32 { const a: A = { a: 1 }; return f(a, a); }