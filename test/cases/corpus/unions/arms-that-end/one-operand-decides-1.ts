function note(log: mut<int32>): boolean { log += 1; return false; }
export function f(): int32 { let log: int32 = 0; let item: int32; (note(log) || true) ? 0 : item; return log; }