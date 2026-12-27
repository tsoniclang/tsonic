function change(q:mut<int32>):int32{q=5;return 3;}
function plus(x:mut<int32>):int32{x+=x;return x;}
export function run():int32{let a:int32=4;return plus(a);}