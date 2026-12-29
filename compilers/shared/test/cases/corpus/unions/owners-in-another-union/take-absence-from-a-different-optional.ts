function read(y: owned<string | null>): int32 { return y === null ? 0 : 1; }
function change(x: owned<int32 | null>): int32 { if (x !== null) return x; return read(move(x)); }
export function run(): int32 { return change(null) + change(8); }