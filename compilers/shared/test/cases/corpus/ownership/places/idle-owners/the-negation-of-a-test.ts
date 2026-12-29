class Work { constructor() {} @finish end(this: owned<Work>): void {} }
export function run(w: owned<Work | null>): void { if (!(w === null)) move(w).end(); }