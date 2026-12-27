class Tx { constructor() {} @finish end(this: owned<Tx>): void {} }
export function run(x: owned<Tx | null>, b: boolean): void { if (x === null && b) return; if (x !== null) move(x).end(); }