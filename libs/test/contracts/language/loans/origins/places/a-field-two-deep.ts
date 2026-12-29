import { Arc } from "common:arc";
class A { f: () => int32; constructor() { this.f = () => 1; } }
class B { f: () => int32; constructor() { this.f = () => 1; } }
class P { a: A; b: B; constructor() { this.a = new A(); this.b = new B(); } }
class Q { p: P; constructor() { this.p = new P(); } }
function b(q: mut<Q>): mut<B> { return q.p.b; }
export function run(): int32 { let q = new Q(); { const n = new Arc<int32>(1); b(q).f = () => n.value; } return q.p.b.f(); }