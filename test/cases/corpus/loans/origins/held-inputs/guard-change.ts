function put(a:mut<int32>,v:int32):void{a=v;}
function change(n:mut<int32>):int32{n=8;return 1;}
export function run():int32{const m=new Mutex<int32>(3);using g=m.lock();put(g.value,change(g.value));return g.value;}