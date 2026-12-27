function choose<U>(x: U): int32 { return 1; }
function choose(x: int32): int32 { return 2; }
export function run(): int32 { return choose(int32(7)); }