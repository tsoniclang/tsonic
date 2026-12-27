export declare function abs(x:int32):int32;
export declare function abs(x:boolean):boolean;
function g():boolean { return unsafe(() => abs(true)); }export function main(): void {}