class Point implements Copyable{x:int32;constructor(x:int32){this.x=x;}}
function clone(item:Point):Point{return(copy)(item);}
export function run():int32{let original=new Point(1);let other=clone(original);other.x=2;return original.x*10+other.x;}