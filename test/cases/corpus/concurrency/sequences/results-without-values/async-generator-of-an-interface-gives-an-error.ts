interface Box { area(): int32; }
export async function* run(): AsyncSequence<Box> { throw new Error("none"); }