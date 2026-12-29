function show(xs: int32[][]): int32 { return 1; }
function show(xs: string[][]): int32 { return 2; }
export function run(): int32 { return show([[1], [], [2, 3]]) * 10 + show([[], ["a"]]); }