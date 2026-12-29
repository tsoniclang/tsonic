class In { f: () => int32; constructor() { this.f = () => 1; } }
@reference class C { i: In; constructor() { this.i = new In(); } }
function put(i: mut<In>, k: owned<() => int32>): void { i.f = move(k); }
export function run(): void { let c = new C(); put(c.i, () => 1); const n: int32 = 1; put(c.i, () => n); }