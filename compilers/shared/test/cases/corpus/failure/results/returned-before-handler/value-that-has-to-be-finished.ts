async function tick(): Task<void> { }
async function bad(): Task<void> { try { await tick(); } finally { throw new Error("close"); } }
class Ticket { @finish end(this: owned<Ticket>): void { } }
export function run(): Ticket { try { const t = bad(); return new Ticket(); } catch { return new Ticket(); } }