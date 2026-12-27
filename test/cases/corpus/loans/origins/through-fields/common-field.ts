@reference class Cat { age: int32; constructor(n: int32) { this.age = n; } }
class Dog { age: int32; constructor(n: int32) { this.age = n; } }
function age(pet: Cat | Dog): borrow<int32> { return pet.age; }
function copyAge(pet: Cat | Dog): int32 { return age(pet); }
export function run(): int32 { return copyAge(new Cat(2)) * 10 + copyAge(new Dog(3)); }