class K { n: int32; m: int32; constructor() { this.n = 1; this.m = 2; } }
export function run(): int32 { let xs: K[] = [new K()]; let p: mut<int32> = xs[0].n; xs[0].m = 7; p = 5; return xs[0].n; }