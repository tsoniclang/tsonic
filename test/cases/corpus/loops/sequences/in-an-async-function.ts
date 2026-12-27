function* inner(): Sequence<int32> { yield 1; }
export async function run(): Task<void> { yield* inner(); }