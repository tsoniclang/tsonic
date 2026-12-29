async function tick(): Task<void> { }
async function bad(): Task<void> { try { await tick(); } finally { throw new Error("close"); } }
class Box<T> { @drop end(this: mut<Box<T>>): void { try { const t = bad(); } catch { throw new Error("x"); } } }