function size<T extends { name: int32 }>(x: T): int32 { return x.name; }
function outer<U extends { name: int32, b: int32 }>(x: U): int32 { return size(x) * 10 + x.b; }
export function run(): int32 { return outer({ b: 2, name: 4 }); }