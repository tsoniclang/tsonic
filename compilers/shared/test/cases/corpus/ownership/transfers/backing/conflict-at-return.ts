class Many { n: mut<string[], n>; constructor(n: mut<string[]>) { this.n = n; } }
class Two { a: origins<Many, a>; b: origins<Many, b>; constructor(a: owned<Many>, b: owned<Many>) { this.a = move(a); this.b = move(b); } }
class State { a: string[]; b: string[]; constructor() { this.a = []; this.b = []; } }
export function run(s: mut<State>): origins<Two, s> { let o = new Two(new Many(s.a), new Many(s.b)); o.b = new Many(o.a.n); return move(o); }