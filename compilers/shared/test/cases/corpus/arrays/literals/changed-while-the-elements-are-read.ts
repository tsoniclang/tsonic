function next(n: mut<int32>): int32 { n += 1; return n; }
export function run(): int32 { let n = 0; const a = [next(n), next(n), next(n)]; return a[0] * 100 + a[1] * 10 + a[2]; }