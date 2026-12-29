class Work { constructor() {} @finish end(this: owned<Work>): void {} }
export function run(w: owned<Work | null>): void { const none = w === null; if (none) return; if (w !== null) move(w).end(); }