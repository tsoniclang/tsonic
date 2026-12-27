class Work { constructor() {} @finish end(this: owned<Work>): void {} }
export function run(w: owned<Work | null>, b: boolean): void { if (w === null && b) return; if (w !== null) move(w).end(); }