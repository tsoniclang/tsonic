function f<T extends int64 | uint64>(x: T): T { return x + 9223372036854775807; }
export function run(): string { return `${f(uint64(1))} ${f(int64(-1))}`; }