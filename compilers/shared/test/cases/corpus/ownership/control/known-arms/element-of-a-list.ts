class Tx { constructor() {} @finish end(this: owned<Tx>): void {} }
export function run(): void { let a: (Tx | null)[2] = [null, null]; a[0] = null; }