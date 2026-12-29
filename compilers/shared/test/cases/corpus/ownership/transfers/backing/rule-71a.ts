class Tx { constructor() {} @finish commit(this: owned<Tx>): void {} }
function risky(c: boolean): void { if (c) throw new Error("x"); }
export function run(c: boolean): void { const tx = new Tx(); move(tx).commit(); risky(c); }