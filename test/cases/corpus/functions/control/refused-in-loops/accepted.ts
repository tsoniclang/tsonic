function each(f: () => void): void { f(); }
function pick(x: int32): int32 { return x; }
function pick(x: string): int32 { return 0; }
export function run(): int32 { let n: int32 = 0; for (let i: uint32 = 0; i < 3; i += 1) { n += pick(2); } return n; }