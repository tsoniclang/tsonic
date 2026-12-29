function take(n: owned<uint32>): void {}
export function run(): uint32 { const n: uint32 = 2; take(move(n)); return comptime(n); }