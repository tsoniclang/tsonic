class R { constructor() {} @finish end(this: owned<R>): void {} }
function fail(): boolean { throw new Error("x"); }
export function run(x: owned<R | null>): boolean { const same = (x === null) === (true && fail()); if (x !== null) move(x).end(); return same; }