function p(n: uint32): uint32 { return n; }
function take(n: owned<uint32>): void {}
export function run(): uint32 { const n: uint32 = 2; if (p(n) === 3) { take(move(n)); return 1; } return comptime(p(n)); }