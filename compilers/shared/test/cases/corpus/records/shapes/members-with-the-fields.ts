class Cat { private a: int32; age: int32; constructor(age: int32) { this.a = 0; this.age = age; } }
class Dog { b: int32; c: int32; age: int32; constructor(age: int32) { this.b = 0; this.c = 1; this.age = age; } }
class Tree { h: int32; constructor(h: int32) { this.h = h; } }
function f(x: Cat | Dog | Tree | { age: int32, z: int32 }): int32 { if (has<{ age: int32 }>(x)) return x.age; return x.h; }
export function run(n: int32): int32 { if (n === 0) return f(new Cat(5)); if (n === 1) return f(new Dog(6)); if (n === 2) return f({ age: 7, z: 1 }); return f(new Tree(8)); }