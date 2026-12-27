function next(n: mut<int32>): int32 { n += 1; return n; }
export function run(): boolean { let x = 1; return comptime(true || next(x) === 1); }