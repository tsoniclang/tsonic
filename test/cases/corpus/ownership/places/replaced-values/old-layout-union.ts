type A = { a: int32 }; type B = { b: int32 };
function f<T extends ImplicitlyCopyable>(all: mut<T[]>, y: T): int32 { if (!has<A>(copy(all[1] ?? all[1]))) return 2; all[1] = y; return 3; }
export function run(): int32 { let p: (A | B)[] = [{ a: 1 }, { a: 2 }]; return f<A | B>(p, { b: 1 }); }