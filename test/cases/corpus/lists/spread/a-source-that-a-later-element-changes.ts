function grow(a: mut<int32[]>): int32 { a.push(9); a[0] = 8; return 5; }
function show(a: Slice<int32>): string { let s = ""; for (const x of a) { s = `${s}${x},`; } return s; }
export function run(): string { let a: int32[] = [1, 2]; const l = [...a, grow(a), ...a]; return show(l); }