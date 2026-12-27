function change(q:mut<int32>):int32{q=3;return 3;}
class Box{x:int32;constructor(){this.x=3;}}
export function run():int32{let box=new Box();box.x+=change(box.x);return box.x;}