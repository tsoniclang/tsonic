function edit(a: mut<int32>): void { a += 1; }
function editChoice(n: mut<int32 | null>): void { n = null; }
export function run(): void { let n: int32 = 3; editChoice(n); }