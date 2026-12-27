function take(xs: owned<string[]>): void {}
function view(xs: string[]): borrow<string[], xs> { return xs; }
function read(xs: string[]): void {}
export function run(): void { let xs: string[] = ["one"]; const v = view(xs); take(move(xs)); read(v); }