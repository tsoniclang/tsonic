import { A, B } from "native";
function f<N extends comptime<int32>>(): void { unsafe(() => (new B((N)))); }
export function main(): void { f<-2147483648>(); }