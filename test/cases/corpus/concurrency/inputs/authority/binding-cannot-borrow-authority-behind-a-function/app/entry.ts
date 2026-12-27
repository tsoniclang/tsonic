export declare function abs(g:(v:int32)=>int32,x:int32):int32;
function f<N extends comptime<int32>>(v:int32):int32 { return unsafe(() => abs((v) => v, N)); }
export function main(): void { f<-2147483648>(1); }