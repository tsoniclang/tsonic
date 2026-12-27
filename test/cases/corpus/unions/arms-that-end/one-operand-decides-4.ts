function read(flag: boolean): int32 { return flag || true ? 5 : 6; }
export function f(): int32 { return read(false); }