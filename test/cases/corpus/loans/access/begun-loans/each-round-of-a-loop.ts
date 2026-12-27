function flip<T extends ImplicitlyCopyable>(a: mut<T | null>, v: T, set: boolean): void { a = set ? v : null; }
function f<T extends ImplicitlyCopyable>(x: mut<T | null>, v: T): int32 { let n: int32 = 0; for (let i: int32 = 0; i < 4; i += 1) { flip<T>(x, v, x === null); n = n * 10 + (x === null ? 1 : 2); } return n; }
export function run(): int32 { let x: int32 | null = 5; return f<int32>(x, 7); }