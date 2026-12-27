class View{x:borrow<int32,source>;constructor(source:int32){this.x=source;}}
class Stereo{left:borrow<int32,a>;right:borrow<int32,b>;constructor(a:int32,b:int32){this.left=a;this.right=b;}}
class Wrap{part:View;constructor(v:owned<View>){this.part=move(v);}}
function wrap(x:int32):Wrap{const item=new View(x);return new Wrap(move(item));}
function pair(a:int32,b:int32):origins<Stereo,{left:a;right:b}>{return new Stereo(a,b);}
export function run(a:int32,b:int32):int32{const w=wrap(a);const p=pair(a,b);return w.part.x*100+p.left*10+p.right;}