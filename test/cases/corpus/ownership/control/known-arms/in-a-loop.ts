class Tx { constructor() {} @finish end(this: owned<Tx>): void {} }
export function run(): void { let x: Tx | null = null; for (let i = 0; i < 2; i += 1) x = new Tx(); if (x !== null) move(x).end(); }