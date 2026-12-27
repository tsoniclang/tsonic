function note(): void {}
function see(n: int32): void {}
function f(v: int32 | null): void { try { if (v === null) return; note(); } finally { note(); } see(v); }
export function main(): void {}