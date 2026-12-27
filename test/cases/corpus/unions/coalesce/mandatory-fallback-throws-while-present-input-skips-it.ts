function stop(): never { throw new Error("missing"); }
function mandatory(): int32 { null ?? stop(); }
function pick(x: int32 | null): int32 { return x ?? stop(); }
export function run(flag: boolean): int32 { if (flag) return mandatory(); return pick(4); }