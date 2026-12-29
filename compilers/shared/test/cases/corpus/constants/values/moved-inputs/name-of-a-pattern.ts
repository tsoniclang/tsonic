function p(n: uint32): uint32 { return n; }
function take(n: owned<uint32>): void {}
export function run(): uint32 { const [n, k] = [uint32(2), uint32(3)]; take(move(n)); return comptime(p(n)); }