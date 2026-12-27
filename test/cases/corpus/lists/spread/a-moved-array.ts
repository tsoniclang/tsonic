class A { n: int32; constructor(n: int32) { this.n = n; } }
export function run(): int32 { const a = [new A(1), new A(2)]; const l = [...move(a)]; return l[0].n * 10 + l[1].n; }