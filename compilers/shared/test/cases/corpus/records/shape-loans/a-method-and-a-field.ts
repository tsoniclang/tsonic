class Cat { constructor() {} get(): int32 { return 1; } }
export function run(x: Cat | { get: () => int32 }): int32 { return x.get(); }