export declare function abs(x:int32):int32;
function invoke():int32 { return unsafe(() => abs(1)); }
                function f():int32 { return comptime(invoke()); }export function main(): void {}