class User { age: int32; name: int32; constructor(name: int32) { this.age = 2; this.name = name; } }
function size<T extends { name: int32 }>(x: T): int32 { return x.name; }
function both(x: User | { a: int32, name: int32 }): int32 { return size(x); }
export function run(): int32 { return both(new User(3)) * 10 + both({ a: 1, name: 4 }); }