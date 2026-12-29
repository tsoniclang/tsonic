async function none(): Task<void> { }
async function start(): Task<void> { try { await none(); } finally { throw new Error("x"); } }
class Hook { bad: boolean; constructor(bad: boolean) { this.bad = bad; } @drop end(this: mut<Hook>): void { if (this.bad) { const t = start(); } } }
class Ticket { constructor() { } @finish end(this: owned<Ticket>): void { } }
function op(x: mut<(Hook | null)[]>): void { x[0] = null; }
export function run(): void { let a: (Hook | null)[] = [new Hook(true)]; const t = new Ticket(); op(a); move(t).end(); }