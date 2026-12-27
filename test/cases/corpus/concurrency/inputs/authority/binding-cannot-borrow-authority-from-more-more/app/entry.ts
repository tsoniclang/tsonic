export declare function abs(x:int32):int32;
function f(x:int32):int32 { return unsafe(() => abs(abs(x))); }export function main(): void {}