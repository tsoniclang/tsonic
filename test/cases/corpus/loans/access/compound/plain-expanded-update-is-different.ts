function change(q:mut<int32>):int32{q=5;return 3;}
export function run():int32{let x:int32=1;x=x+change(x);return x;}