class View{x:borrow<int32,n>;constructor(n:int32){this.x=n;}}
function put<T>(s:mut<T[]>,v:owned<T>):void{s.push(move(v));}
export function run():int32{let s:View[]=[];const n:int32=7;put<View>(s,new View(n));return 2;}