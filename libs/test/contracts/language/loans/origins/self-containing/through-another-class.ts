import { Arc } from "common:arc";
class P { f: () => int32; q: Q[]; constructor(f: owned<() => int32>) { this.f = move(f); this.q = []; } }
class Q { p: P[]; constructor() { this.p = []; } }
export function run(): Q { const n = new Arc<int32>(1); let p = new P(() => 1); let q = new Q(); q.p.push(new P(() => n.value)); p.q.push(move(q)); let r = new Q(); r.p.push(move(p)); return move(r); }