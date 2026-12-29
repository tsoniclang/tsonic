class Tx { n: int32; constructor(n: int32) { this.n = n; } @finish commit(this: owned<Tx>): void {} }
export function f(): void { const { b } = { a: new Tx(1), b: 1 }; }