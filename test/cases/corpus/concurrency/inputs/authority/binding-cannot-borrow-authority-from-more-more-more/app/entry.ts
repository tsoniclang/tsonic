export declare function abs(x:int32):int32;
function f(x:int32):int32 { const cb=():int32=>abs(x); return unsafe(() => abs(cb())); }export function main(): void {}