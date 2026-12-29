class Tx { constructor() {} @finish end(this: owned<Tx>): void {} }
function may(c: boolean): int32 { if (c) throw new Error("x"); return 1; }
class Holder { slot: Tx | null; n: int32; constructor(c: boolean) { this.slot = null; this.n = may(c); } @finish end(this: owned<Holder>): void { if (this.slot !== null) move(this.slot).end(); } }
export function run(c: boolean): void { new Holder(c).end(); }