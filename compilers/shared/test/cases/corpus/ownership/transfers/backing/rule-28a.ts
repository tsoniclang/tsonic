function fresh(): string[] { return ["new"]; }
export function run(): void { let xs: string[] = ["one"]; const old = replace(xs, fresh()); }