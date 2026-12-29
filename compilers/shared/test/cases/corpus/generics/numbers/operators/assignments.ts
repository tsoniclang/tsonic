function f<T extends uint8 | int64>(x: T): T { let y = x; y *= 2; y -= 1; return y; }
export function run(): string { return `${int64(f(uint8(127)))} ${f(int64(127))}`; }