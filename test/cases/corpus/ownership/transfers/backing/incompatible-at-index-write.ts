class Many { n: mut<string[], n>; constructor(n: mut<string[]>) { this.n = n; } }
class Two { a: origins<Many, a>; b: origins<Many, b>; constructor(a: owned<Many>, b: owned<Many>) { this.a = move(a); this.b = move(b); } }
class State { a: string[]; b: string[]; constructor() { this.a = []; this.b = []; } }
function view(s: mut<State>): origins<Two, s> { return new Two(new Many(s.a), new Many(s.b)); }
function take(o: mut<Two>): void { o.a.n.clear(); o.b.n.clear(); }
function use(xs: mut<Two[]>): void { take(xs[0]); } export function run(): void { let s = new State(); let o = view(s); o.b = new Many(o.a.n); let xs: Two[] = []; xs[0] = move(o); use(xs); }