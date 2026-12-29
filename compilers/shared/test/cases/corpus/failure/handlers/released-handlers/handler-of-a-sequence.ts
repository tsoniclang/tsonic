function* steps(): Sequence<int32> { try { yield 1; yield 2; } finally { throw new Error("close"); } }
function bad(): void { for (const x of steps()) { break; } }
function f(): void { try { bad(); } catch { throw new Error("again"); } }
class Ticket { @finish end(this: owned<Ticket>): void { } }
export function run(): void { const t = new Ticket(); f(); move(t).end(); }