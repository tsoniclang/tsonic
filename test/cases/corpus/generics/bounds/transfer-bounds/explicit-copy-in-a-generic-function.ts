class Point implements Clone{x:int32;constructor(x:int32){this.x=x;}}
function clone<T extends Clone>(value:T):T{return value.clone();}
export function run():int32{let first=new Point(1);const second=clone(first);first.x=5;return first.x*10+second.x;}