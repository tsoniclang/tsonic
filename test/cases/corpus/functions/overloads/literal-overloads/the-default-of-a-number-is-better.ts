function show(xs: int64[]): int32 { return 1; }
function show(xs: int32[]): int32 { return 2; }
function show(xs: float64[]): int32 { return 3; }
export function run(): int32 { return show([1, 2]) * 100 + show([1, 2.5]) * 10 + show([1, int64(2)]); }