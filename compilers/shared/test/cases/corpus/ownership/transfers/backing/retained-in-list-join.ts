class Many { n: mut<string[], n>; constructor(n: mut<string[]>) { this.n = n; } }
class Two { a: origins<Many, a>; b: origins<Many, b>; constructor(a: owned<Many>, b: owned<Many>) { this.a = move(a); this.b = move(b); } }
class State { a: string[]; b: string[]; constructor() { this.a = []; this.b = []; } }
function view(s: mut<State>): origins<Two, s> { return new Two(new Many(s.a), new Many(s.b)); }
function take(o: mut<Two>): void { o.a.n.clear(); o.b.n.clear(); }
function use(xs: mut<Two[]>): void { take(xs[0]); } export function run(c: boolean): void { let s = new State(); let o = view(s); let xs: Two[] = c ? [move(o)] : [move(o)]; use(xs); }