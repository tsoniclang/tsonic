class Dog { b: int32; age: int32; constructor() { this.b = 0; this.age = 2; } }
class Cat { h: int32; constructor() { this.h = 0; } }
function f<T extends ImplicitlyCopyable>(x: T | Dog | Cat): int32 { if (has<{ age: int32 }>(x)) return x.age; return 1; }
export function run(): int32 { return f<int32>(new Dog()) * 1000 + f<int32>(new Cat()) * 100 + f<{ age: int32 }>({ age: 3 }) * 10 + f<int32>(5); }