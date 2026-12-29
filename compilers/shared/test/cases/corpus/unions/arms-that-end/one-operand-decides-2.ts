function note(log: mut<int32>): boolean { log += 1; return true; }
export function f(): int32 { let log: int32 = 0; let item: int32; (note(log) && false) ? item : 0; return log; }