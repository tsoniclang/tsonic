function f<T extends Copy>(a: T, b: mut<T>): void { b = a; }
function g<T extends Copy>(x: mut<T>): void { f(x, x); }
export function run(): int32 { let n: int32 = 5; g(n); return n; }