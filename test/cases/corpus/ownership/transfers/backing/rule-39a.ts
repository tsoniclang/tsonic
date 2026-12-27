function read(xs: string[]): void {}
function pick(a: string[], b: string[], c: boolean): borrow<string[], a | b> { return c ? a : b; }
export function run(c: boolean): void { let a: string[] = []; let b: string[] = []; let q = pick(a, b, c); read(q); a.clear(); }