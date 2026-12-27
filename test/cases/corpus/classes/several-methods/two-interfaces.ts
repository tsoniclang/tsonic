interface Taker<T> { take(item: T): int32; }
class A implements Taker<int32>, Taker<string> { take(item: int32): int32 { return 1; } take(item: string): int32 { return 2; } }
function f(t: Taker<int32>): int32 { return t.take(0); }
function g(t: Taker<string>): int32 { return t.take(""); }
export function run(): int32 { const a = new A(); return f(a) * 10 + g(a); }