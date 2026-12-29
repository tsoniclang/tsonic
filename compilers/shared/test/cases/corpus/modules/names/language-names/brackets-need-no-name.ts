class Array { n: string; constructor() { this.n = ""; } }
class int32 { n: string; constructor() { this.n = ""; } }
export function run(a: int32[2], b: Array): string { return a[1].n; }