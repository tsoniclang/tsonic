class Tx { constructor() {} @finish end(this: owned<Tx>): void {} }
class Ty { constructor() {} @finish end(this: owned<Ty>): void {} }
async function none(): Task<void> {}
async function start(): Task<void> { try { await none(); } finally { throw new Error("x"); } }
class Bad { constructor() {} @drop close(this: mut<Bad>): void { const t = start(); } }
export function run(x: owned<Tx | Bad>): void { const t = new Ty(); if (is<Tx>(x)) move(x).end(); else x = new Bad(); move(t).end(); }