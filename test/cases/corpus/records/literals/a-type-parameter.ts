function wrap<A extends ImplicitlyCopyable>(a: A): { a: A, n: int32 } { return { n: 1, a: a }; }
export function run(): int32 { return wrap<int32>(1).a; }