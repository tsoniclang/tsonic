import { wrappingNegate } from "lang:arithmetic";
export function f(): uint32 { return wrappingNegate<uint32>(comptime(2)); }