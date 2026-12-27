function put(a:mut<int32>,v:int32):void{a=v;}
export function run():int32{let x:int32=3;let f=():void=>{put(x,x+1);};f();return x;}