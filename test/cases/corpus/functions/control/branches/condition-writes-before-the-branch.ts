function f(x:mut<int32>,y:int32):int32{if(decide(x,y))return x;else return y;}
function decide(left:mut<int32>,right:int32):boolean{left=right+1;return true;}
export function run(a:int32,b:int32):int32{let x=a;return f(x,b)*10+x;}