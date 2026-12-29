function take(xs: owned<string[]>): void {}
function read(xs: string[]): void {}
function view(xs: string[]): borrow<string[], xs> { return xs; }
export function run(): void { let xs: string[] = ["one"]; const q = view(xs); take(move(q)); }