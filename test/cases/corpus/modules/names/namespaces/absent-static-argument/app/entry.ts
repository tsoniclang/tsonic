import * as tools from "./tools";
function size<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): uint32 { return size<tools.missing>(); }