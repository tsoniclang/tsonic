function read(): int32 { const a = { b: 3 }; return (null ?? a).b; }
export function run(): int32 { return comptime(read()) * 10 + read(); }