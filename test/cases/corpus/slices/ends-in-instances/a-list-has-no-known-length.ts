function f<N extends comptime<uint32>>(x: int32[]): uint32 { try { return x.slice(N).count; } catch { return 7; } }
export function run(): uint32 { return f<5>([1, 2]); }