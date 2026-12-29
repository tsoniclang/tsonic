async function* more(): AsyncSequence<int32> { yield 1; }
function* plain(): Sequence<int32> { yield 2; }
export async function* run(): AsyncSequence<int32> { yield* more(); yield* plain(); }