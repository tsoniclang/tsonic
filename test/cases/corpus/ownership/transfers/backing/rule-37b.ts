function view(xs: string[]): borrow<string[], xs> { return xs; }
function fresh(): string[] { return ["new"]; }
export function run(arg: string[]): borrow<string[], arg> { const local = fresh(); return view(local); }