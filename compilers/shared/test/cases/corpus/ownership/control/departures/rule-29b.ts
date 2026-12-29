function next(n: mut<int32>): uint32 { n = n * 10 + 1; return 0; }
function make(n: mut<int32>): int32 { n = n * 10 + 2; return 7; }
export function run(): int32 { let n: int32 = 0; let xs: int32[] = [1]; const i = next(n); const old = replace(xs[i], make(n)); return n * 100 + old * 10 + xs[0]; }