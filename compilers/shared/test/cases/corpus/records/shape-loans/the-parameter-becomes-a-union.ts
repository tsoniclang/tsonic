class Dog { b: int32; age: int32; constructor() { this.b = 0; this.age = 2; } }
function f<T>(x: T): int32 { return has<{ age: int32 }>(x) ? x.age : 1; }
export function run(): int32 { return f<Dog | { age: int32 }>(new Dog()) * 100 + f<Dog | string>("a") * 10 + f<Dog | string>(new Dog()); }