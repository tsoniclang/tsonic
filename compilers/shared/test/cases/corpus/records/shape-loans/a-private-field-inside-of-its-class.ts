class Cat { private age: int32; constructor() { this.age = 1; } same(x: Cat | Dog): boolean { return has<{ age: int32 }>(x) && x.age === this.age; } }
class Dog { age: int32; constructor() { this.age = 1; } }
export function run(): boolean { const cat = new Cat(); return cat.same(new Dog()) && !cat.same(new Cat()); }