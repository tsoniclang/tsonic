import { Arc } from "common:arc";
class In { f: () => int32; constructor() { this.f = () => 1; } }
@reference class C { i: In; constructor() { this.i = new In(); } }
function put(c: mut<C>, k: owned<() => int32>): void { c.i.f = move(k); }
export function run(): C { let c = new C(); const n = new Arc<int32>(1); put(c, () => n.value); return move(c); }