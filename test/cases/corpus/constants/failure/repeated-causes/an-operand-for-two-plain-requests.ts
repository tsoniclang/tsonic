function zero(): uint32 { return 0; }
export function run(): uint32 { return comptime(t()); }
export function next(): uint32 { return comptime(t()); }
function t(): uint32 { return comptime(1 / zero()); }