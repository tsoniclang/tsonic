export interface I<T> { get(a: T): int32; }
export type Box = I<int32>;
class A implements I<int32> { get(a: int32): int32 { return a + 1; } }
export function run(x: int32): int32 { const a: Box = new A(); return a.get(x); }