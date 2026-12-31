import { comptime, where } from "lang:comptime";
function neverAllows(): boolean { return false; }
function call<N extends comptime<uint32> & where<neverAllows>>(): uint32 { return N; }
export function run(): uint32 { return call<4>(); }
