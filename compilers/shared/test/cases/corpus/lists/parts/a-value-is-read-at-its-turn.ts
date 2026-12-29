function change(n: mut<int32>): int32 { n = 9; return 1; }
export function run(): int32 { let n = 5; const [a, b, c] = [n, change(n), n]; return a * 100 + b * 10 + c; }