export declare function random(x:int32):int32;
function invoke():int32 { return random(1); }
                function f():int32 { return comptime(random(1)); }export function main(): void {}