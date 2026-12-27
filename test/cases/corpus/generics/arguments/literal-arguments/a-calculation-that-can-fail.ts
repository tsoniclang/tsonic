function first<T extends ImplicitlyCopyable>(xs: T[]): T { return xs[0]; }
export function run(a: int32): int32 { try { return checked(first([a + 1, 2147483647 + 0])); } catch (error) { return -1; } }