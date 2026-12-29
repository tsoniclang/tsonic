function outer<T extends Copy>(x: T): T { const f = (y: T) => y; return f(x); }
export function run(): int32 { return outer(4); }