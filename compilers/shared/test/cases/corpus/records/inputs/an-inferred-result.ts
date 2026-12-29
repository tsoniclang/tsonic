function low({ a, b }: { a: int32, b: int32 }) { return a < b ? a : b; }
export function run(): int32 { return low({ a: 9, b: 8 }); }