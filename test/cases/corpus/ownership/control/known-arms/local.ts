class Tx { constructor() {} @finish end(this: owned<Tx>): void {} }
export function run(): void { let x: Tx | null = null; x = new Tx(); move(x).end(); }