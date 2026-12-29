async function tick(): Task<void> { }
async function bad(): Task<void> { try { await tick(); } finally { throw new Error("close"); } }
function f(): void { try { try { const pending = bad(); } catch { const pending = bad(); } } catch { throw new Error("again"); } }
class Ticket { @finish end(this: owned<Ticket>): void { } }
export function run(): void { const t = new Ticket(); f(); move(t).end(); }