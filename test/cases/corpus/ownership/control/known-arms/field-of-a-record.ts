class Tx { constructor() {} @finish end(this: owned<Tx>): void {} }
type R = { slot: Tx | null, n: int32 };
function take(r: owned<R>): void { let { slot } = move(r); if (slot !== null) move(slot).end(); }
export function run(): void { let r: R = { slot: null, n: 1 }; const s = move(r); r = move(s); r.slot = new Tx(); take(move(r)); }