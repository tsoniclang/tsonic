class Many { n: mut<string[], n>; constructor(n: mut<string[]>) { this.n = n; } }
class Two { a: origins<Many, a>; b: origins<Many, b>; constructor(a: owned<Many>, b: owned<Many>) { this.a = move(a); this.b = move(b); } }
class State { a: string[]; b: string[]; constructor() { this.a = []; this.b = []; } }
function view(s: mut<State>): origins<Two, s> { return new Two(new Many(s.a), new Many(s.b)); }
function take(o: mut<Two>): void { o.a.n.clear(); o.b.n.clear(); }
export function run(count: int32): void { let s = new State(); for (let i: int32 = 0; i < count; i += 1) { let o = view(s); take(o); } }