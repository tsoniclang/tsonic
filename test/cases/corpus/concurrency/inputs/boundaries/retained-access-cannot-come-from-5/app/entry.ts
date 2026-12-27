export declare function keep(f:owned<()=>int32>):void;
function f(x:int32):void { keep(() => x); }export function main(): void {}