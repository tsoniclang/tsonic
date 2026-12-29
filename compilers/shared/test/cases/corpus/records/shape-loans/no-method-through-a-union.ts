class Cat { constructor() {} get(): int32 { return 1; } }
class Dog { constructor() {} get(): int32 { return 2; } }
export function run(x: Cat | Dog): int32 { return x.get(); }