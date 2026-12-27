class P { n: int32; constructor() { this.n = 0; } }
function g(a: mut<int32>, b: int32): borrow<int32, b> { return b; }
export function run(): void { let p = new P(); let q: mut<P> = p; g(q.n, p.n); }