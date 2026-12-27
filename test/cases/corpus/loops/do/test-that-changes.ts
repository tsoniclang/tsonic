function less(n: mut<int32>): boolean { n -= 1; return n > 0; }
export function run(): int32 { let n: int32 = 4; let rounds: int32 = 0; do { rounds += 1; } while (less(n)); return rounds; }