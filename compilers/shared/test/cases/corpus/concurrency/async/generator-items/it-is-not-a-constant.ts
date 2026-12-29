async function* rows(): AsyncSequence<int32> { yield 1; }
function open(): int32 { const all = rows(); return 1; }
export function run(): int32 { return comptime(open()); }