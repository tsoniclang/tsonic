function* inner(): Sequence<int32> { yield 1; }
export function* run(): Sequence<int32> { yield *inner(); yield* (inner()); }