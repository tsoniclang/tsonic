function* numbers(): Sequence<int32> { yield 1; }
function sum(): int32 { let all: int32 = 0; for (const item of numbers()) all = all + item; return all; }
export function run(): int32 { return comptime(sum()); }