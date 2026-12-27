function take(xs: owned<string[]>): void {}
function read(xs: string[]): void {}
export function run(): void { let xs: string[] = ["one"]; take(move(xs)); read(xs); }