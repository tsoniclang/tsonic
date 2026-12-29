class Work { constructor() {} @finish end(this: owned<Work>): void {} }
export function run(w: owned<Work | null>, b: boolean): int32 { if (w !== null) { if (b) move(w).end(); } return 1; }