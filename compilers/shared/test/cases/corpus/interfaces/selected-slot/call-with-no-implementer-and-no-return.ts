interface Stop { fail(): never; }
function call(s: Stop | null): int32 { if (s !== null) s.fail(); return 10; }
export function run(): int32 { return call(null); }