function read(xs: string[]): void {}
export function run(): void { let xs: string[] = ["one"]; let n: int32 = 0; const f = move(() => n); n = 9; const k = f(); }