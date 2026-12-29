function pick<T extends Plain>(n: mut<T>): int32 { return 2; }
export function main(): void { const v: int32 = 1; const result = pick(v); }
