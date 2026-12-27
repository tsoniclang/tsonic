function row(): { a: int32, b: int32 | null } { return { a: 4, b: null }; }
const { a, b = a + 1 } = row(); export function run(): int32 { return a * 10 + b; }