function f<T extends { name: int32 }>(x: T): int32 { return has<{ age: int32 }>(x) ? x.age + x.name : x.name; }
export function run(): int32 { return f({ name: 1 }) * 10 + f({ name: 1, age: 2 }); }