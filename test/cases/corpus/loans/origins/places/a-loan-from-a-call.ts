class In { f: () => int32; constructor() { this.f = () => 1; } }
@reference class C { i: In; constructor() { this.i = new In(); } }
function at(c: mut<C>): mut<In> { return c.i; }
export function run(): C { let c = new C(); const n = new Shared<int32>(1); at(c).f = () => n.value; return move(c); }