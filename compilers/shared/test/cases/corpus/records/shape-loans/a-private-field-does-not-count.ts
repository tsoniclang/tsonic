class Cat { private age: int32; constructor() { this.age = 1; } get(): int32 { return this.age; } }
class Dog { age: int32; constructor() { this.age = 2; } }
function f(x: Cat | Dog): int32 { if (has<{ age: int32 }>(x)) return x.age; return x.get(); }
export function run(b: boolean): int32 { return b ? f(new Cat()) : f(new Dog()); }