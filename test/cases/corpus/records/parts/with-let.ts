function make(): { a: int32, b: int32 } { return { a: 1, b: 2 }; }
export function run(): int32 { let { a, b } = make(); a = b * 10; b = 3; return a + b; }