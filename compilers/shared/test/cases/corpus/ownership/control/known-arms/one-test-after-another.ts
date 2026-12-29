class Tx { constructor() {} @finish end(this: owned<Tx>): void {} }
class Ty { constructor() {} @finish end(this: owned<Ty>): void {} }
export function run(x: owned<Tx | Ty | null>): void { if (is<Tx>(x)) move(x).end(); else if (is<Ty>(x)) move(x).end(); }