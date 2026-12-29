interface Runs { run(): int32; }
function apply(x: Runs): int32 { return x.run(); }
export function read(): int32 { return apply(null); }