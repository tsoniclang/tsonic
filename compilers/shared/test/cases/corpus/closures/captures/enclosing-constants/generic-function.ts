function q<N extends comptime<uint32>>(): uint32 { return N; }
function g<T>(t: T): uint32 { const n: uint32 = 2; const f = (): uint32 => q<n>(); return f(); }
export function run(): uint32 { return g<int32>(1) * 10 + g<string>("a"); }