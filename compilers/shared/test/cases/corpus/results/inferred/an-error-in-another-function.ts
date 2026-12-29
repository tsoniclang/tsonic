function f(b: boolean) { try { if (b) return 1; return "a"; } finally { return true; } }
function bad(): int32 { return true; }
export function run(): boolean { return f(true); }