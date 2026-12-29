function show(xs: (string | null)[]): int32 { return 1; }
function show(xs: int32[] | null): int32 { return 2; }
export function run(): int32 { return show(["a", null]) * 10 + show([4]); }