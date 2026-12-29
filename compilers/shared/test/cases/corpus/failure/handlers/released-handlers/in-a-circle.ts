async function tick(): Task<void> { }
async function bad(): Task<void> { try { await tick(); } finally { throw new Error("close"); } }
function f(n: int32): void { if (n > 0) h(n - 1); }
function h(n: int32): void { f(n); try { const pending = bad(); } catch { throw new Error("again"); } }
class Ticket { @finish end(this: owned<Ticket>): void { } }
export function run(): void { const t = new Ticket(); f(3); move(t).end(); }