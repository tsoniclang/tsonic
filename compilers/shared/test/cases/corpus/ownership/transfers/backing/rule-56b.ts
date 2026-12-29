function take(xs: owned<string[]>): void {}
export function run(): void { let xs: string[] = ["one"]; let f = move(() => { take(move(xs)); }); f(); f(); }