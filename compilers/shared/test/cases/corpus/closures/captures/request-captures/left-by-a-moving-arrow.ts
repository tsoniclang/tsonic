function p(n: uint32): uint32 { return n; }
function take(n: owned<uint32>): void {}
export function run(): uint32 { const n: uint32 = 2; const f = move((): uint32 => comptime(p(n))); take(move(n)); return f(); }