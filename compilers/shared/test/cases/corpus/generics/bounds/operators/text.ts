function sum<T extends Add>(x: T, y: T): T { return x + y; }
export function run(): string { return sum("a", "b"); }
