class P { f: () => int32; q: Q[]; constructor(f: owned<() => int32>) { this.f = move(f); this.q = []; } }
class Q { p: P[]; constructor() { this.p = []; } }
export function run(): Q { const n = new Shared<int32>(1); let p = new P(() => 1); let q = new Q(); q.p.add(new P(() => n.value)); p.q.add(move(q)); let r = new Q(); r.p.add(move(p)); return move(r); }