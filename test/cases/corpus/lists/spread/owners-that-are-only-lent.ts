class A { n: int32; constructor(n: int32) { this.n = n; } }
export function run(a: A[]): uint32 { const l = [...a]; return l.count; }