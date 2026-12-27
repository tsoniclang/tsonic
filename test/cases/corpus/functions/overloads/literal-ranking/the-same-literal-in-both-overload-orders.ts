function left(n: int16): int32 { return 1; }
function left(n: int32): int32 { return 2; }
function right(n: int32): int32 { return 3; }
function right(n: int16): int32 { return 4; }
export function run(): int32 { return left(128) * 10 + right(128); }