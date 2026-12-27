function choose<U>(x: U): int32 { return 1; }
function choose(x: int32): int32 { return 2; }
function f<T extends int32 | float64>(x: T): int32 { return choose(x); }
function g<T extends int32 | int8>(x: T): int32 { return choose(x); }
export function run(): int32[] { return [f<int32>(7), f(7.5), g<int32>(7), choose(7.5)]; }