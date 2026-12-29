function note(): void {}
function see(n: int32): void {}
function f(v: int32 | null): void { try { note(); } finally { if (v === null) return; } see(v); }
export function main(): void {}