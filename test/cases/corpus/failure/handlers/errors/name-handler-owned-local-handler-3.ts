function note(): void {}
function f(): void { try { note(); } catch (e) { throw e; } }
export function main(): void {}