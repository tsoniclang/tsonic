class View{x:borrow<int32,n>;constructor(n:int32){this.x=n;}}
class Slot{v:View;constructor(v:owned<View>){this.v=move(v);}}
function set(s:mut<Slot>,v:owned<View>):void{s.v=move(v);}