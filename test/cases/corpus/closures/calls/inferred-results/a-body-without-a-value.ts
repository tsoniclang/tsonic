function one<U>(a: () => U): void { }
export function run(): int32 { one(() => { }); return 1; }