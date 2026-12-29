class Dog { age: int32; constructor() { this.age = 2; } }
function f<T>(x: T): int32 { if (!has<{ age: int32 }>(x)) return 0; return x.age; }
export function run(): int32 { return f<Dog>(new Dog()) * 10 + f<int32>(1); }