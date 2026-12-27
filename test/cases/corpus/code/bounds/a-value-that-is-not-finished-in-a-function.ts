class Tx { constructor() {} @finish close(this: owned<Tx>): void {} }
function made(): void { const t = new Tx(); }
export function run(): void { return made(); }