interface Taker<T> { take(item: T): int32; }
class A<T> implements Taker<T[]> { take(item: T): int32 { return 1; } take(item: T[]): int32 { return 2; } }
function f(t: Taker<int32[]>): int32 { return t.take([]); }
export function run(): int32 { return f(new A<int32>()); }