class R { constructor() {} @finish end(this: owned<R>): void {} }
function fail(): boolean { throw new Error("x"); }
export function run(x: owned<R | null>): void { const all = [x === null, true ? fail() : true]; if (x !== null) move(x).end(); }