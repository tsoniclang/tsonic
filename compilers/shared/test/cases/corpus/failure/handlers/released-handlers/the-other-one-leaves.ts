async function tick(): Task<void> { }
async function bad(): Task<void> { try { await tick(); } finally { throw new Error("close"); } }
class A { @drop end(this: mut<A>): void { const t = bad(); } }
class B { @drop end(this: mut<B>): void { } }
class Ticket { @finish end(this: owned<Ticket>): void { } }
function f(): void { try { const b = new B(); } catch { } const a = new A(); }
export function run(): void { const t = new Ticket(); f(); move(t).end(); }