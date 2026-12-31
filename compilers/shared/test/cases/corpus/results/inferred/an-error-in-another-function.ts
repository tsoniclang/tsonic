function f(b: boolean) { try { if (b) return 1; return "a"; } finally { throw new Error("x"); } }
function bad(): int32 { return true; }
export function run(): boolean { try { f(true); } catch { return true; } return false; }