class M { static readonly rows: int32[] = [1, 2, 3]; }
export function run(): int32 { let sum = 0; for (const row of M.rows) sum += row; return sum; }