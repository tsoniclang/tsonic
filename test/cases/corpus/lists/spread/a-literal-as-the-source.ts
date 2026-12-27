function show(a: Slice<int32>): string { let s = ""; for (const x of a) { s = `${s}${x},`; } return s; }
export function run(): string { const l: int32[] = [...[1, 2], 3]; return show(l); }