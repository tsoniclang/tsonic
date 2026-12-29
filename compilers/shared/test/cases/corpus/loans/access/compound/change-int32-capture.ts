function change(q:mut<int32>):int32{q=3;return 3;}
export function run():int32{let x:int32=3;let f=():void=>{x+=change(x);};f();return x;}