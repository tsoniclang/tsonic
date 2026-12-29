function note(): void {}
function see(n: int32): void {}
function f(v: int32 | null): void { while (true) { try { if (v === null) break; see(v); } finally { note(); } see(v); } }
export function main(): void {}