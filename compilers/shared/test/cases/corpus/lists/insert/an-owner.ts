class A { n: int32; constructor(n: int32) { this.n = n; } }
export function run(): int32 { let l: A[] = []; const b = new A(2); l.push(new A(1)); l.insert(0, move(b)); return l[0].n * 10 + l[1].n; }