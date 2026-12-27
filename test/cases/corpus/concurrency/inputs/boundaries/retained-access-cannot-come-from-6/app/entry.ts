export declare function keep(f:owned<()=>int32>):void;
function f(x:owned<int32>):void { keep(move(() => x)); }export function main(): void {}