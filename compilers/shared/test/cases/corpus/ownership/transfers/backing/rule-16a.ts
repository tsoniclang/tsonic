function take(xs: owned<string[]>): void {}
function fresh(): string[] { return ["new"]; }
export function run(): void { let xs: string[] = ["one"]; take(fresh()); }