class R { constructor() {} @finish end(this: owned<R>): void {} }
async function none(): Task<void> { }
async function start(): Task<void> { try { await none(); } finally { throw new Error("x"); } }
class K { constructor() {} look(): void {} @drop close(this: mut<K>): void { const t = start(); } }
export function run(r: owned<R>, k: owned<K>): void { { const f = move(() => { k.look(); }); f(); } move(r).end(); }