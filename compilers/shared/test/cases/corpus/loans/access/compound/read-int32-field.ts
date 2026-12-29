class Box{x:int32;constructor(){this.x=3;}}
export function run():int32{let box=new Box();box.x+=box.x;return box.x;}