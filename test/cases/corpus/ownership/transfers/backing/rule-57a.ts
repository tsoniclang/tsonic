class Tx { constructor() {} @finish commit(this: owned<Tx>): void {} }
function read(t: Tx): void {}
export function run(): void { let xs: string[] = ["one"]; const f = move(() => xs.count); }