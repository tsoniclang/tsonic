function made(n: int32): int32[] { return [n, n + 1]; }
function show(a: Slice<int32>): string { let s = ""; for (const x of a) { s = `${s}${x},`; } return s; }
export function run(): string { const l = [...made(1), ...made(5)]; return show(l); }