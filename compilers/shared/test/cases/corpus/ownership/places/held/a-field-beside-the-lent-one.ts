class K { n: int32; m: int32; constructor() { this.n = 1; this.m = 2; } }
export function run(): int32 { let k = new K(); let p: mut<int32> = k.n; k.m = 7; p = 5; return k.n * 10 + k.m; }