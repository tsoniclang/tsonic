import { Arc } from "common:arc";
class In { f: () => int32; constructor() { this.f = () => 1; } }
@reference class C { i: In; constructor() { this.i = new In(); } }
export function run(): C { let c = new C(); const n = new Arc<int32>(1); { let e: mut<In> = c.i; e.f = () => n.value; } return move(c); }