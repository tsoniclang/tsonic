import { A, B } from "native";
function f<N extends comptime<int32>>(): void { unsafe(() => (new A().fun((N)))); }
export function main(): void { f<-2147483648>(); }