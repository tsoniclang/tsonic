function choose<T extends Clone>(x: T, y: T): origins<T, x> { return x.clone(); }
export function run(a: int32, b: int32): int32 { return choose(a, b); }