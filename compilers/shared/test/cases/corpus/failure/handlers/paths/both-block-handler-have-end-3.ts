function note(): void {}
function f(): int32 { try { note(); } catch { return 1; } }
export function main(): void {}