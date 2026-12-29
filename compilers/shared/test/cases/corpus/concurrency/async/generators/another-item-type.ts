function* plain(): Sequence<string> { yield "a"; }
export async function* run(): AsyncSequence<int32> { yield* plain(); }