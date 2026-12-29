function note(): void {}
function f(): void { try { note(); } catch (e) { e = new Error("x"); } }
export function main(): void {}