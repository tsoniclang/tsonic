function twice(n: int32): int32 { return n * 2; }
function apply(f: (n: int32) => int32): int32 { return f(2) * 10 + f(3); }
const result = apply(twice);
export function run(): int32 { return result; }