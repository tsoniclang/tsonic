class Cat { private age: int32; constructor() { this.age = 1; } }
class Dog { age: int32; constructor() { this.age = 2; } }
export function run(x: Cat | Dog): int32 { return x.age; }