class Dog { age: int32; constructor() { this.age = 2; } }
export function run<T>(x: T | Dog): int32 { return x.age; }