export function apply(cb: (x: int32) => int32): int32 { return cb(7); }
function twice(x: int32): int32 { return x + x; }
export function read(): int32 { return apply(twice); }