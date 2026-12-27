function take(xs: owned<string[]>): void {}
function read(xs: string[]): void {}
export function run(): void { let xs: string[] = ["one"]; read(xs); read(xs); }