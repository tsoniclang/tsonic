function choose<T extends Copyable>(x: T, y: T): origins<T, x> { return copy(x); }
export function run(a: int32, b: int32): int32 { return choose(a, b); }