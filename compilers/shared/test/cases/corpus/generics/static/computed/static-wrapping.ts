import { wrappingMultiply } from "lang:arithmetic";
function size<K extends comptime<uint32>>(): uint32 { return K; }
function f<N extends comptime<uint32>>(): uint32 { const width = wrappingMultiply(N, 2); return size<width>(); }
export function run(): uint32 { return f<2147483648>(); }