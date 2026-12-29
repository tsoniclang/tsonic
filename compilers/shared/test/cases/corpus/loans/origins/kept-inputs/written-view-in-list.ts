class View{x:borrow<int32,n>;constructor(n:int32){this.x=n;}}
function put(s:mut<View[]>,v:owned<View>):void{s.push(move(v));}