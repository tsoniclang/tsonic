function classifyWidth<N extends comptime<uint32>>(value:int32[N]|boolean[N]):boolean{return is<int32[N]>(value);}const flagged:boolean=classifyWidth<extent>([true,false]);const numbered:boolean=classifyWidth<1>([9]);const extent:uint32=2;export function main(): void {}
export function readFlagged():boolean{return flagged;}
export function readNumbered():boolean{return numbered;}