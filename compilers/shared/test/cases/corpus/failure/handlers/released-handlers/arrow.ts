async function tick(): Task<void> { }
async function bad(): Task<void> { try { await tick(); } finally { throw new Error("close"); } }
class Ticket { @finish end(this: owned<Ticket>): void { } }
export function run(): void { const f = (): void => { try { const pending = bad(); } catch { throw new Error("again"); } }; const t = new Ticket(); f(); move(t).end(); }