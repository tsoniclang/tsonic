function inner(s: string): borrow<string | null, s> { return s; }
function outer(s: string): borrow<string | null, s> { return inner(s); }
export function run(): string { const s = "a"; const q: borrow<string | null> = outer(s); return q ?? "no"; }