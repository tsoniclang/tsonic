async function tick(): Task<void> { }
async function bad(): Task<void> { try { await tick(); } finally { throw new Error("close"); } }
function f(): void { try { const pending = bad(); } catch { throw new Error("again"); } }
class Q { n: int32; constructor() { this.n = 1; } @drop end(this: mut<Q>): void { f(); } }