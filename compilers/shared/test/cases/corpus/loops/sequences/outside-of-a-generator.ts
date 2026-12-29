function* inner(): Sequence<int32> { yield 1; }
export function run(): void { yield* inner(); }