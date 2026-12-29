function pick(n: int32): int32 { return 1; }
function pick<T extends Plain>(n: mut<T>): int32 { return 2; }
export function run(): int32 { const n: int32 = 1; return pick(n | 2); }
export function main(): void {}
