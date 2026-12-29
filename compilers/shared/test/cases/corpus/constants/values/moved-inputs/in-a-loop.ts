function p(n: uint32): uint32 { return n; }
function take(n: owned<uint32>): void {}
export function run(): uint32 { const n: uint32 = 2; let s: uint32 = 0; while (s < 9) { s += comptime(p(n)); take(move(n)); } return s; }