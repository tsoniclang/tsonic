interface Shape { area(): int32; }
function measure(shape: Shape | null): int32 { return shape === null ? 7 : shape.area(); }
export function run(): int32 { return measure(null); }