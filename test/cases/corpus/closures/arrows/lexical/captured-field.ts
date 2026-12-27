class Box{value:int32;constructor(){this.value=1;}read(this:Box):int32{const get=():int32=>this.value;return get();}}
export function run():int32{const box=new Box();return box.read();}