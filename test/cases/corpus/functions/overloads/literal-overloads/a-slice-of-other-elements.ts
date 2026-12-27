function show(xs: Slice<int32>): int32 { return 1; }
function show(xs: Slice<string>): int32 { return 2; }
export function run(): int32 { return show(["a"]) * 10 + show([1]); }