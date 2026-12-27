export interface I { i(): int32; }
export interface J { j(): int32; }
class A implements I, J { i(): int32 { return 1; } j(): int32 { return 2; } }
export function f<T extends J & I>(a: T): int32 { return a.i() + a.j(); }
export function run(x: int32): int32 { return f(new A()) + x; }