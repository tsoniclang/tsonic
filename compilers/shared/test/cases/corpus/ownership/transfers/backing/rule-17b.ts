function read(xs: string[]): void {}
function view(xs: string[]): borrow<string[], xs> { return xs; }
function fresh(): string[] { return ["new"]; }
export function run(): void { const w = view(fresh()); read(w); }