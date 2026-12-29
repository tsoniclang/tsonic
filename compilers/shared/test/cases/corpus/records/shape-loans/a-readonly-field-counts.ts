class Dog { readonly age: int32; constructor() { this.age = 2; } }
function f(x: Dog | string): int32 { return has<{ age: int32 }>(x) ? x.age : 1; }
export function run(): int32 { return f(new Dog()) * 10 + f("a"); }