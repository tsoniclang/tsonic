class N { n: int32; constructor() { this.n = 1; } }
class P { a: N; constructor() { this.a = new N(); } }
class C { p: P; q: P; constructor() { const k = ((this.p).a).n; this.p = new P(); this.q = new P(); } }