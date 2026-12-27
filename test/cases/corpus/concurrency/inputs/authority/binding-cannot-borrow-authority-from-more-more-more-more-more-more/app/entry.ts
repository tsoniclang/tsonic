export declare function abs(x:int32):int32;
function f(x:int32):int32 { return unsafe(() => x.abs()); }export function main(): void {}