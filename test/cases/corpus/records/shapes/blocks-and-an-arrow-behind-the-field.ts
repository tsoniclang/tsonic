function twice(value: int32): int32 { return value * 2; }
function f<T>(x: T): int32 { let sum: int32 = 1; if (has<{ age: int32 }>(x)) { sum = x.age; for (let i: int32 = 0; i < 3; i += 1) { if (i > 1) sum += twice(i); else sum -= 1; } const add = (n: int32): int32 => n + sum; sum = add(1); } return sum; }
export function run(): int32 { return f(1) * 100 + f({ age: 4 }); }