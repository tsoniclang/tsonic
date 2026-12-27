export class Many { n: mut<string[], n>; constructor(n: mut<string[]>) { this.n = n; } }
export class Two { a: origins<Many, a>; b: origins<Many, b>; constructor(a: owned<Many>, b: owned<Many>) { this.a = move(a); this.b = move(b); } }
export class State { a: string[]; b: string[]; constructor() { this.a = []; this.b = []; } }
export declare function view(s: mut<State>): origins<Two, s>;