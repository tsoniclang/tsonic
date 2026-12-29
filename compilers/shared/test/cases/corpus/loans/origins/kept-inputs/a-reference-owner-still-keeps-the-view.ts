class View{x:borrow<int32,n>;constructor(n:int32){this.x=n;}}
@reference class Hold{v:View;constructor(v:owned<View>){this.v=move(v);}}
export function run():int32{const n:int32=7;const x=new Hold(new View(n));return 1;}