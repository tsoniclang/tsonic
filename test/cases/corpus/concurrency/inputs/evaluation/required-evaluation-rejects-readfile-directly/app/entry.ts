export declare function readFile(x:int32):int32;
function invoke():int32 { return readFile(1); }
                function f():int32 { return comptime(readFile(1)); }export function main(): void {}