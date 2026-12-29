function p(n: uint32): uint32 { return n; }
function take(n: owned<uint32>): void {}
export function run(): uint32 { const n: uint32 = 2; const k: uint32 = 5; const f = (): uint32 => comptime(p(n)) + k; take(move(n)); return f(); }