interface S { a(): int32; }
class T implements S { a(): int32 { return k; } }
const k = four();
function four(): int32 { return 4; }
function r(s: S): int32 { return s.a(); }
const v = comptime(r(new T()));
export function f(): int32 { return v; }