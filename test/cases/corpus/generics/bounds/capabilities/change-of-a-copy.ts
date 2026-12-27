class Point implements ImplicitlyCopyable{x:int32;constructor(x:int32){this.x=x;}}
export function run():int32{let original=new Point(1);let other=original;other.x=2;return original.x*10+other.x;}