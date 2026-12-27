class A { n: int32; constructor(n: int32) { this.n = n; } }
export function run(): uint32 { let a: A[] = []; const l = [...move(a)]; return a.count; }