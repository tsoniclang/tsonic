class Tx { constructor() {} @finish end(this: owned<Tx>): void {} }
class Holder { slot: Tx | null; constructor() { this.slot = null; this.slot = new Tx(); } @finish end(this: owned<Holder>): void { if (this.slot !== null) move(this.slot).end(); } }
export function run(): void { new Holder().end(); }