export declare function place(x:mut<int32>):mut<int32>;
function f(x:mut<int32>):mut<int32> { let n=1; return place(n); }export function main(): void {}