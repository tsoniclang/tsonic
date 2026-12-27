function* inner(): Sequence<string> { yield "a"; }
export function* run(): Sequence<int32> { yield* inner(); }