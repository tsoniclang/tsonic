interface Runs { run(): int32; }
function apply(x: Runs | null): int32 { if (x === null) return 6; return x.run(); }
export function read(): int32 { return apply(null); }