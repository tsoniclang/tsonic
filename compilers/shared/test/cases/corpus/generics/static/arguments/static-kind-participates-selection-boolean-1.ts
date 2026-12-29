const a=pick<false>();const b=pick<0>();const c=pick<true>();function pick<B extends comptime<boolean>>():boolean{return comptime(!B);}function pick<N extends comptime<uint32>>():uint32{return N;}export function main(): void {}
export function readA():boolean{return a;}
export function readB():uint32{return b;}
export function readC():boolean{return c;}