function two<U extends ImplicitlyCopyable>(a: () => U, b: () => U): origins<U, a> { return a(); }
export function run(): int32 { two(() => 1, () => "a"); return 1; }