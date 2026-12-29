class Tx { constructor() {} @finish commit(this: owned<Tx>): void {} }
function read(t: Tx): void {}
export function run(): void { const tx = new Tx(); const f = move(() => read(tx)); }