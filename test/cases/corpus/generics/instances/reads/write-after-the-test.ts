type A = { a: int32 };
function other<T>(x: owned<T>): T | null { return move(x); }
function f<T extends ImplicitlyCopyable>(y: T): int32 { let x: T | null = null; const known = x === null; x = other(y); let n: int32 = 0; if (known) n += 1; if (x === null) n += 10; if (x !== null) n += 100; return n; }
export function run(): int32 { return f(5); }
export function record(): int32 { const v: A = { a: 1 }; return f(v); }