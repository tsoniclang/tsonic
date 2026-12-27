class Work { constructor() {} @finish end(this: owned<Work>): void {} }
export function run(w: owned<Work | null>): int32 { if (w !== null) move(w).end(); return 1; }