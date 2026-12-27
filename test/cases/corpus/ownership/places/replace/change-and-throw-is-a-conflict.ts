function bad(n:mut<int32>):int32{n=7;throw new Error("bad");}
export function run():int32{let n:int32=3;return replace(n,bad(n));}