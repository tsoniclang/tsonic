class Work { constructor() {} @finish end(this: owned<Work>): void {} }
function fill(w: mut<Work | null>): void {}
export function run(w: owned<Work | null>): void { if (w === null) { fill(w); return; } move(w).end(); }