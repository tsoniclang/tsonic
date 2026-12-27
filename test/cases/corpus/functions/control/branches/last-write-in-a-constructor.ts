class Box{data:int32;constructor(flag:boolean){if(flag)this.data=1;this.data=2;this.read();}read():int32{return this.data;}}
export function run(flag:boolean):int32{return new Box(flag).read();}