function use(f: (n: int32) => int32): void {}
export function run(): void { use(async n => n); }