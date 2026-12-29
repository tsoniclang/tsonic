class L { rows: string[][]; constructor() { this.rows = [["a"], ["b", "c"]]; } }
function* g(l: owned<L>): Sequence<string> { for (const row of l.rows) for (const s of row) { yield "-"; yield s.clone(); } }
export function run(): string { let all = ""; for (const s of g(new L())) all = `${all}${s}`; return all; }