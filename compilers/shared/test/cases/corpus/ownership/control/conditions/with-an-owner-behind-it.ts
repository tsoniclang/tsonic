class Tx { constructor() {} @finish end(this: owned<Tx>): void {} }
function fail(): never { throw new Error("x"); }
export function t(a: boolean, x: owned<Tx>): void { if (a || fail()) { move(x).end(); return; } }