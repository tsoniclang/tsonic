function show(xs: (int64 | string)[]): int32 { return 1; }
function show(xs: (int32 | string | null)[]): int32 { return 2; }
export function run(): int32 { return show([1, "a"]); }