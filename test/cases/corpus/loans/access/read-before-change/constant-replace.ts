function changed():int32{let x:int32=2;const old=replace(x,x+5);return old*10+x;}
export function run():int32{return comptime(changed());}