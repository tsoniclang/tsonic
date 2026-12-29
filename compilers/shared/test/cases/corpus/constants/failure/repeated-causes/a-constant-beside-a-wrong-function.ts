function made(): uint32 { return 33; }
function zero(): uint32 { return 0; }
function t(): uint32 { return uint32(1) << comptime(made()); }
const a = comptime(t());
const e = 1 / zero();
export function run(x: uint8[a]): uint32 { return e; }