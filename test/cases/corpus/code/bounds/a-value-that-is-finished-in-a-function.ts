class Tx { constructor() {} @finish close(this: owned<Tx>): void {} }
function made(): int32 { const t = new Tx(); move(t).close(); return 4; }
export function run(): int32 { return made(); }