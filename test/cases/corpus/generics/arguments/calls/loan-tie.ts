function pick(n: int32): int32 { return 1; }
function pick<T extends Plain>(n: mut<T>): int32 { return 2; }
function edit(n: mut<int32>): mut<int32, n> { return n; }
export function main(): void { let n: int32 = 1; const result = pick(edit(n)); }
