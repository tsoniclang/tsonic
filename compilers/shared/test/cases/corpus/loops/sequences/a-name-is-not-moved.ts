function* inner(): Sequence<int32> { yield 1; }
export function* run(): Sequence<int32> { const all = inner(); yield* all; }