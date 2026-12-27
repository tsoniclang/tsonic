class Tx { constructor() {} @finish end(this: owned<Tx>): void {} }
export function run(c: boolean): void { let x: Tx | null = null; if (c) x = new Tx(); x = null; }