async function* more(): AsyncSequence<int32> { yield 1; }
export function* run(): Sequence<int32> { yield* more(); }