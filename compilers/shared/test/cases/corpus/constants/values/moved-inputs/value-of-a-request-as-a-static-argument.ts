function p(n: uint32): uint32 { return n; }
function q<N extends comptime<uint32>>(): uint32 { return N; }
function take(n: owned<uint32>): void {}
export function run(): uint32 { const n: uint32 = comptime(p(2)); take(move(n)); return comptime(q<n>()); }