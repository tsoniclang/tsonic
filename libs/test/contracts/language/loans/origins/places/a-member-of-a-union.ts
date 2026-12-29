import { Arc } from "common:arc";
class In { f: () => int32; constructor() { this.f = () => 1; } }
@reference class C { i: In; constructor() { this.i = new In(); } }
export function run(): C | null { let c: C | null = new C(); const n = new Arc<int32>(1); if (c !== null) c.i.f = () => n.value; return move(c); }