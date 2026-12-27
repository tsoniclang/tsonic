async function none(): Task<void> { }
async function start(): Task<void> { try { await none(); } finally { throw new Error("x"); } }
interface Gives<R> { give(): R; }
class Stops implements Gives<never> { constructor() {} give(): never { throw new Error("s"); } }
class One implements Gives<int32> { constructor() {} give(): int32 { return 1; } }
function ask<R extends Copyable, G extends Gives<R>>(g: G): R { return g.give(); }
function f<R extends Copyable, G extends Gives<R>>(g: G): int32 { try { const r = ask<R, G>(g); return 1; } catch (e) { return 2; } }
export function ends(): int32 { return f<int32, One>(new One()); }
export function never(): int32 { return f<never, Stops>(new Stops()); }