export declare function native(x:int32):int32;
function invoke():int32 { return native(1); }
                function f():int32 { return comptime(native(1)); }export function main(): void {}