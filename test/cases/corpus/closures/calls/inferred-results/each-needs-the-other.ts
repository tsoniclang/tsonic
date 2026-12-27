function two<A extends ImplicitlyCopyable, B extends ImplicitlyCopyable>(a: (b: B) => A, b: (a: A) => B): void { }
export function run(): int32 { two(b => 1, a => 2); return 1; }