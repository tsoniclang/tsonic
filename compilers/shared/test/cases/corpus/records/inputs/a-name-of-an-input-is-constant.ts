function f({ n }: { n: int32 }): void { n = 3; }
export function run(): void { f({ n: 1 }); }