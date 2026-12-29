function fresh(): string[] { return ["new"]; }
export function run(i: uint32): string[] { let xs: string[][] = [fresh()]; return replace(xs[i], fresh()); }