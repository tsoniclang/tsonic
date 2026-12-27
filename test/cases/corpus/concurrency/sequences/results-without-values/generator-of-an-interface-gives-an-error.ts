interface Box { area(): int32; }
export function* run(): Sequence<Box> { throw new Error("none"); }