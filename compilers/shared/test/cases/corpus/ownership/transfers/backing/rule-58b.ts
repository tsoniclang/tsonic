function read(xs: string[]): void {}
function view(xs: string[]): borrow<string[], xs> { return xs; }
export function run(): void { let xs: string[] = ["one"]; const f: (x: string[]) => borrow<string[], x> = view; const q = f(xs); xs.clear(); read(q); }