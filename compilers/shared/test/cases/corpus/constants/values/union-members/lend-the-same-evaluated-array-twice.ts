function blank(): int32[4] { return new int32[4](); }
function read(a: int32[4]): int32 { return a[2]; }
export function run(): int32 { return read(comptime(blank())) + read(comptime(blank())); }