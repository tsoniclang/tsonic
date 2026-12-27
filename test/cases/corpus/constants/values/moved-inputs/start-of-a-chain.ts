function p(n: uint32): uint32 { return n; }
function take(n: owned<uint32>): void {}
export function run(): uint32 { const n: uint32 = comptime(p(2)); const k: uint32 = comptime(p(n)); take(move(n)); return comptime(p(k)); }