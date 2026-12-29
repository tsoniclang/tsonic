function show<T>(xs: T[], read: (x: T) => int32): int32 { return 1; }
function show<T>(xs: T[], start: int32, read: (x: T) => int32): int32 { return 2; }
export function run(): int32 { return show(["a"], x => 1) * 10 + show([1], 3, x => x); }