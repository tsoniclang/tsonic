class View { n: borrow<string, n>; constructor(n: string) { this.n = n; } }
export function run(w: mut<View>): void { const local = `l${1}`; w = new View(w.n); throw new Error("x"); }