export declare function abs(x:int32):int32;
function f():int32 { return unsafe(() => abs(-2147483648)); }export function main(): void {}