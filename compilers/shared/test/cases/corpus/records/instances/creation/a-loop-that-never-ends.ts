function f<T>(x: T): int32 { while (!has<{ v: int32 }>(x)) { return 4; } return x.v; }
export function run(): int32 { return f(1) * 10 + f({ v: 2 }); }