function p(n: uint32): uint32 { return n; }
function take(n: owned<uint32>): void {}
export function run(b: boolean): uint32 { const n: uint32 = 2; if (b) { take(move(n)); } const f = (): uint32 => comptime(p(n)); return f(); }