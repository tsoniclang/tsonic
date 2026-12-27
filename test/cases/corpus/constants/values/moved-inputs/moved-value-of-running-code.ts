function p(n: uint32): uint32 { return n; }
function take(n: owned<uint32>): void {}
export function run(k: uint32): uint32 { const n: uint32 = k; take(move(n)); return comptime(p(n)); }