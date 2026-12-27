function note(): void {}
function f(): void { try { note(); } catch (e) { throw move(e); } }
export function main(): void {}