function first<T extends Copy & Clone>(item: T): T { return item; }
function second<T extends Clone & Copy>(item: T): T { return item; }
export function run(n: int32): int32 { return first(n) * 10 + second(n + 1); }